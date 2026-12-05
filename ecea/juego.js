"use strict";

const EMOJIS = {
  muerte: "💀", perro: "🐕", "ave-fenix": "🔥", gato: "🐈",
  "caballo-de-troya": "🐴", "rana-de-la-suerte": "🐸", esclavo: "⛓️",
  loco: "🃏", vagabundo: "🎒", filosofo: "🤔", nini: "🛋️",
  influencer: "📱", camello: "🐫", trabajador: "🛠️", artesano: "🧰",
  policia: "👮", detective: "🕵️", guardaespaldas: "🛡️", abogado: "⚖️",
  banquero: "🏦", musico: "🎵", sacerdote: "🙏", arlequin: "🎭",
  futbolista: "⚽", capo: "🕶️", politico: "🗳️", sectario: "🕯️",
  titan: "🗿", astronauta: "🧑‍🚀", mago: "🪄", arcangel: "🪽",
  semidios: "⚡", "ojo-que-todo-lo-ve": "👁️",
};

function comandoBot(vista) {
  if (!vista.activa) return null;
  if (vista.pendiente) {
    const { opciones, texto } = vista.pendiente;
    let elegida = opciones[0];
    const valor = opcion => vista.mano.find(carta => carta.id === opcion.id)?.tipo.value ?? 0;
    if (texto.includes("duelo")) elegida = [...opciones].sort((a, b) => valor(b) - valor(a))[0];
    if (texto.includes("descartar") || texto.startsWith("Descarta una carta para")) {
      elegida = [...opciones].sort((a, b) => valor(a) - valor(b))[0];
    }
    return { tipo: "responder", opcion: elegida.id };
  }
  if (vista.esperando !== null || vista.activo !== vista.actor) return null;
  const rival = vista.jugadores.findIndex((_, id) => id !== vista.actor);
  if (vista.magos.length && !vista.jugadores[rival].bloqueoRobo) {
    return { tipo: "mago", cartaId: vista.magos[0].id, objetivo: rival };
  }
  if (vista.fase === "robar") return { tipo: "robar" };
  const puntuaciones = {
    "rana-de-la-suerte": 2, trabajador: 1, capo: 1.7, semidios: 2.4,
    arcangel: 1.8, astronauta: 1.2, "ojo-que-todo-lo-ve": 1.2,
    politico: 1.3, sectario: 1.3, gato: .65, arlequin: .6,
    perro: 1, policia: .6, titan: -.5, influencer: .8, vagabundo: .6,
  };
  const posicion = vista.jugadores[vista.actor].posicion;
  const avance = {
    "rana-de-la-suerte": 2, artesano: posicion <= 3 ? 2 : 1,
    trabajador: 1, capo: 1, semidios: 1, arcangel: 1, astronauta: 1,
    "ojo-que-todo-lo-ve": 1, politico: 1, sectario: 1,
    futbolista: vista.mano.length > 1 ? 2 : 0,
    banquero: vista.ultima?.value >= 7 ? 2 : 0,
  };
  const puntuar = carta => {
    const id = carta.tipo.id;
    if ((avance[id] ?? 0) >= vista.meta - posicion) return 100;
    const cerca = vista.jugadores[rival].posicion >= vista.meta - 2;
    return (puntuaciones[id] ?? avance[id] ?? 0) + (cerca && ["policia", "perro", "capo"].includes(id) ? 1 : 0);
  };
  const opciones = vista.mano.filter(carta => carta.tipo.id !== "mago");
  opciones.sort((a, b) => puntuar(b) - puntuar(a));
  return opciones.length ? { tipo: "jugar", cartaId: opciones[0].id } : { tipo: "pasar" };
}

