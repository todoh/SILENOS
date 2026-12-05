"use strict";

const MODOS = {
  solo: { meta: 8, puestos: 1 },
  online: { meta: 13, puestos: 1 },
};

const porTipo = new Map(CARTAS.map(carta => [carta.id, carta]));

function azarConSemilla(semilla) {
  let estado = semilla >>> 0;
  return () => {
    estado = (Math.imul(1664525, estado) + 1013904223) >>> 0;
    return estado / 4294967296;
  };
}

class Partida {
  constructor({ nombres = ["Tú", "Bot"], modo = MODOS.solo, semilla } = {}) {
    this.modo = modo;
    this.azar = azarConSemilla(semilla ?? crypto.getRandomValues(new Uint32Array(1))[0]);
    this.jugadores = nombres.map(nombre => ({
      nombre, mano: [], posicion: 0, saltar: 0, bloqueoRobo: false, protegido: false,
    }));
    this.mazo = CARTAS.flatMap(tipo => Array.from({ length: tipo.copies }, (_, indice) => ({
      id: tipo.id + ":" + indice, tipo,
    })));
    this.descartes = [];
    this.historial = [];
    this.podio = [];
    this.activo = Math.floor(this.azar() * nombres.length);
    this.fase = "robar";
    this.ultima = null;
    this.cartasJugadas = [];
    this.pendiente = null;
    this.tareas = [];
    this.repetir = false;
    this.revision = 0;
    this.barajar(this.mazo);
    for (let ronda = 0; ronda < 3; ronda++) {
      this.jugadores.forEach((_, id) => this.robar(id, 1, false));
    }
    this.anotar("Empieza " + this.jugadores[this.activo].nombre + ".");
  }

  barajar(cartas) {
    for (let i = cartas.length - 1; i > 0; i--) {
      const otro = Math.floor(this.azar() * (i + 1));
      [cartas[i], cartas[otro]] = [cartas[otro], cartas[i]];
    }
    return cartas;
  }

  anotar(texto, visiblePara = null) {
    this.historial.push({ texto, visiblePara });
  }

  reponer() {
    if (this.mazo.length <= 4 && this.descartes.length) {
      this.mazo.push(...this.descartes.splice(0));
      this.barajar(this.mazo);
      this.anotar("Se vuelve a barajar el mazo.");
    }
  }

  robar(id, cantidad, anunciar = true) {
    const robadas = [];
    for (let i = 0; i < cantidad; i++) {
      this.reponer();
      const carta = this.mazo.pop();
      if (!carta) break;
      robadas.push(carta);
      this.jugadores[id].mano.push(carta);
    }
    this.reponer();
    if (anunciar && robadas.length) {
      this.anotar(this.jugadores[id].nombre + " roba " + robadas.length + ".");
    }
    return robadas;
  }

  descartar(id, cartaId, anunciar = true) {
    const mano = this.jugadores[id].mano;
    const indice = mano.findIndex(carta => carta.id === cartaId);
    if (indice < 0) return null;
    const [carta] = mano.splice(indice, 1);
    this.descartes.push(carta);
    if (anunciar) this.anotar(this.jugadores[id].nombre + " descarta " + carta.tipo.name + ".");
    return carta;
  }

  mover(id, pasos) {
    if (this.terminada || this.podio.includes(id)) return;
    const jugador = this.jugadores[id];
    const destino = Math.max(0, Math.min(this.modo.meta, jugador.posicion + pasos));
    if (destino === jugador.posicion) return;
    jugador.posicion = destino;
    this.anotar(jugador.nombre + " pasa a la casilla " + destino + ".");
    if (destino === this.modo.meta) this.podio.push(id);
  }

  get terminada() {
    return this.podio.length >= this.modo.puestos;
  }

