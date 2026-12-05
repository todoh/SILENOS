"use strict";

const configuracionFirebase = {
  apiKey: "AIzaSyBxlmzjYjOEAwc_DVtFpt9DnN7XnuRkbKw",
  authDomain: "silenos-fc5e5.firebaseapp.com",
  databaseURL: "https://silenos-fc5e5-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "silenos-fc5e5",
  appId: "1:314671855826:web:ea0af5cd962baa1fd6150b"
};

let accesoFirebase;
function conectarFirebase() {
  accesoFirebase ??= (async () => {
    const sdk = "https://www.gstatic.com/firebasejs/11.10.0/";
    const [apps, auth, db] = await Promise.all([
      import(sdk + "firebase-app.js"), import(sdk + "firebase-auth.js"), import(sdk + "firebase-database.js")
    ]);
    const app = apps.initializeApp(configuracionFirebase);
    const sesion = auth.initializeAuth(app, { persistence: auth.inMemoryPersistence });
    const { user } = await auth.signInAnonymously(sesion);
    return { db, base: db.getDatabase(app), uid: user.uid };
  })().catch(error => {
    accesoFirebase = undefined;
    throw error;
  });
  return accesoFirebase;
}

class SalaOnline {
  constructor({ nombre, codigo, alEstado, alMensaje, alCerrar }) {
    this.nombre = nombre;
    this.actor = codigo ? 1 : 0;
    this.codigo = codigo || Array.from(crypto.getRandomValues(new Uint8Array(10)), byte => byte.toString(16).padStart(2, "0")).join("");
    this.alEstado = alEstado;
    this.alMensaje = alMensaje;
    this.alCerrar = alCerrar;
    this.limpieza = [];
    this.candidatos = [];
    this.senales = Promise.resolve();
    this.ultimoMensaje = 0;
    this.inicioCorte = null;
    this.cerrada = false;
  }

  async abrir() {
    const { db, base, uid } = await conectarFirebase();
    if (this.cerrada) return;
    this.db = db;
    this.ref = ruta => db.ref(base, "eceaSalas/" + this.codigo + ruta);
    this.uid = uid;
    const iceServers = globalThis.ECEA_ICE_SERVERS ?? [{ urls: "stun:stun.l.google.com:19302" }];
    this.peer = new RTCPeerConnection({ iceServers });
    this.peer.onicecandidate = evento => {
      if (evento.candidate) this.enviarSenal({ candidato: evento.candidate.toJSON() });
    };
    this.peer.onconnectionstatechange = () => {
      if (["disconnected", "failed", "closed"].includes(this.peer.connectionState)) this.marcarCorte();
    };
    this.peer.ondatachannel = evento => this.usarCanal(evento.channel);
    const miembro = { uid, nombre: this.nombre };
    if (this.actor === 0) {
      await db.set(this.ref(""), { anfitrion: miembro, vence: Date.now() + 2 * 60 * 60 * 1000 });
    } else {
      await db.set(this.ref("/invitado"), miembro);
    }
    if (this.cerrada) {
      await db.remove(this.ref(this.actor === 0 ? "" : "/invitado")).catch(() => {});
      return;
    }
    this.registrada = true;
    const sala = await db.get(this.ref(""));
    if (this.cerrada) return;
    this.nombres = [sala.val().anfitrion.nombre, sala.val().invitado?.nombre];
    if (this.actor === 1) this.esperarConexion();
    this.limpieza.push(db.onChildAdded(this.ref("/senales/" + (1 - this.actor)), entrada => {
      this.senales = this.senales.then(() => this.recibirSenal(entrada.val())).catch(error => this.fallar(error));
    }, error => this.fallar(error)));
    if (this.actor === 0) {
      this.limpieza.push(db.onValue(this.ref("/invitado"), entrada => {
        if (this.cerrada) return;
        if (!entrada.exists()) {
          if (this.canal && this.inicioCorte === null) this.cerrar("El otro jugador ha salido de la sala.", false);
          return;
        }
        if (this.canal) return;
        this.nombres[1] = entrada.val().nombre;
        this.esperarConexion();
        this.usarCanal(this.peer.createDataChannel("ecea"));
        this.ofrecer().catch(error => this.fallar(error));
      }, error => this.fallar(error)));
    }
    this.latido = setInterval(() => this.comprobarConexion(), 250);
  }

  async ofrecer() {
    await this.peer.setLocalDescription(await this.peer.createOffer());
    await this.enviarSenal({ descripcion: this.peer.localDescription.toJSON() });
  }

  esperarConexion() {
    this.limiteInicial = setTimeout(() => {
      this.cerrar("No se pudo establecer la conexión entre los jugadores.", false);
    }, 30000);
  }

  enviarSenal(datos) {
    if (this.cerrada || !this.registrada) return Promise.resolve();
    return this.db.push(this.ref("/senales/" + this.actor), datos).catch(error => this.fallar(error));
  }