if (typeof document !== "undefined") {
  const ui = Object.fromEntries(
    ["nueva", "posicion-propia", "posicion-rival", "estado", "acciones", "baza", "guia-baza", "jugada", "aviso", "mano", "mazo", "texto-mazo", "cartas-jugadas"]
      .map(id => [id, document.getElementById(id)]),
  );
  let partida;
  let sala;
  let vistaRemota;
  let esperandoRespuesta = false;
  let reloj;
  let magoPasado = false;
  let seleccion = null;
  let arrastre = null;

  function elemento(etiqueta, texto, clase) {
    const nodo = document.createElement(etiqueta);
    if (texto !== undefined) nodo.textContent = texto;
    if (clase) nodo.className = clase;
    return nodo;
  }

  function boton(texto, hacer, clase) {
    const nodo = elemento("button", texto, clase);
    nodo.type = "button";
    nodo.addEventListener("click", hacer);
    return nodo;
  }

  function enviar(comando) {
    if (sala) {
      if (!sala.conectada || esperandoRespuesta) return;
      if (sala.actor === 0) aplicarOnline(0, comando);
      else esperandoRespuesta = sala.enviar({ tipo: "accion", revision: vistaRemota.revision, comando });
      return;
    }
    if (partida.accion(0, comando)) pintar();
  }

  function publicarPartida() {
    let vista = partida.vista(0);
    for (let intento = 0; intento < 2 && vista.activa && vista.fase === "robar" && vista.esperando === null; intento++) {
      const rival = partida.vista(1 - vista.activo);
      if (rival.magos.length && !vista.jugadores[vista.activo].bloqueoRobo) break;
      partida.accion(vista.activo, { tipo: "robar" });
      vista = partida.vista(0);
    }
    const remota = partida.vista(1);
    remota.historial = remota.historial.slice(-12);
    remota.cartasJugadas = remota.cartasJugadas.slice(-3);
    sala.enviar({ tipo: "vista", vista: remota });
    pintar();
  }

  function aplicarOnline(actor, comando) {
    const vista = partida.vista(actor);
    if (comando?.tipo === "continuar") {
      if (vista.activa && vista.activo !== actor && vista.fase === "robar" && vista.esperando === null) {
        partida.accion(vista.activo, { tipo: "robar" });
      }
    } else if (["jugar", "responder", "pasar", "mago"].includes(comando?.tipo)) {
      partida.accion(actor, comando);
    }
    publicarPartida();
  }

  function pintar() {
    cancelarArrastre();
    clearTimeout(reloj);
    let vista = sala?.actor === 1 ? vistaRemota : partida.vista(0);
    const actor = vista.actor;
    const rivalId = 1 - actor;
    if (!sala && vista.activa && vista.activo === 0 && vista.fase === "robar" && vista.esperando === null) {
      partida.accion(0, { tipo: "robar" });
      vista = partida.vista(0);
    }
    const botAntesDeRobar = vista.activa && vista.activo === rivalId && vista.fase === "robar" && vista.esperando === null;
    if (!botAntesDeRobar) magoPasado = false;
    const pausaMago = botAntesDeRobar && vista.magos.length && !magoPasado && !vista.jugadores[rivalId].bloqueoRobo;
    const rival = vista.jugadores[rivalId];
    ui.mazo.disabled = true;
    ui["texto-mazo"].textContent = vista.mazo + " cartas";
    {
      const ultimas = vista.cartasJugadas.slice(-3);
      const nodos = ultimas.map((tipo, indice) => {
        const carta = elemento("div", undefined, "carta-mesa");
        const imagen = elemento("img");
        imagen.src = tipo.id + ".jpg";
        imagen.alt = "";
        carta.title = tipo.name + " · " + tipo.effect;
        carta.append(imagen, elemento("span", tipo.name));
        if (indice === ultimas.length - 1) {
          carta.append(elemento("strong", String(tipo.value), "valor-mesa"));
        }
        return carta;
      });
      ui["cartas-jugadas"].replaceChildren(...nodos);
    }
    ui["posicion-propia"].replaceChildren(elemento("span", "Tú"), elemento("strong", vista.jugadores[actor].posicion + "/" + vista.meta));
    ui["posicion-rival"].replaceChildren(elemento("span", rival.nombre), elemento("strong", rival.posicion + "/" + vista.meta));
    ui.acciones.replaceChildren();
    ui.aviso.textContent = vista.historial.filter(texto => !texto.startsWith("Turno de ")).slice(-3).join(" ");
    if (!vista.activa) {
      ui.estado.textContent = vista.podio[0] === actor ? "¡Has ganado!" : "Gana " + rival.nombre;
      if (!sala) ui.acciones.append(boton("Revancha", nueva));
    } else if (vista.pendiente) {
      ui.estado.textContent = "Tu decisión";
      if (!vista.pendiente.descartar) {
        const bloque = elemento("div", undefined, "opciones");
        const opciones = elemento("div");
        for (const opcion of vista.pendiente.opciones) {
          if (vista.pendiente.elegirEnMano && vista.mano.some(carta => carta.id === opcion.id)) continue;
          opciones.append(boton(opcion.texto, () => enviar({ tipo: "responder", opcion: opcion.id }), "secundario"));
        }
        bloque.append(elemento("p", vista.pendiente.texto), opciones);
        ui.acciones.append(bloque);
      }
    } else if (pausaMago) {
      ui.estado.textContent = "Robo de " + rival.nombre;
      ui.acciones.append(boton("Dejar que robe", () => {
        if (sala) enviar({ tipo: "continuar" });
        else { magoPasado = true; pintar(); }
      }, "secundario"));
    } else if (vista.esperando === rivalId || vista.activo === rivalId) {
      ui.estado.textContent = "Turno de " + rival.nombre;
    } else if (vista.fase === "robar") {
      ui.estado.textContent = "Esperando el robo";
    } else {
      ui.estado.textContent = "Tu turno";
      if (vista.mano.every(carta => carta.tipo.id === "mago")) {
        ui.acciones.append(boton("Pasar turno", () => enviar({ tipo: "pasar" })));
      }
    }

    pintarMano(vista);

    if (!sala && !pausaMago) {
      const comando = comandoBot(partida.vista(1));
      if (comando) reloj = setTimeout(() => { if (partida.accion(1, comando)) pintar(); }, 420);
    }
  }

  function pintarJugada(vista, jugables) {
    const carta = vista.mano.find(carta => carta.id === seleccion && jugables.has(carta.id));
    ui.baza.hidden = jugables.size === 0;
    ui.jugada.replaceChildren();
    ui["guia-baza"].textContent = vista.pendiente?.descartar
      ? vista.pendiente.texto + " · Arrástrala aquí"
      : "Arrastra una carta aquí";
    if (!carta) return;

    if (vista.pendiente?.descartar) {
      ui.jugada.append(boton("Descartar " + carta.tipo.name, () => enviar({ tipo: "responder", opcion: carta.id })));
      return;
    }

    if (carta.tipo.id === "mago") {
      ui["guia-baza"].textContent = "Mago · Elige objetivo";
      const jugarMago = objetivo => enviar({ tipo: "mago", cartaId: carta.id, objetivo });
      const rival = 1 - vista.actor;
      ui.jugada.append(boton(vista.jugadores[rival].nombre, () => jugarMago(rival)),
        boton("Tú", () => jugarMago(vista.actor), "secundario"));
      return;
    }

    const texto = carta.tipo.id === "titan" ? "Jugar sin efecto" : "Jugar " + carta.tipo.name;
    ui.jugada.append(boton(texto, () => enviar({ tipo: "jugar", cartaId: carta.id })));
  }

  function seleccionarCarta(id, vista, jugables) {
    seleccion = id;
    for (const carta of ui.mano.querySelectorAll(".carta")) {
      const abierta = carta.dataset.id === seleccion;
      carta.classList.toggle("carta-abierta", abierta);
      carta.querySelector(".carta-cabecera").setAttribute("aria-expanded", String(abierta));
      carta.querySelector(".indicador").textContent = abierta ? "−" : "+";
    }
    pintarJugada(vista, jugables);
  }

  function cancelarArrastre() {
    if (!arrastre) return;
    const { cabecera, puntero, sombra } = arrastre;
    arrastre = null;
    sombra?.remove();
    cabecera.classList.remove("origen-arrastre");
    ui.baza.classList.remove("baza-activa", "baza-encima");
    if (cabecera.hasPointerCapture(puntero)) cabecera.releasePointerCapture(puntero);
  }

  function sobreBaza(evento) {
    const { left, right, top, bottom } = ui.baza.getBoundingClientRect();
    return !ui.baza.hidden && evento.clientX >= left && evento.clientX <= right &&
      evento.clientY >= top && evento.clientY <= bottom;
  }

  function activarArrastre(cabecera, soltar) {
    cabecera.addEventListener("pointerdown", evento => {
      if (!evento.isPrimary || evento.button !== 0 || arrastre) return;
      cabecera.dataset.arrastre = "";
      cabecera.setPointerCapture(evento.pointerId);
      arrastre = { cabecera, soltar, puntero: evento.pointerId, x: evento.clientX, y: evento.clientY, sombra: null };
    });
  }

  document.addEventListener("pointermove", evento => {
    if (arrastre?.puntero !== evento.pointerId) return;
    const { cabecera } = arrastre;
    if (!arrastre.sombra) {
      const dx = Math.abs(evento.clientX - arrastre.x);
      const dy = Math.abs(evento.clientY - arrastre.y);
      if (evento.pointerType === "touch" ? dy < 10 || dy < dx : Math.hypot(dx, dy) < 8) return;
      const { width, height, left, top } = cabecera.getBoundingClientRect();
      const sombra = elemento("div", undefined, "carta-arrastre");
      sombra.setAttribute("aria-hidden", "true");
      sombra.append(cabecera.querySelector(".carta-arte").cloneNode(true));
      sombra.style.width = width + "px";
      sombra.style.height = height + "px";
      arrastre.sombra = sombra;
      arrastre.agarreX = arrastre.x - left;
      arrastre.agarreY = arrastre.y - top;
      document.body.append(sombra);
      cabecera.dataset.arrastre = "si";
      cabecera.classList.add("origen-arrastre");
      ui.baza.classList.add("baza-activa");
    }
    arrastre.sombra.style.transform = "translate3d(" + (evento.clientX - arrastre.agarreX) +
      "px," + (evento.clientY - arrastre.agarreY) + "px,0)";
    ui.baza.classList.toggle("baza-encima", sobreBaza(evento));
  });

  document.addEventListener("pointerup", evento => {
    if (arrastre?.puntero !== evento.pointerId) return;
    const { sombra, soltar } = arrastre;
    const jugar = sombra && sobreBaza(evento);
    cancelarArrastre();
    if (jugar) soltar();
  });
  document.addEventListener("pointercancel", evento => {
    if (arrastre?.puntero === evento.pointerId) cancelarArrastre();
  });
  window.addEventListener("blur", cancelarArrastre);

  function pintarMano(vista) {
    const puedeJugar = vista.activa && vista.activo === vista.actor && vista.fase === "jugar" && vista.esperando === null;
    const jugables = new Set(vista.magos.map(carta => carta.id));
    if (vista.pendiente?.descartar) {
      for (const opcion of vista.pendiente.opciones) jugables.add(opcion.id);
    }
    if (puedeJugar) {
      for (const carta of vista.mano) if (carta.tipo.id !== "mago") jugables.add(carta.id);
    }
    if (!vista.mano.some(carta => carta.id === seleccion)) seleccion = null;
    const fragmento = document.createDocumentFragment();

    for (const carta of vista.mano) {
      const tipo = carta.tipo;
      const elegible = vista.pendiente?.elegirEnMano &&
        vista.pendiente.opciones.some(opcion => opcion.id === carta.id);
      const elegirAlPulsar = elegible && !vista.pendiente.descartar;
      const abierta = carta.id === seleccion;
      const nodo = elemento("article", undefined, abierta ? "carta carta-abierta" : "carta");
      nodo.dataset.id = carta.id;
      const detalleId = "detalle-" + carta.id.replace(":", "-");
      const cabecera = elemento("button", undefined, "carta-cabecera");
      if (elegible) cabecera.classList.add("carta-elegible");
      cabecera.type = "button";
      cabecera.addEventListener("click", evento => {
        if (evento.detail && cabecera.dataset.arrastre === "si") return;
        if (elegirAlPulsar) {
          enviar({ tipo: "responder", opcion: carta.id });
          return;
        }
        seleccionarCarta(seleccion === carta.id ? null : carta.id, vista, jugables);
        if (evento.detail === 0 && seleccion === carta.id) {
          ui.jugada.querySelector("button")?.focus({ preventScroll: true });
        }
      });
      if (!elegirAlPulsar) {
        cabecera.setAttribute("aria-expanded", String(abierta));
        cabecera.setAttribute("aria-controls", detalleId);
      }
      const emoji = elemento("span", EMOJIS[tipo.id], "emoji");
      emoji.setAttribute("aria-hidden", "true");
      const arte = elemento("span", undefined, "carta-arte");
      const imagen = elemento("img", undefined, "carta-imagen");
      imagen.alt = "";
      imagen.draggable = false;
      imagen.loading = "lazy";
      imagen.decoding = "async";
      imagen.addEventListener("error", () => imagen.remove());
      imagen.src = tipo.id + ".jpg";
      arte.append(emoji, imagen);

      const indicador = elemento("span", elegirAlPulsar ? "✓" : abierta ? "−" : "+", "indicador");
      indicador.setAttribute("aria-hidden", "true");
      const pie = elemento("span", undefined, "carta-pie");
      pie.append(elemento("strong", tipo.name), indicador);
      cabecera.setAttribute("aria-label", (elegirAlPulsar ? "Elegir " : "") + tipo.name + ", valor " + tipo.value);
      cabecera.append(arte, elemento("span", String(tipo.value), "valor"), pie);
      nodo.append(cabecera);

      const detalle = elemento("p", tipo.effect, "carta-detalle");
      detalle.id = detalleId;
      cabecera.setAttribute("aria-describedby", detalleId);
      if (jugables.has(carta.id)) {
        cabecera.classList.add("carta-jugable");
        activarArrastre(cabecera, () => {
          if (vista.pendiente?.descartar) {
            enviar({ tipo: "responder", opcion: carta.id });
            return;
          }
          if (tipo.id !== "mago") {
            enviar({ tipo: "jugar", cartaId: carta.id });
            return;
          }
          seleccionarCarta(carta.id, vista, jugables);
          ui.jugada.querySelector("button")?.focus({ preventScroll: true });
        });
      }
      nodo.append(detalle);
      fragmento.append(nodo);
    }
    if (!vista.mano.length) fragmento.append(elemento("p", "Mano vacía."));
    ui.mano.replaceChildren(fragmento);
    pintarJugada(vista, jugables);
  }

  function nueva() {
    seleccion = null;
    magoPasado = false;
    partida = new Partida();
    pintar();
  }

  ui.nueva.addEventListener("click", nueva);
  document.addEventListener("keydown", evento => {
    if (evento.key === "Escape") cancelarArrastre();
  });
  const inicio = document.getElementById("inicio");
  const reglas = document.getElementById("reglas");
  const catalogo = document.getElementById("catalogo");
  const online = document.getElementById("online");
  const pantallasJuego = document.querySelectorAll(".juego-pantalla");
  const formularioOnline = document.getElementById("form-online");
  const estadoOnline = document.getElementById("online-estado");
  const conexionPartida = document.getElementById("conexion-partida");
  const invitacion = document.getElementById("online-invitacion");
  const codigoOnline = document.getElementById("codigo-online");
  const perfil = document.getElementById("perfil");
  const nombrePerfil = document.getElementById("nombre-perfil");
  const cancelarPerfil = document.getElementById("cancelar-perfil");
  const codigoInvitado = new URLSearchParams(location.search).get("sala");
  let invitacionPendiente = /^[a-f0-9]{20}$/.test(codigoInvitado ?? "") ? codigoInvitado : "";
  let nombreJugador = "";
  try { nombreJugador = (localStorage.getItem("eceaNombre") || "").trim().slice(0, 24); }
  catch { /* El nombre queda disponible durante esta visita. */ }
  let vestibulo;

  function mostrarPantalla(pantalla) {
    inicio.hidden = pantalla !== "inicio";
    reglas.hidden = pantalla !== "reglas";
    catalogo.hidden = pantalla !== "catalogo";
    online.hidden = pantalla !== "online";
    perfil.hidden = pantalla !== "perfil";
    for (const elemento of pantallasJuego) elemento.hidden = pantalla !== "juego";
    document.body.classList.toggle("en-menu", pantalla !== "juego");
  }

  document.getElementById("empezar").addEventListener("click", () => {
    mostrarPantalla("juego");
    nueva();
  });
  document.getElementById("ver-reglas").addEventListener("click", () => mostrarPantalla("reglas"));
  document.getElementById("ver-cartas").addEventListener("click", () => mostrarPantalla("catalogo"));
  function abrirPerfil() {
    document.getElementById("titulo-perfil").textContent = nombreJugador ? "Configuración" : "¿Cómo te llamas?";
    nombrePerfil.value = nombreJugador;
    cancelarPerfil.hidden = !nombreJugador;
    mostrarPantalla("perfil");
    nombrePerfil.focus();
  }

  function abrirOnline() {
    mostrarPantalla("online");
    formularioOnline.hidden = false;
    if (vestibulo || sala) return;
    estadoOnline.textContent = "Entrando en la sala principal…";
    vestibulo = new VestíbuloOnline(nombreJugador, estadoOnline, iniciarSala);
    vestibulo.abrir();
  }

  function entradaInicial() {
    if (!nombreJugador) abrirPerfil();
    else if (invitacionPendiente) {
      const codigo = invitacionPendiente;
      invitacionPendiente = "";
      codigoOnline.value = codigo;
      mostrarPantalla("online");
      iniciarSala(nombreJugador, codigo);
    } else mostrarPantalla("inicio");
  }

  document.getElementById("abrir-configuracion").addEventListener("click", abrirPerfil);
  cancelarPerfil.addEventListener("click", () => mostrarPantalla("inicio"));
  nombrePerfil.addEventListener("input", () => nombrePerfil.setCustomValidity(""));
  document.getElementById("form-perfil").addEventListener("submit", evento => {
    evento.preventDefault();
    const nombre = nombrePerfil.value.trim();
    if (!nombre) {
      nombrePerfil.setCustomValidity("Escribe un nombre.");
      nombrePerfil.reportValidity();
      return;
    }
    nombreJugador = nombre;
    try { localStorage.setItem("eceaNombre", nombre); }
    catch { /* El nombre queda disponible durante esta visita. */ }
    entradaInicial();
  });
  document.getElementById("abrir-online").addEventListener("click", abrirOnline);
  document.getElementById("salir-online").addEventListener("click", () => {
    sala?.cerrar();
    vestibulo?.cerrar();
    vestibulo = null;
    formularioOnline.hidden = false;
    mostrarPantalla("inicio");
  });
  formularioOnline.addEventListener("submit", async evento => {
    evento.preventDefault();
    if (sala) return;
    const codigo = evento.submitter?.value === "unir" ? codigoOnline.value.trim().toLowerCase() : "";
    if (evento.submitter?.value === "unir" && !/^[a-f0-9]{20}$/.test(codigo)) {
      estadoOnline.textContent = "Escribe un código de sala válido.";
      return;
    }
    await iniciarSala(nombreJugador, codigo);
  });

  async function iniciarSala(nombre, codigo, alCrear) {
    if (sala) return;
    vestibulo?.cerrar(Boolean(alCrear));
    vestibulo = null;
    formularioOnline.hidden = true;
    estadoOnline.textContent = "Conectando con la sala…";
    let iniciada = false;
    const sesion = new SalaOnline({
      nombre, codigo,
      alEstado(estado, segundos) {
        if (sala !== sesion) return;
        const enCorte = estado === "reconectando";
        ui.mano.inert = enCorte;
        ui.acciones.inert = enCorte;
        ui.jugada.inert = enCorte;
        conexionPartida.hidden = !enCorte;
        if (enCorte) {
          if (sesion.actor === 1) esperandoRespuesta = true;
          cancelarArrastre();
          conexionPartida.textContent = "Reconectando… " + segundos + " s";
          return;
        }
        if (sesion.actor === 0) {
          if (!iniciada) {
            partida = new Partida({ nombres: sesion.nombres, modo: MODOS.online });
            mostrarPantalla("juego");
            iniciada = true;
          }
          publicarPartida();
        } else if (iniciada) {
          sesion.enviar({ tipo: "sincronizar" });
        }
      },
      alMensaje(mensaje) {
        if (sala !== sesion || !sesion.conectada) return;
        if (sesion.actor === 0 && iniciada) {
          if (mensaje.tipo === "accion" && mensaje.revision === partida.revision) aplicarOnline(1, mensaje.comando);
          else if (["accion", "sincronizar"].includes(mensaje.tipo)) publicarPartida();
        } else if (sesion.actor === 1 && mensaje.tipo === "vista" && mensaje.vista?.actor === 1) {
          vistaRemota = mensaje.vista;
          esperandoRespuesta = false;
          iniciada = true;
          mostrarPantalla("juego");
          pintar();
        }
      },
      alCerrar(motivo) {
        if (sala !== sesion) return;
        sala = null;
        vistaRemota = null;
        esperandoRespuesta = false;
        ui.nueva.hidden = false;
        conexionPartida.hidden = true;
        ui.mano.inert = ui.acciones.inert = ui.jugada.inert = false;
        cancelarArrastre();
        formularioOnline.hidden = false;
        invitacion.hidden = true;
        estadoOnline.textContent = motivo || "";
        abrirOnline();
        if (motivo) estadoOnline.textContent = motivo;
      }
    });
    sala = sesion;
    seleccion = null;
    ui.nueva.hidden = true;
    try {
      await sesion.abrir();
      if (sala === sesion && alCrear) await alCrear(sesion.codigo);
      if (sala !== sesion || iniciada) return;
      estadoOnline.textContent = codigo ? "Esperando la conexión con el anfitrión…" : "Sala creada. Comparte el código con tu amigo.";
      document.getElementById("online-codigo-sala").value = sesion.codigo;
      invitacion.hidden = Boolean(codigo || alCrear);
    } catch (error) {
      sesion.fallar(error);
    }
  }
  document.getElementById("copiar-sala").addEventListener("click", async () => {
    if (!sala) return;
    const enlace = new URL(location.href);
    enlace.searchParams.set("sala", sala.codigo);
    try {
      await navigator.clipboard.writeText(location.protocol === "file:" ? sala.codigo : enlace.href);
      estadoOnline.textContent = "Invitación copiada.";
    } catch {
      document.getElementById("online-codigo-sala").select();
      estadoOnline.textContent = "Copia el código seleccionado y compártelo.";
    }
  });
  document.querySelectorAll(".volver").forEach(control => control.addEventListener("click", () => mostrarPantalla("inicio")));
  document.getElementById("menu-juego").addEventListener("click", () => {
    if (sala) {
      sala.cerrar();
      return;
    }
    clearTimeout(reloj);
    cancelarArrastre();
    mostrarPantalla("inicio");
  });

  const lista = document.getElementById("lista-cartas");
  for (const tipo of [...CARTAS].sort((a, b) => b.value - a.value)) {
    const carta = elemento("article", undefined, "catalogo-carta");
    const imagen = elemento("img");
    imagen.src = tipo.id + ".jpg";
    imagen.alt = "";
    imagen.loading = "lazy";
    const informacion = elemento("div", undefined, "catalogo-info");
    const titulo = elemento("h2", tipo.name);
    informacion.append(titulo, elemento("span", String(tipo.value), "catalogo-valor"), elemento("p", tipo.effect));
    carta.append(imagen, informacion);
    lista.append(carta);
  }
  entradaInicial();
}