  siguiente() {
    let candidato = this.activo;
    if (!this.repetir || this.podio.includes(candidato)) {
      do {
        candidato = (candidato + 1) % this.jugadores.length;
      } while (this.podio.includes(candidato));
    }
    this.repetir = false;
    this.activo = candidato;
    this.fase = "robar";
    const jugador = this.jugadores[candidato];
    jugador.protegido = false;
    this.anotar("Turno de " + jugador.nombre + ".");
  }

  iniciarTurno() {
    const jugador = this.jugadores[this.activo];
    if (jugador.saltar > 0) {
      jugador.saltar--;
      this.anotar(jugador.nombre + " pierde el turno.");
      this.siguiente();
      return;
    }
    if (jugador.bloqueoRobo) {
      jugador.bloqueoRobo = false;
      this.anotar(jugador.nombre + " no roba por el efecto de Mago.");
    } else {
      this.robar(this.activo, 1);
    }
    if (!jugador.mano.length) this.siguiente();
    else this.fase = "jugar";
  }

  magos(id) {
    if (this.terminada || this.pendiente) return [];
    return this.jugadores[id].mano.filter(carta => carta.tipo.id === "mago");
  }

  accion(id, comando) {
    if (!this.jugadores[id] || (this.terminada && !this.pendiente)) return false;
    const { tipo, opcion, cartaId, objetivo } = comando;
    const pendiente = this.pendiente;
    if (tipo === "responder" && pendiente?.actor === id &&
        pendiente.opciones.some(item => item.id === opcion)) {
      this.avanzarTarea(opcion);
    } else if (tipo === "mago" && this.magos(id).some(carta => carta.id === cartaId) &&
        this.jugadores[objetivo] && !this.podio.includes(objetivo)) {
      this.lanzar(id, cartaId, true, objetivo);
    } else if (!pendiente && id === this.activo && this.fase === "robar" && tipo === "robar") {
      this.iniciarTurno();
    } else if (!pendiente && id === this.activo && this.fase === "jugar" && tipo === "pasar" &&
        this.jugadores[id].mano.every(carta => carta.tipo.id === "mago")) {
      this.siguiente();
    } else if (!pendiente && id === this.activo && this.fase === "jugar" && tipo === "jugar" &&
        this.jugadores[id].mano.some(carta => carta.id === cartaId && carta.tipo.id !== "mago")) {
      this.lanzar(id, cartaId, false);
    } else {
      return false;
    }
    this.revision++;
    return true;
  }

  lanzar(id, cartaId, fueraDeTurno, objetivo) {
    const carta = this.descartar(id, cartaId, false);
    this.cartasJugadas.push(carta.tipo);
    const anterior = this.ultima;
    this.ultima = carta.tipo;
    this.anotar(this.jugadores[id].nombre + " juega " + carta.tipo.name + ".");
    this.tareas.push({
      generador: this.efecto(carta.tipo.id, id, anterior, objetivo),
      carta: carta.tipo,
      fueraDeTurno,
      suspendida: this.pendiente,
    });
    this.avanzarTarea();
  }

  avanzarTarea(respuesta) {
    const tarea = this.tareas.at(-1);
    const paso = tarea.generador.next(respuesta);
    if (!paso.done) {
      this.pendiente = paso.value;
      return;
    }
    this.tareas.pop();
    this.pendiente = tarea.suspendida;
    this.reponer();
    if (this.terminada) {
      this.pendiente = null;
      this.tareas.length = 0;
      this.fase = "fin";
    } else if (!tarea.fueraDeTurno) {
      this.siguiente();
    }
  }

  * objetivo(actor, propio = false) {
    const opciones = this.jugadores.flatMap((jugador, id) =>
      (id !== actor || propio) && !this.podio.includes(id)
        ? [{ id, texto: jugador.nombre }] : []);
    if (!opciones.length) return undefined;
    if (opciones.length === 1) return opciones[0].id;
    return yield { actor, texto: "Elige un objetivo", opciones };
  }