  async recibirSenal(datos) {
    if (this.cerrada) return;
    if (datos.descripcion) {
      await this.peer.setRemoteDescription(datos.descripcion);
      for (const candidato of this.candidatos.splice(0)) await this.agregarCandidato(candidato);
      if (datos.descripcion.type === "offer") {
        await this.peer.setLocalDescription(await this.peer.createAnswer());
        await this.enviarSenal({ descripcion: this.peer.localDescription.toJSON() });
      }
    } else if (datos.candidato) {
      if (!this.peer.remoteDescription || datos.candidato.usernameFragment &&
          !this.peer.remoteDescription.sdp.includes("a=ice-ufrag:" + datos.candidato.usernameFragment)) {
        this.candidatos.push(datos.candidato);
      } else {
        await this.agregarCandidato(datos.candidato);
      }
    }
  }

  async agregarCandidato(candidato) {
    try { await this.peer.addIceCandidate(candidato); }
    catch (error) { if (error.name !== "OperationError") throw error; }
  }

  usarCanal(canal) {
    this.canal = canal;
    canal.onopen = () => this.enviar({ tipo: "latido" });
    canal.onclose = () => this.marcarCorte();
    canal.onmessage = evento => {
      let mensaje;
      try { mensaje = JSON.parse(evento.data); } catch { return; }
      if (!mensaje || typeof mensaje !== "object" || this.cerrada) return;
      if (this.inicioCorte !== null && Date.now() - this.inicioCorte >= 5000) {
        this.cerrar("Se agotaron los 5 segundos de reconexión.");
        return;
      }
      this.ultimoMensaje = Date.now();
      if (mensaje.tipo === "latido") this.enviar({ tipo: "latido-recibido" });
      if (!this.conectada) {
        clearTimeout(this.limiteInicial);
        this.conectada = true;
        this.estuvoConectada = true;
        this.inicioCorte = null;
        this.reinicio = false;
        this.alEstado("conectada");
      }
      if (mensaje.tipo === "salir") this.cerrar("El otro jugador ha salido de la sala.", false);
      else if (!["latido", "latido-recibido"].includes(mensaje.tipo)) this.alMensaje(mensaje);
    };
  }

  enviar(mensaje) {
    if (this.canal?.readyState !== "open") return false;
    try {
      this.canal.send(JSON.stringify(mensaje));
      return true;
    } catch { return false; }
  }

  marcarCorte() {
    if (this.cerrada || !this.estuvoConectada || this.inicioCorte !== null) return;
    this.conectada = false;
    this.inicioCorte = Date.now();
    this.alEstado("reconectando", 5);
  }

  comprobarConexion() {
    const ahora = Date.now();
    if (!this.ultimoLatido || ahora - this.ultimoLatido >= 750) {
      this.ultimoLatido = ahora;
      this.enviar({ tipo: "latido" });
    }
    if (this.conectada && ahora - this.ultimoMensaje > 2200) this.marcarCorte();
    if (this.inicioCorte === null) return;
    const transcurrido = ahora - this.inicioCorte;
    if (transcurrido >= 5000) {
      this.cerrar("Se agotaron los 5 segundos de reconexión.", false);
      return;
    }
    if (this.actor === 0 && !this.reinicio && transcurrido >= 1000 && this.peer.signalingState === "stable") {
      this.reinicio = true;
      if (this.canal?.readyState === "closed") this.usarCanal(this.peer.createDataChannel("ecea"));
      this.peer.restartIce();
      this.ofrecer().catch(error => this.fallar(error));
    }
    this.alEstado("reconectando", Math.ceil((5000 - transcurrido) / 1000));
  }

  fallar(error) {
    if (this.cerrada || this.estuvoConectada) return;
    this.cerrar("No se pudo conectar con la sala. " + (error.code || error.message), false);
  }

  cerrar(motivo, avisar = true) {
    if (this.cerrada) return;
    if (avisar) this.enviar({ tipo: "salir" });
    this.cerrada = true;
    this.conectada = false;
    clearInterval(this.latido);
    clearTimeout(this.limiteInicial);
    this.limpieza.forEach(detener => detener());
    this.peer?.close();
    if (this.registrada) this.db.remove(this.ref(this.actor === 0 ? "" : "/invitado")).catch(() => {});
    this.alCerrar(motivo);
  }
}

class VestíbuloOnline {
  constructor(nombre, aviso, iniciar) {
    this.nombre = nombre;
    this.aviso = aviso;
    this.iniciar = iniciar;
    this.panel = document.getElementById("sala-principal");
    this.lista = document.getElementById("jugadores-online");
    this.retos = document.getElementById("retos-online");
    this.detener = [];
  }