  * permitir(actor, objetivo) {
    if (objetivo === undefined) return false;
    if (actor === objetivo) return true;
    const rival = this.jugadores[objetivo];
    if (rival.protegido) {
      this.anotar("Guardaespaldas protege a " + rival.nombre + ".");
      return false;
    }
    const titan = rival.mano.find(carta => carta.tipo.id === "titan");
    if (!titan) return true;
    const carta = this.tareas.at(-1).carta;
    const cancelar = yield {
      actor: objetivo,
      texto: this.jugadores[actor].nombre + " juega " + carta.name + ". " + carta.effect +
        " Puedes usar Titán para cancelar el efecto sobre ti.",
      opciones: [{ id: "cancelar", texto: "Usar Titán" }, { id: "pasar", texto: "Dejar pasar" }],
    };
    if (cancelar !== "cancelar") return true;
    this.descartar(objetivo, titan.id, false);
    this.ultima = titan.tipo;
    this.anotar(rival.nombre + " cancela el efecto con Titán.");
    return false;
  }

  * elegirCarta(actor, texto, cartas, { opcional = false, oculta = false, descartar = false } = {}) {
    if (!cartas.length) return null;
    const orden = oculta ? this.barajar([...cartas]) : cartas;
    const opciones = orden.map((carta, indice) => ({
      id: oculta ? String(indice) : carta.id,
      texto: oculta ? "Carta boca abajo " + (indice + 1) : carta.tipo.name + " (" + carta.tipo.value + ")",
    }));
    if (opcional) opciones.push({ id: "pasar", texto: "Pasar" });
    const seleccion = yield { actor, texto, opciones, descartar, elegirEnMano: !oculta };
    return orden[opciones.findIndex(opcion => opcion.id === seleccion)] ?? null;
  }

  * pedirDescartes(actor, cantidad) {
    for (let i = 0; i < cantidad && this.jugadores[actor].mano.length; i++) {
      const carta = yield* this.elegirCarta(actor, "Elige una carta para descartar", this.jugadores[actor].mano, { descartar: true });
      this.descartar(actor, carta.id);
    }
  }

  mostrar(id, cartas, visiblePara = null) {
    const nombres = cartas.map(carta => carta.tipo.name + " (" + carta.tipo.value + ")").join(", ");
    this.anotar(this.jugadores[id].nombre + " muestra " + (nombres || "una mano vacía") + ".", visiblePara);
  }

  * efecto(tipo, actor, anterior, objetivoMago) {
    const jugador = this.jugadores[actor];
    const mano = () => jugador.mano;
    const avanzar = pasos => this.mover(actor, pasos);
    let id, rival, propia, ajena, diferencia, carta, decision;
    switch (tipo) {
      case "muerte":
        id = yield* this.objetivo(actor);
        if (!(yield* this.permitir(actor, id))) break;
        carta = yield* this.elegirCarta(actor, "Descarta una carta del rival boca abajo", this.jugadores[id].mano, { oculta: true });
        if (carta && this.descartar(id, carta.id).tipo.value <= 0) avanzar(1);
        break;
      case "perro":
        id = (actor + 1) % this.jugadores.length;
        while (this.podio.includes(id)) id = (id + 1) % this.jugadores.length;
        if (yield* this.permitir(actor, id)) {
          this.jugadores[id].saltar++;
          this.anotar(this.jugadores[id].nombre + " perderá su próximo turno.");
        }
        break;
      case "ave-fenix":
        for (const item of [...mano()]) this.descartar(actor, item.id);
        this.robar(actor, 3);
        break;
      case "gato": this.robar(actor, 2); break;
      case "caballo-de-troya":
        id = yield* this.objetivo(actor);
        if (yield* this.permitir(actor, id)) yield* this.pedirDescartes(id, 1);
        break;
      case "rana-de-la-suerte": avanzar(2); break;
      case "esclavo":
        carta = yield* this.elegirCarta(actor, "Puedes mostrar una carta de valor mayor que 4", mano().filter(item => item.tipo.value > 4), { opcional: true });
        if (carta) { this.mostrar(actor, [carta]); avanzar(1); }
        break;
      case "loco":
        id = yield* this.objetivo(actor);
        if (!(yield* this.permitir(actor, id)) || !mano().length || !this.jugadores[id].mano.length) break;
        propia = yield* this.elegirCarta(actor, "Elige tu carta para el duelo de Loco", mano());
        ajena = yield* this.elegirCarta(id, "Elige tu carta para el duelo de Loco", this.jugadores[id].mano);
        this.descartar(actor, propia.id);
        this.descartar(id, ajena.id);
        diferencia = propia.tipo.value - ajena.tipo.value;
        if (diferencia > 0) { avanzar(2); this.mover(id, -1); }
        if (diferencia < 0) { this.mover(id, 2); avanzar(-1); }
        break;
      case "vagabundo":
      case "influencer":
        id = yield* this.objetivo(actor);
        if (!(yield* this.permitir(actor, id)) || !mano().length || !this.jugadores[id].mano.length) break;
        rival = this.jugadores[id];
        const ordenar = (a, b) => (a.tipo.value - b.tipo.value) * (tipo === "vagabundo" ? 1 : -1);
        propia = [...mano()].sort(ordenar)[0];
        ajena = [...rival.mano].sort(ordenar)[0];
        this.mostrar(actor, [propia]);
        this.mostrar(id, [ajena]);
        diferencia = propia.tipo.value - ajena.tipo.value;
        if (tipo === "vagabundo") {
          if (diferencia < 0) avanzar(2);
        } else {
          if (diferencia > 0) { avanzar(1); this.mover(id, -1); }
          if (diferencia < 0) { this.mover(id, 1); avanzar(-1); }
        }
        break;
      case "filosofo":
        id = yield* this.objetivo(actor);
        if (!(yield* this.permitir(actor, id))) break;
        [propia] = this.robar(actor, 1);
        [ajena] = this.robar(id, 1);
        if (!propia || !ajena) break;
        this.mostrar(actor, [propia]);
        this.mostrar(id, [ajena]);
        if (propia.tipo.value > ajena.tipo.value) {
          this.robar(actor, 1);
          yield* this.pedirDescartes(id, 1);
        } else if (propia.tipo.value < ajena.tipo.value) yield* this.pedirDescartes(actor, 1);
        break;
      case "nini": this.robar(actor, 1); break;
      case "camello":
        this.robar(actor, 1);
        yield* this.pedirDescartes(actor, 1);
        carta = yield* this.elegirCarta(actor, "Puedes mostrar una carta de valor -1 o menor", mano().filter(item => item.tipo.value <= -1), { opcional: true });
        if (carta) { this.mostrar(actor, [carta]); avanzar(1); }
        break;
      case "trabajador": avanzar(1); break;
      case "artesano": avanzar(jugador.posicion <= 3 ? 2 : 1); break;
      case "policia":
        id = yield* this.objetivo(actor);
        if (yield* this.permitir(actor, id)) this.mover(id, -1);
        break;
      case "detective":
        id = yield* this.objetivo(actor);
        if (!(yield* this.permitir(actor, id))) break;
        decision = yield {
          actor, texto: "Nombra una carta que creas que tiene el rival",
          opciones: CARTAS.map(item => ({ id: item.id, texto: item.name })),
        };
        carta = this.jugadores[id].mano.find(item => item.tipo.id === decision);
        this.anotar(jugador.nombre + " busca " + porTipo.get(decision).name + ".");
        if (carta) { this.mostrar(id, [carta]); this.mover(id, -2); }
        else this.anotar("El rival no tiene esa carta.");
        break;
      case "guardaespaldas":
        jugador.protegido = true;
        this.anotar(jugador.nombre + " queda protegido hasta su próximo turno.");
        break;
      case "abogado":
      case "sectario":
        id = yield* this.objetivo(actor);
        if (yield* this.permitir(actor, id)) {
          rival = this.jugadores[id];
          decision = "si";
          if (tipo === "sectario") {
            this.mostrar(id, rival.mano, actor);
            decision = yield {
              actor, texto: "¿Quieres intercambiar tu mano con la del rival?",
              opciones: [{ id: "si", texto: "Intercambiar" }, { id: "no", texto: "Conservar mi mano" }],
            };
          }
          if (decision === "si") {
            [jugador.mano, rival.mano] = [rival.mano, jugador.mano];
            this.anotar(jugador.nombre + " y " + rival.nombre + " intercambian sus manos.");
          }
        }
        if (tipo === "sectario") avanzar(1);
        break;
      case "banquero": if (anterior?.value >= 7) avanzar(2); break;
      case "musico": this.robar(actor, 2); yield* this.pedirDescartes(actor, 2); break;
      case "sacerdote":
        id = yield* this.objetivo(actor);
        if ((yield* this.permitir(actor, id)) && this.jugadores[id].mano.length >= 2) {
          this.mostrar(id, this.jugadores[id].mano);
        }
        break;
      case "arlequin": this.robar(actor, 2); yield* this.pedirDescartes(actor, 1); break;
      case "futbolista":
        carta = yield* this.elegirCarta(actor, "Descarta una carta para avanzar dos casillas", mano(), { descartar: true });
        if (carta) { this.descartar(actor, carta.id); avanzar(2); }
        break;
      case "capo":
        avanzar(1);
        if (this.terminada) break;
        id = yield* this.objetivo(actor);
        if (yield* this.permitir(actor, id)) this.mover(id, -1);
        break;
      case "politico":
        id = yield* this.objetivo(actor, true);
        if (yield* this.permitir(actor, id)) {
          rival = this.jugadores[id];
          const cantidad = rival.mano.length;
          for (const item of [...rival.mano]) this.descartar(id, item.id);
          this.robar(id, cantidad);
        }
        avanzar(1);
        break;
      case "titan":
        this.anotar("Titán se activa como reacción a una carta rival.");
        break;
      case "astronauta": avanzar(1); if (jugador.posicion >= 8) this.robar(actor, 1); break;
      case "mago":
        id = objetivoMago ?? (yield* this.objetivo(actor, true));
        if (yield* this.permitir(actor, id)) {
          this.jugadores[id].bloqueoRobo = true;
          this.anotar(this.jugadores[id].nombre + " se saltará su próximo robo.");
        }
        break;
      case "arcangel": avanzar(1); this.robar(actor, 3); yield* this.pedirDescartes(actor, 2); break;
      case "semidios": avanzar(1); this.repetir = true; break;
      case "ojo-que-todo-lo-ve":
        avanzar(1);
        this.jugadores.forEach((otro, id) => { if (id !== actor) this.mostrar(id, otro.mano, actor); });
        break;
    }
  }

  vista(actor) {
    const mano = this.jugadores[actor].mano.slice();
    return {
      actor, revision: this.revision, meta: this.modo.meta, podio: this.podio.slice(),
      activa: !this.terminada || this.tareas.length > 0,
      activo: this.activo, fase: this.fase,
      mazo: this.mazo.length, descartes: this.descartes.length,
      ultima: this.ultima,
      cartasJugadas: this.cartasJugadas.slice(),
      jugadores: this.jugadores.map(({ nombre, mano, posicion, protegido, bloqueoRobo }) =>
        ({ nombre, cartas: mano.length, posicion, protegido, bloqueoRobo })),
      mano,
      pendiente: this.pendiente?.actor === actor ? this.pendiente : null,
      esperando: this.pendiente?.actor ?? null,
      magos: this.magos(actor),
      historial: this.historial.filter(registro =>
        registro.visiblePara === null || registro.visiblePara === actor).map(registro => registro.texto),
    };
  }
}