  async abrir() {
    try {
      const { db, base, uid } = await conectarFirebase();
      if (this.cerrado) return;
      this.db = db;
      this.uid = uid;
      this.ref = ruta => db.ref(base, "eceaVestibulo/" + ruta);
      this.presencia = this.ref("jugadores/" + uid);
      this.panel.hidden = false;
      this.aviso.textContent = "Buscando jugadores disponibles…";
      this.detener.push(db.onValue(db.ref(base, ".info/connected"), async entrada => {
        if (!entrada.val() || this.cerrado) return;
        try {
          await db.onDisconnect(this.presencia).remove();
          if (!this.cerrado) await db.set(this.presencia, { nombre: this.nombre });
        } catch { this.error(); }
      }));
      this.detener.push(db.onValue(this.ref("jugadores"), entrada => {
        this.jugadores = entrada.val() || {};
        if (!this.ocupado) this.aviso.textContent = "Elige a quién retar.";
        this.pintar();
      }, () => this.error()));
      this.detener.push(db.onValue(this.ref("retos/" + uid), entrada => {
        this.entrantes = entrada.val() || {};
        if (this.aceptado) {
          const reto = this.entrantes[this.aceptado];
          if (reto?.estado === "listo") this.iniciar(this.nombre, reto.codigo);
          else if (!reto) {
            this.liberar("El reto ya no está disponible.");
          }
        }
        this.pintar();
      }, () => this.error()));
    } catch { this.error(); }
  }

  fila(texto, acciones = []) {
    const fila = document.createElement("p");
    fila.className = "fila-vestibulo";
    const etiqueta = document.createElement("span");
    etiqueta.textContent = texto;
    fila.append(etiqueta);
    for (const [titulo, accion] of acciones) {
      const control = document.createElement("button");
      control.type = "button";
      control.className = "secundario";
      control.textContent = titulo;
      control.addEventListener("click", accion);
      fila.append(control);
    }
    return fila;
  }

  pintar() {
    if (this.cerrado) return;
    const jugadores = Object.entries(this.jugadores || {}).filter(([uid]) => uid !== this.uid);
    this.lista.replaceChildren(...jugadores.map(([uid, jugador]) =>
      this.fila(jugador.nombre, this.ocupado ? [] : [["Retar", () => this.retar(uid)]])));
    if (!jugadores.length) this.lista.append(this.fila("No hay otros jugadores disponibles."));
    const retos = Object.entries(this.entrantes || {}).filter(([uid, reto]) =>
      !this.ocupado && this.jugadores?.[uid] && reto.estado === "pendiente" && reto.vence > Date.now());
    this.retos.replaceChildren(...retos.map(([uid]) => this.fila(this.jugadores[uid].nombre + " te reta", [
      ["Aceptar", () => this.responder(uid, "aceptado")],
      ["Rechazar", () => this.responder(uid, "rechazado")]
    ])));
    if (this.rutaSaliente) this.retos.append(this.fila("Reto enviado", [["Cancelar", () => {
      this.db.remove(this.rutaSaliente).catch(() => {});
      this.liberar("Reto cancelado.");
    }]]));
  }

  async retar(uid) {
    if (this.ocupado || this.cerrado) return;
    this.ocupado = true;
    const ruta = this.ref("retos/" + uid + "/" + this.uid);
    this.aviso.textContent = "Esperando respuesta…";
    this.pintar();
    try {
      await this.db.set(ruta, { estado: "pendiente", vence: Date.now() + 30000 });
      if (this.cerrado) { await this.db.remove(ruta); return; }
      this.rutaSaliente = ruta;
      this.pintar();
      this.limite = setTimeout(() => {
        this.db.remove(ruta).catch(() => {});
        this.liberar("El reto ha caducado.");
      }, 30000);
      this.dejarReto = this.db.onValue(ruta, entrada => {
        const reto = entrada.val();
        if (this.cerrado) return;
        if (reto?.estado === "aceptado") {
          this.iniciar(this.nombre, "", codigo => this.db.update(ruta, { estado: "listo", codigo }));
        } else if (reto?.estado === "rechazado") {
          this.db.remove(ruta).catch(() => {});
          this.liberar("El otro jugador ha rechazado el reto.");
        }
      }, () => this.error());
    } catch { this.error(); }
  }

  async responder(uid, estado) {
    if (this.ocupado || this.cerrado) return;
    if (estado === "aceptado") {
      this.ocupado = true;
      this.aceptado = uid;
      this.aviso.textContent = "Preparando el duelo…";
      this.limite = setTimeout(() => this.liberar("El anfitrión no abrió la partida."), 15000);
      this.pintar();
    }
    try { await this.db.update(this.ref("retos/" + this.uid + "/" + uid), { estado }); }
    catch { this.liberar("El reto ya no está disponible."); }
  }

  liberar(mensaje) {
    clearTimeout(this.limite);
    this.dejarReto?.();
    this.dejarReto = null;
    this.aceptado = null;
    this.rutaSaliente = null;
    this.ocupado = false;
    this.aviso.textContent = mensaje;
    this.pintar();
  }

  error() {
    if (!this.cerrado) this.liberar("No se pudo acceder a la sala principal. Comprueba la conexión y las reglas de Firebase.");
  }

  cerrar(conservarReto = false) {
    this.cerrado = true;
    this.panel.hidden = true;
    clearTimeout(this.limite);
    this.dejarReto?.();
    this.detener.forEach(detener => detener());
    if (this.rutaSaliente && !conservarReto) this.db.remove(this.rutaSaliente).catch(() => {});
    if (this.presencia) this.db.remove(this.presencia).catch(() => {});
  }
}
