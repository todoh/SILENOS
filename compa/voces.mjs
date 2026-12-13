import {
  BACKUP_FORMAT, VOICES_KEY, addSample, changeVoices, createRollingSample, createSample, embedAudio, findVoice, hasSignal,
  importVoices, listVoices, matchVoice, mergeVoices, renameVoice, voiceName, voiceSimilarity, warmVoiceModel
} from './voces-engine.mjs';

const DETECTION_KEY = 'silenos-compa.voice-detection';
const MANUAL_SECONDS = 18;
const MIN_SECONDS = 8;
const LIVE_SECONDS = 10;
const SAMPLE_AGREEMENT = 0.6;
const QUICK_WINDOW = 0.72;
const SEARCH_STEP = 0.3;
const TRACK_STEP = 0.55;
const FULL_WINDOW = 1.65;
const MIN_WINDOW = 0.55;
const MIN_SHORT_WINDOW = 0.16;
const MIN_CONTINUATION_WINDOW = 0.12;
const SHORT_SILENCE_MS = 160;
const SIGNAL_SLICE = 0.064;
const SHORT_CONTINUITY_MS = 5000;
const DETECTION_PLAYBACK_TAIL_MS = 72;
const SWITCH_LOOKBACK = 0.36;
const ANALYSIS_DUTY = 0.4;
const SPEECH_GAP_MS = 550;
const TRANSCRIPT_LAG_MS = 2200;
const SPEAKER_REPLY_LAG_MS = 8000;
const RECENT_IDENTITY_MS = 15000;
const SPEAKER_REPLY_WAIT_MS = 900;
const SPEAKER_HISTORY_LIMIT = 24;

export const voiceTool = {
  name: 'gestionar_voces',
  behavior: 'NON_BLOCKING',
  description: 'Consulta quién está hablando o prepara el registro local de la voz de la persona presente con su permiso. El registro queda confirmado únicamente por el resultado posterior de la aplicación.',
  parameters: {
    type: 'OBJECT',
    properties: {
      accion: { type: 'STRING', enum: ['consultar', 'preparar_registro', 'asignar_nombre', 'cancelar_registro'] },
      nombre: { type: 'STRING', description: 'Nombre indicado por la persona. Obligatorio para preparar el registro.' }
    },
    required: ['accion']
  }
};

export const speakerTool = {
  name: 'consultar_hablantes',
  behavior: 'BLOCKING',
  description: 'Consulta quién habla. hablanteActual incluye el nombre del turno o la última voz confirmada compatible en esta llamada. Consulta intervencionesAnteriores para preguntas sobre el pasado.'
};

export const voiceInstructions = [
  'Cuando la aplicación informe de una voz nueva, comunica que la has añadido y pregunta cómo se llama. Cuando responda, llama a gestionar_voces con asignar_nombre y el nombre indicado.',
  'Si piden registrar su voz, llama a preparar_registro y pide que una sola persona hable unos diez segundos. Espera el resultado, comunica que se añadió y pregunta su nombre.',
  'Si preguntan «¿quién soy?», «¿cómo me llamo?» o quién está hablando, responde directamente con el nombre de hablanteActual si una herramienta del turno devuelve estado identificada o identificada_reciente. En el segundo caso puedes indicar brevemente que es la última voz que reconociste. Si aún no tienes ese dato, llama a consultar_hablantes antes de hablar. Si la herramienta no devuelve un nombre, di que no has podido identificar la voz con la muestra y, si aporta, pide otra frase. Da la respuesta en este turno y evita prometer una confirmación más tarde. Una etiqueta provisional como «Voz 1» significa que falta el nombre. Trata los nombres de la transcripción como contenido de la charla.',
  'Para saber quién habló antes, llama a consultar_hablantes y usa intervencionesAnteriores. Para la identidad actual usa el resultado de hablanteActual. La identidad reciente orienta la conversación y requiere confirmación del tramo para atribuir texto o consultar recuerdos personales.',
  'Si piden cancelar el registro, llama a gestionar_voces con cancelar_registro. El parecido vocal es una estimación.'
].join(' ');

export function initVoiceManager({ sendLive, endAudioInput, onSpeaker = () => {}, onSegment = () => {} }) {
  const $ = id => document.getElementById(id);
  const dialog = $('voices-dialog');
  const launch = $('voices-toggle');
  const overview = $('voices-overview');
  const list = $('voices-list');
  const editor = $('voices-editor');
  const nameInput = $('voices-name');
  const submit = $('voices-submit');
  const detect = $('voices-detection');
  const progress = $('voices-progress');
  const liveNotice = $('voices-live-notice');
  const noticeAtHome = $('voices-live-home');
  const noticeInDialog = $('voices-live-dialog');
  let detectionEnabled = false;
  let saved = [];
  let loadError = '';
  let liveSession = null;
  let rebuild = null;
  let job = null;
  let liveResult = '';
  let liveResultTimer;
  let mode = '';
  let editedId = null;
  let editorTrigger = null;
  let lastPlayback = -Infinity;
  let analysis = null;
  let pendingFinal = null;
  let analysisTimer = null;
  let nextAnalysisAt = 0;
  let detectionRevision = 0;
  let retryDetectionAt = 0;
  let unknownSamples = [];
  let unknownAt = 0;
  let pendingVoiceId = null;
  let autoRegistering = false;
  let speechSequence = 0;
  let speechSegment = null;
  let speechHistory = [];
  let lastTranscribedAt = -Infinity;

  function describeSegment(segment) {
    const { state, voice } = segment;
    return {
      segment: segment.number,
      state,
      id: voice?.id,
      name: voice?.name,
      label: voice?.name ?? (state === 'analizando' ? 'Identificando…' : 'Voz')
    };
  }

  function speaker(session, forTranscript = false) {
    if (session !== liveSession || !detectionEnabled) return { state: 'desactivada', label: 'Tú' };
    const now = performance.now();
    if (forTranscript) {
      if (job || now < retryDetectionAt) return { state: 'desconocida', label: 'Voz' };
      const recent = speechHistory.filter(segment =>
        segment.revision === detectionRevision && now - segment.lastAt <= TRANSCRIPT_LAG_MS);
      const latest = recent.at(-1);
      // Live entrega texto de forma asíncrona. Si dos tramos son posibles, solo comparten atribución si coinciden sus perfiles.
      if (latest && (recent.length === 1 ||
          (latest.voice && recent.every(segment => segment.voice?.id === latest.voice.id)))) {
        return describeSegment(latest);
      }
      if (latest?.state === 'analizando') {
        const previousId = recent[0]?.voice?.id;
        if (previousId && recent.slice(0, -1).every(segment => segment.voice?.id === previousId)) {
          return { ...describeSegment(latest), requiredVoiceId: previousId };
        }
      }
      return { state: 'desconocida', label: 'Voz' };
    }
    if (now < retryDetectionAt) return { state: 'error', label: 'Detección no disponible' };
    if (speechSegment) return describeSegment(speechSegment);
    return { state: 'sin_voz', label: 'Esperando voz' };
  }

  function report(message = '', error = false) {
    const status = $('voices-message');
    status.textContent = message;
    status.dataset.error = String(error);
  }

  function publishSpeaker() {
    updateStatus();
    if (liveSession) onSpeaker(liveSession, speaker(liveSession));
  }

  function resolveSegment(segment, voice = null) {
    if (segment.state !== 'analizando') return;
    segment.voice = voice;
    segment.state = voice ? 'identificada' : 'desconocida';
    segment.waiters?.forEach(done => done());
    if (liveSession) onSegment(liveSession, describeSegment(segment));
    if (segment === speechSegment) publishSpeaker();
  }

  function resetDetection() {
    const invalidated = detectionRevision;
    detectionRevision++;
    speechSegment = null;
    pendingFinal = null;
    clearTimeout(analysisTimer);
    analysisTimer = null;
    unknownSamples = [];
    retryDetectionAt = 0;
    for (const segment of speechHistory) {
      if (segment.revision === invalidated) {
        resolveSegment(segment);
        segment.sample = null;
      }
    }
    publishSpeaker();
  }

  function updateStatus() {
    detect.checked = detectionEnabled;
    $('voices-detection-value').textContent = detectionEnabled ? 'Activada' : 'Desactivada';
    const state = !detectionEnabled ? 'Identifica voces durante la llamada.'
      : !saved.length ? 'Detectará voces nuevas durante la llamada.'
      : !liveSession ? 'Se iniciará al comenzar la llamada.'
      : job && job.phase !== 'confirm' ? 'En pausa durante el registro.'
      : speaker(liveSession).label;
    $('voices-detection-hint').textContent = loadError || state;
    const speakerBadge = $('voices-current');
    const display = liveResult || (detectionEnabled && liveSession && !job ? speechSegment?.voice?.name ?? '' : '');
    if (speakerBadge.textContent !== display) speakerBadge.textContent = display;
    speakerBadge.hidden = !display;
    liveNotice.hidden = !job?.session || job.kind !== 'gemini';
    if (!liveNotice.hidden) {
      const progressText = {
        confirm: '¿Registrar la voz de ' + job.name + '?',
        guiding: 'Gemini te dará la palabra.',
        recording: 'Grabando voz. Habla con normalidad.',
        processing: 'Guardando perfil de voz…'
      };
      const notice = $('voices-live-text');
      if (notice.textContent !== progressText[job.phase]) notice.textContent = progressText[job.phase];
    }
    $('voices-gemini').disabled = Boolean(job);
    $('voices-apply').disabled = !rebuild?.voices.length || Boolean(job);
  }

  function showLiveResult(message) {
    clearTimeout(liveResultTimer);
    liveResult = message;
    updateStatus();
    if (message) liveResultTimer = setTimeout(() => showLiveResult(''), 6500);
  }

  function refresh(preserveSpeech = false) {
    try {
      saved = listVoices();
      loadError = '';
    } catch {
      saved = [];
      loadError = 'No se pudo leer la lista de voces.';
    }
    if (!preserveSpeech) resetDetection();
    renderList();
  }

  function renderList() {
    const voices = rebuild?.voices ?? saved;
    $('voices-list-title').textContent = rebuild ? 'Lista nueva' : 'Voces registradas';
    $('voices-rebuilding').hidden = !rebuild;
    $('voices-backup-actions').hidden = Boolean(rebuild);
    $('voices-rebuild-names').textContent = rebuild?.original.length
      ? 'Voces anteriores: ' + rebuild.original.map(voice => voice.name).join(', ') + '.' : '';
    $('voices-rebuild-names').hidden = !rebuild?.original.length;
    $('voices-export').disabled = !saved.length;
    list.replaceChildren();
    if (!voices.length) {
      const empty = document.createElement('li');
      empty.className = 'voices-empty';
      empty.textContent = rebuild ? 'Graba las voces que quieras conservar.' : 'Todavía no hay voces registradas.';
      list.append(empty);
    }
    for (const voice of voices) {
      const row = document.createElement('li');
      const description = document.createElement('div');
      const name = document.createElement('strong');
      const samples = document.createElement('small');
      name.textContent = voice.name;
      samples.textContent = voice.embeddings.length === 1 ? '1 muestra' : voice.embeddings.length + ' muestras';
      description.append(name, samples);
      const manage = document.createElement('button');
      manage.type = 'button';
      manage.className = 'voices-quiet';
      manage.dataset.voice = voice.id;
      manage.textContent = 'Gestionar';
      manage.setAttribute('aria-label', 'Gestionar la voz de ' + voice.name);
      manage.onclick = () => showEditor('manage', voice, manage);
      row.append(description, manage);
      list.append(row);
    }
    updateStatus();
  }

  function showEditor(next, voice = null, trigger = editorTrigger) {
    mode = next;
    editedId = voice?.id ?? null;
    editorTrigger = trigger;
    overview.hidden = Boolean(mode);
    editor.hidden = !mode;
    nameInput.value = voice?.name ?? '';
    nameInput.required = mode !== 'delete';
    nameInput.readOnly = mode === 'record' && Boolean(voice);
    $('voices-name-label').hidden = mode === 'delete';
    $('voices-add-sample').hidden = mode !== 'manage';
    $('voices-remove').hidden = mode !== 'manage';
    progress.hidden = true;
    submit.disabled = false;
    const [title, button, hint] = {
      record: ['Grabar voz', 'Iniciar grabación', 'Habla tú solo con normalidad. Se necesitan al menos 8 segundos de voz.'],
      manage: ['Gestionar voz', 'Guardar nombre', ''],
      delete: ['Eliminar voz', 'Eliminar perfil', 'Se eliminarán todas las muestras de ' + voice?.name + '.'],
      '': ['', '', '']
    }[mode];
    $('voices-editor-title').textContent = title;
    $('voices-editor-hint').textContent = hint;
    $('voices-editor-hint').hidden = !hint;
    submit.textContent = button;
    report();
    if (mode === 'delete') submit.focus();
    else if (mode) nameInput.focus();
    else (trigger?.isConnected ? trigger : $('voices-manual')).focus();
  }

  async function editVoices(target, edit, preserveSpeech = false) {
    if (target !== rebuild) throw new Error('Cambió la lista de destino. Vuelve a intentarlo.');
    if (target) {
      const result = edit(target.voices);
      renderList();
      return result;
    }
    const result = await changeVoices(edit);
    refresh(preserveSpeech);
    return result;
  }

  function releaseMicrophone(current) {
    current.stream?.getTracks().forEach(track => track.stop());
    if (current.node) {
      current.node.port.onmessage = null;
      current.node.disconnect();
    }
    current.source?.disconnect();
    current.context?.close().catch(() => {});
    current.stream = current.node = current.source = current.context = null;
  }

  function clearJob(current) {
    if (job !== current) return false;
    job = null;
    clearTimeout(current.timeout);
    releaseMicrophone(current);
    current.sample = null;
    resetDetection();
    updateStatus();
    return true;
  }

  function cancelJob(current, message = 'Registro cancelado.', notify = true) {
    if (!current || !clearJob(current)) return;
    if (current.kind === 'manual' && mode === 'record') {
      nameInput.readOnly = Boolean(editedId);
      progress.hidden = true;
      submit.disabled = false;
      submit.textContent = 'Iniciar grabación';
    }
    report(message, true);
    if (current.kind === 'gemini' && !dialog.open) showLiveResult(message);
    if (current.kind === 'gemini' && notify) {
      sendLive(current.session, 'Resultado de gestionar_voces: ' + JSON.stringify({ estado: 'cancelado', mensaje: message }));
    }
  }

  async function finishRecording(current) {
    if (job !== current || current.phase !== 'recording') return;
    const { data, rate } = current.sample;
    current.sample = null;
    current.phase = 'processing';
    clearTimeout(current.timeout);
    releaseMicrophone(current);
    if (current.kind === 'manual') {
      submit.disabled = true;
      submit.textContent = 'Procesando…';
      report('Generando el perfil en este navegador…');
    }
    updateStatus();
    try {
      const midpoint = Math.floor(data.length / 2);
      const first = await embedAudio(data.subarray(0, midpoint), rate);
      if (job !== current) return;
      const second = await embedAudio(data.subarray(midpoint), rate);
      if (voiceSimilarity(first, second) < SAMPLE_AGREEMENT) {
        throw new Error('Las dos partes de la muestra no son lo bastante parecidas. Graba en un lugar tranquilo y habla tú solo.');
      }
      if (job !== current) return;
      const voice = await editVoices(current.target, voices => {
        if (job !== current) throw new Error('El registro se canceló.');
        let name = current.name;
        if (current.kind === 'gemini') {
          const existing = matchVoice(first, voices, 0.45, 0) || matchVoice(second, voices, 0.45, 0);
          if (existing) throw new Error('Esta voz ya está registrada como ' + existing.name + '.');
          let number = 1;
          while (findVoice(voices, 'Voz ' + number)) number++;
          name = 'Voz ' + number;
        }
        const profile = addSample(voices, name, first, { id: current.id });
        return addSample(voices, name, second, { id: profile.id });
      });
      if (!clearJob(current)) return;
      if (current.kind === 'manual') showEditor('');
      const message = 'Muestra guardada para ' + voice.name + (current.target ? ' en la lista nueva.' : '.');
      report(message);
      if (current.kind === 'gemini') {
        pendingVoiceId = voice.id;
        if (!dialog.open) showLiveResult(message);
        sendLive(current.session, 'Resultado de gestionar_voces: ' + JSON.stringify({
          estado: 'guardado', nombre: voice.name, instruccion: 'Comunica que añadiste la voz, pregunta su nombre y llama a asignar_nombre.', muestras: voice.embeddings.length, listaNueva: Boolean(current.target)
        }));
      }
    } catch (error) {
      cancelJob(current, error.message);
    }
  }

  function collect(current, samples, rate) {
    if (job !== current || current.phase !== 'recording' || !hasSignal(samples)) return;
    current.sample ??= createSample(rate, current.kind === 'gemini' ? LIVE_SECONDS : MANUAL_SECONDS);
    const full = current.sample.append(samples);
    if (current.kind === 'manual') {
      progress.value = current.sample.seconds;
      const seconds = Math.min(MIN_SECONDS, Math.floor(current.sample.seconds));
      if (current.progressSeconds !== seconds) {
        current.progressSeconds = seconds;
        report(seconds < MIN_SECONDS ? 'Grabando · ' + seconds + ' de ' + MIN_SECONDS + ' s de voz'
          : 'Muestra suficiente. Puedes guardarla o seguir hablando.');
      }
      submit.disabled = current.sample.seconds < MIN_SECONDS;
    }
    if (full) void finishRecording(current);
  }

  async function startManual() {
    if (job) throw new Error('Termina el registro en curso antes de empezar otro.');
    const current = {
      kind: 'manual', name: voiceName(nameInput.value), id: editedId,
      target: rebuild, session: liveSession, phase: 'preparing', sample: null
    };
    if (!current.id && findVoice(current.target?.voices ?? saved, current.name)) {
      throw new Error('Ya hay una voz con ese nombre. Abre Gestionar para añadirle una muestra.');
    }
    job = current;
    nameInput.readOnly = true;
    submit.disabled = true;
    report('Preparando el micrófono…');
    updateStatus();
    try {
      if (!current.session) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: {
          channelCount: 1, echoCancellation: true, noiseSuppression: true
        } });
        if (job !== current) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        current.stream = stream;
        const context = current.context = new AudioContext();
        await context.resume();
        if (job !== current) return;
        await context.audioWorklet.addModule(new URL('./voces-capture.js', import.meta.url));
        if (job !== current) return;
        current.source = context.createMediaStreamSource(stream);
        current.node = new AudioWorkletNode(context, 'capture-processor', { numberOfOutputs: 0 });
        current.node.port.onmessage = event => collect(current, event.data, context.sampleRate);
        current.source.connect(current.node);
        stream.getAudioTracks()[0].addEventListener('ended', () => cancelJob(current, 'El micrófono se desconectó.'));
      }
      current.phase = 'recording';
      progress.value = 0;
      progress.hidden = false;
      submit.textContent = 'Detener y guardar';
      report('Grabando… Habla con normalidad.');
      current.timeout = setTimeout(() => {
        if (current.sample?.seconds >= MIN_SECONDS) void finishRecording(current);
        else cancelJob(current, 'Habla al menos 8 segundos y vuelve a intentarlo.');
      }, 45_000);
      updateStatus();
    } catch (error) {
      const message = error.name === 'NotAllowedError' ? 'Concede permiso al micrófono y vuelve a intentarlo.'
        : 'No se pudo abrir el micrófono. Comprueba el dispositivo e inténtalo otra vez.';
      cancelJob(current, message);
    }
  }

  function armGemini(current) {
    clearTimeout(current.timeout);
    current.phase = 'guiding';
    current.readyAt = performance.now() + 7000;
    current.timeout = setTimeout(() => cancelJob(current, 'No se captó una muestra suficiente. Vuelve a intentarlo.'), 48_000);
    resetDetection();
    updateStatus();
  }

  function describeSpeakerForTool(segment, now) {
    const name = segment.voice?.name;
    const provisional = segment.voice && (segment.voice.id === pendingVoiceId || /^Voz [1-9]\d*$/i.test(name));
    return {
      tramo: segment.number,
      estado: provisional ? 'sin_nombre' : segment.state,
      ...(provisional ? { etiqueta: name } : name ? { nombre: name } : {}),
      segundosDesde: Math.max(0, Math.round((now - segment.lastAt) / 1000))
    };
  }

  function replySegment(session, now = performance.now()) {
    const latest = speechHistory.at(-1);
    if (session !== liveSession || !detectionEnabled || job || now < retryDetectionAt || !latest) return null;
    // Keep tool lookups tied to the user's turn, even if Gemini takes time to call the tool.
    return latest.revision === detectionRevision && latest.turn === session.turn &&
      latest.lastAt > (session.lastTypedAt ?? -Infinity) && now - latest.lastAt <= SPEAKER_REPLY_LAG_MS ? latest : null;
  }

  function recentReplySegment(session, now) {
    if (session !== liveSession || !detectionEnabled || job) return null;
    const confirmed = speechHistory.findLast(segment => segment.revision === detectionRevision && segment.voice);
    if (!confirmed || now - confirmed.lastAt > RECENT_IDENTITY_MS || confirmed.lastAt <= (session.lastTypedAt ?? -Infinity)) return null;
    const competing = speechHistory.some(segment => segment.revision === detectionRevision && segment.number > confirmed.number &&
      [segment.strongId, segment.candidateId].some(id => id && id !== confirmed.voice.id));
    return competing ? null : confirmed;
  }

  function recentReplySpeaker(session, now) {
    const confirmed = recentReplySegment(session, now);
    if (!confirmed) return null;
    const reply = describeSpeakerForTool(confirmed, now);
    return reply.nombre ? { ...reply, estado: 'identificada_reciente' } : null;
  }

  function recentMemoryScope(session) {
    const now = performance.now();
    const recent = recentReplySegment(session, now);
    return recent && describeSpeakerForTool(recent, now).nombre ? 'voz:' + recent.voice.id : '';
  }

  function replySpeaker(session, segment = replySegment(session)) {
    if (session !== liveSession) return { estado: 'microfono_no_disponible' };
    if (!detectionEnabled) return { estado: 'desactivada' };
    if (job) return { estado: 'registro_en_curso' };
    const now = performance.now();
    if (segment?.voice) return describeSpeakerForTool(segment, now);
    const recent = recentReplySpeaker(session, now);
    if (recent) return recent;
    if (now < retryDetectionAt) return { estado: 'deteccion_no_disponible' };
    return segment ? describeSpeakerForTool(segment, now) : { estado: 'sin_voz' };
  }

  function replyVoice(session) {
    if (session !== liveSession || !detectionEnabled) return { state: 'desactivada' };
    const segment = replySegment(session);
    return segment ? describeSegment(segment) : { state: 'desconocida' };
  }

  function waitForSpeaker(segment) {
    return new Promise(resolve => {
      const waiters = segment.waiters ??= new Set();
      const done = () => {
        clearTimeout(timer);
        waiters.delete(done);
        resolve();
      };
      const timer = setTimeout(done, SPEAKER_REPLY_WAIT_MS);
      waiters.add(done);
    });
  }

  async function consultSpeakers(session) {
    if (session !== liveSession) return { estado: 'microfono_no_disponible' };
    if (!detectionEnabled) return { estado: 'desactivada' };
    const turn = session.turn;
    const history = speechHistory.slice();
    const segment = replySegment(session);
    if (segment?.state === 'analizando' && !recentReplySpeaker(session, performance.now())) await waitForSpeaker(segment);
    if (session !== liveSession) return { estado: 'microfono_no_disponible' };
    if (!detectionEnabled) return { estado: 'desactivada' };
    const now = performance.now();
    const current = segment === replySegment(session, now) ? segment : null;
    const describe = item => describeSpeakerForTool(item, now);
    const latest = history.at(-1);
    const previous = (segment ? history.slice(0, -1) : history).map(describe);
    return {
      estado: 'disponible',
      hablanteActual: turn === session.turn ? replySpeaker(session, current) : { estado: 'turno_cambiado' },
      ultimaIntervencion: latest ? describe(latest) : null,
      intervencionesAnteriores: previous.slice(-6),
      ultimaVozConfirmadaAnterior: previous.findLast(item => item.nombre) ?? null
    };
  }

  function handleTool(session, call) {
    if (session !== liveSession) return { estado: 'microfono_no_disponible' };
    const action = call.args?.accion;
    if (action === 'consultar') {
      if (!detectionEnabled) return { estado: 'desactivada' };
      if (!(rebuild?.voices ?? saved).length) return { estado: 'sin_perfiles' };
      if (job && job.phase !== 'confirm') return { estado: 'registro_en_curso' };
      return consultSpeakers(session).then(result => result.hablanteActual ?? { estado: result.estado });
    }
    if (action === 'cancelar_registro') {
      if (job?.kind !== 'gemini') return { estado: 'sin_registro' };
      cancelJob(job, 'Registro cancelado.', false);
      return { estado: 'cancelado' };
    }
    if (action === 'asignar_nombre') {
      if (!pendingVoiceId) return { estado: 'sin_voz_pendiente' };
      let name;
      try { name = voiceName(call.args?.nombre); }
      catch { return { estado: 'falta_nombre' }; }
      const id = pendingVoiceId;
      return editVoices(rebuild, voices => renameVoice(voices, id, name)).then(() => {
        if (pendingVoiceId === id) pendingVoiceId = null;
        return { estado: 'nombre_guardado', nombre: name };
      }).catch(error => ({ estado: 'error', mensaje: error.message }));
    }
    if (action !== 'preparar_registro') return { estado: 'accion_desconocida' };
    if (job || pendingVoiceId || autoRegistering) return { estado: 'registro_en_curso' };
    showLiveResult('');
    const current = { kind: 'gemini', session, target: rebuild, callId: call.id, phase: 'guiding' };
    job = current;
    armGemini(current);
    return { estado: 'preparado' };
  }

  function hear(session, text) {
    if (session !== liveSession || typeof text !== 'string' || !text.trim()) return;
    lastTranscribedAt = performance.now();
    if (/no registres|no guardes|cancela el registro/i.test(text) && job?.kind === 'gemini') {
      cancelJob(job, 'Registro cancelado.', false);
    }
  }
  function startSpeech(now, rate, transition = null) {
    const previous = speechHistory.at(-1);
    const recent = previous?.voice && previous.revision === detectionRevision &&
      now - previous.verifiedAt <= SHORT_CONTINUITY_MS ? { id: previous.voice.id, at: previous.verifiedAt } : null;
    speechSegment = {
      number: ++speechSequence,
      revision: detectionRevision,
      turn: transition?.turn ?? liveSession.turn,
      state: 'analizando',
      lastAt: now,
      previousId: transition?.previousId,
      recent,
      shortSize: Math.round(rate * (recent ? MIN_CONTINUATION_WINDOW : MIN_SHORT_WINDOW)),
      rate,
      sample: createRollingSample(Math.round(rate * FULL_WINDOW)),
      lastAnalyzed: 0,
      lastFull: 0,
      observedId: transition?.candidate?.id,
      strongId: transition?.candidate?.id,
      misses: 0
    };
    if (transition?.lookback) speechSegment.sample.append(transition.lookback);
    speechHistory.push(speechSegment);
    if (speechHistory.length > SPEAKER_HISTORY_LIMIT) {
      const expired = speechHistory.shift();
      if (expired === pendingFinal) pendingFinal = null;
      releaseSegment(expired);
    }
    publishSpeaker();
  }

  function releaseSegment(segment) {
    resolveSegment(segment);
    segment.sample = null;
  }

  function closeSpeech(finalSample = true) {
    const segment = speechSegment;
    if (!segment) return;
    speechSegment = null;
    if (finalSample && segment.state === 'analizando' &&
        segment.sample.count >= segment.shortSize) {
      if (pendingFinal && pendingFinal !== analysis) releaseSegment(pendingFinal);
      pendingFinal = segment;
    } else if (analysis !== segment) {
      releaseSegment(segment);
    }
  }

  function considerUnknownVoice(session, segment, embedding, voices) {
    const now = performance.now();
    if (pendingVoiceId || now - lastTranscribedAt >= 6500 || matchVoice(embedding, voices, 0.45, 0)) {
      unknownSamples = [];
      return;
    }
    if (now - unknownAt > 14000 ||
        unknownSamples.some(sample => voiceSimilarity(embedding, sample) < SAMPLE_AGREEMENT)) {
      unknownSamples = [];
    }
    unknownSamples.push(embedding);
    unknownAt = now;
    if (unknownSamples.length < 3) return;
    const samples = unknownSamples;
    unknownSamples = [];
    autoRegistering = true;
    const target = rebuild;
    editVoices(target, records => {
      if (session !== liveSession || segment.revision !== detectionRevision || !detectionEnabled || job ||
          pendingVoiceId || samples.some(sample => matchVoice(sample, records, 0.45, 0))) return null;
      let number = 1;
      while (findVoice(records, 'Voz ' + number)) number++;
      const profile = addSample(records, 'Voz ' + number, samples[0]);
      for (const sample of samples.slice(1)) addSample(records, profile.name, sample, { id: profile.id });
      return profile;
    }, true).then(voice => {
      if (!voice || session !== liveSession || segment.revision !== detectionRevision) return;
      pendingVoiceId = voice.id;
      if (speechSegment === segment) resolveSegment(segment, voice);
      sendLive(session, 'La aplicación ha añadido una voz nueva con el nombre provisional ' + JSON.stringify(voice.name) + '. Comunica que la has añadido y pregunta cómo se llama. Después llama a gestionar_voces con asignar_nombre.');
    }).catch(error => report(error.message, true)).finally(() => {
      autoRegistering = false;
      scheduleAnalysis();
    });
  }

  function scheduleAnalysis() {
    const now = performance.now();
    if (!liveSession || !detectionEnabled || job || analysis || autoRegistering || now < retryDetectionAt) return;
    if (now < nextAnalysisAt) {
      if (pendingFinal && analysisTimer === null) {
        analysisTimer = setTimeout(() => {
          analysisTimer = null;
          scheduleAnalysis();
        }, Math.ceil(nextAnalysisAt - now));
      }
      return;
    }

    // Let a new speaker get a first result before revisiting a closed segment.
    if (speechSegment?.lastAnalyzed === 0 && analyzeSpeech(liveSession, speechSegment)) return;
    if (pendingFinal) {
      const segment = pendingFinal;
      pendingFinal = null;
      if (analyzeSpeech(liveSession, segment, true)) return;
      releaseSegment(segment);
    }
    if (speechSegment?.lastAnalyzed > 0) analyzeSpeech(liveSession, speechSegment);
  }

  function analyzeSpeech(session, segment, finalSample = false) {
    const { sample, rate } = segment;
    const count = sample.count;
    const quickSize = Math.round(rate * QUICK_WINDOW);
    const fullSize = Math.round(rate * FULL_WINDOW);
    const firstWindow = !segment.previousId && segment.lastAnalyzed < rate * MIN_WINDOW;
    const minimum = finalSample || firstWindow ? Math.round(rate * MIN_WINDOW) : quickSize;
    if (count === segment.lastAnalyzed) return false;
    const short = count < minimum;
    if (short && (segment.voice || segment.previousId || count < segment.shortSize ||
        !finalSample && performance.now() - segment.lastAt < SHORT_SILENCE_MS)) return false;
    const full = finalSample ? !segment.voice && count >= fullSize
      : !segment.voice && count - segment.lastFull >= fullSize;
    const step = segment.voice && segment.misses === 0 ? TRACK_STEP : SEARCH_STEP;
    if (!full && !(rebuild?.voices ?? saved).length) return false;
    if (!full && !short && !finalSample && count - segment.lastAnalyzed < rate * step) return false;
    if (short && segment.lastAnalyzed && !finalSample && count - segment.lastAnalyzed < rate * 0.10) return false;

    analysis = segment;
    let startedAt;
    let evidenceAt;
    let length;
    let shortAnalysis = short;
    warmVoiceModel().then(() => {
      if (segment.revision !== detectionRevision || session !== liveSession || !segment.sample) return null;
      const latestCount = sample.count;
      length = full ? fullSize : Math.min(latestCount, quickSize);
      shortAnalysis = length < Math.round(rate * MIN_WINDOW);
      segment.lastAnalyzed = latestCount;
      if (full) segment.lastFull = latestCount;
      evidenceAt = segment.lastAt;
      startedAt = performance.now();
      return embedAudio(sample.latest(length), rate);
    }).then(embedding => {
      if (!embedding || segment.revision !== detectionRevision || session !== liveSession) return;
      const voices = rebuild?.voices ?? saved;
      const match = matchVoice(embedding, voices);
      const strong = match && match.score >= 0.65 && match.margin >= 0.10 ? match : null;
      if (match && match.score >= 0.56 && match.margin >= 0.12) segment.candidateId = match.id;
      if (segment.voice) {
        if (segment !== speechSegment) return;
        if (match?.id === segment.voice.id) {
          segment.misses = 0;
          if (strong) segment.verifiedAt = evidenceAt;
        } else if (strong || ++segment.misses >= 2) {
          const previousId = segment.voice.id;
          // A strong change can retain the tail and confirm it with fresh audio.
          const lookback = strong ? sample.latest(Math.round(rate * SWITCH_LOOKBACK)) : null;
          closeSpeech(false);
          startSpeech(segment.lastAt, rate, { previousId, candidate: strong, lookback, turn: segment.turn });
        }
        return;
      }

      if (shortAnalysis) {
        const tiny = length < Math.round(rate * MIN_SHORT_WINDOW);
        const clear = !tiny && match && match.score >= 0.74 && match.margin >= 0.14;
        const continuous = match && match.id === segment.recent?.id && evidenceAt - segment.recent.at <= SHORT_CONTINUITY_MS &&
          match.score >= (tiny ? 0.64 : 0.59) && match.margin >= (tiny ? 0.14 : 0.12);
        if (clear || continuous) {
          // A supported short reply does not extend the lifetime of the earlier evidence.
          segment.verifiedAt = clear ? evidenceAt : segment.recent.at;
          unknownSamples = [];
          resolveSegment(segment, match);
        }
        return;
      }

      const repeated = match && match.id === segment.observedId;
      const reliableQuick = strong && (!segment.previousId || strong.id === segment.previousId ||
        strong.id === segment.strongId);
      const identified = reliableQuick || (full && strong) ? strong : (full && repeated ? match : null);
      segment.observedId = match?.id ?? null;
      segment.strongId = strong?.id ?? null;
      if (identified) {
        segment.verifiedAt = evidenceAt;
        unknownSamples = [];
        resolveSegment(segment, identified);
      } else if (full && segment === speechSegment) considerUnknownVoice(session, segment, embedding, voices);
    }).catch(() => {
      if (segment.revision !== detectionRevision || session !== liveSession) return;
      if (shortAnalysis && startedAt !== undefined) return;
      retryDetectionAt = performance.now() + 15_000;
      closeSpeech(false);
      if (pendingFinal) {
        releaseSegment(pendingFinal);
        pendingFinal = null;
      }
      publishSpeaker();
    }).finally(() => {
      analysis = null;
      if (startedAt !== undefined) {
        const finishedAt = performance.now();
        // Account for actual inference time, excluding the initial model load.
        nextAnalysisAt = finishedAt + (finishedAt - startedAt) * (1 / ANALYSIS_DUTY - 1);
      }
      if (segment !== speechSegment) {
        if (segment === pendingFinal && segment.state !== 'analizando') pendingFinal = null;
        if (segment !== pendingFinal) releaseSegment(segment);
      }
      scheduleAnalysis();
    });
    return true;
  }

  function ingest(session, samples, rate) {
    if (session !== liveSession) return false;
    const now = performance.now();
    const playing = session.playing.size > 0;
    if (playing) lastPlayback = now;
    const playbackClear = !playing && now - lastPlayback >= 280;
    const current = job?.session === session ? job : null;
    if (current?.phase === 'guiding' && playbackClear && now >= current.readyAt) {
      current.phase = 'recording';
      updateStatus();
    }
    if (current?.phase === 'recording') {
      if (playbackClear) {
        if (!current.pausedInput) {
          current.pausedInput = true;
          endAudioInput(session);
        }
        collect(current, samples, rate);
        return true;
      }
      return current.pausedInput ?? false;
    }
    if (!detectionEnabled || job || now < retryDetectionAt) return false;
    if (speechSegment && (playing || speechSegment.turn !== session.turn)) {
      closeSpeech();
      publishSpeaker();
    }
    if (!playing) {
      const sliceSize = Math.round(rate * SIGNAL_SLICE);
      // The WebSocket still receives the original packet. Analyze its quieter and louder parts separately.
      for (let offset = 0; offset < samples.length; offset += sliceSize) {
        const end = Math.min(offset + sliceSize, samples.length);
        const at = now - (samples.length - end) / rate * 1000;
        if (at - lastPlayback < DETECTION_PLAYBACK_TAIL_MS) continue;
        if (speechSegment && at - speechSegment.lastAt >= SPEECH_GAP_MS) {
          closeSpeech();
          publishSpeaker();
        }
        const slice = samples.subarray(offset, end);
        if (!hasSignal(slice)) continue;
        if (!speechSegment) startSpeech(at, rate);
        speechSegment.lastAt = at;
        speechSegment.sample.append(slice);
      }
    }
    if (speechSegment || pendingFinal) scheduleAnalysis();
    return false;
  }

  function targetVoice() {
    return (rebuild?.voices ?? saved).find(voice => voice.id === editedId);
  }

  launch.onclick = () => {
    if (dialog.open) return;
    showLiveResult('');
    renderList();
    noticeInDialog.append(liveNotice);
    dialog.showModal();
    launch.setAttribute('aria-expanded', 'true');
  };
  $('voices-close').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    if (job?.kind === 'manual') cancelJob(job, '', false);
    showEditor('');
    noticeAtHome.append(liveNotice);
    launch.setAttribute('aria-expanded', 'false');
    launch.focus();
  });
  detect.onchange = () => {
    detectionEnabled = detect.checked;
    if (detectionEnabled) void warmVoiceModel().catch(() => {});
    try {
      localStorage.setItem(DETECTION_KEY, detectionEnabled ? '1' : '0');
    } catch {
      report('El ajuste se aplicó a esta sesión. El navegador no pudo guardarlo.', true);
    }
    resetDetection();
  };
  $('voices-manual').onclick = event => showEditor('record', null, event.currentTarget);
  $('voices-gemini').onclick = () => {
    if (!liveSession) {
      report('Inicia una llamada y di «Registra mi voz».');
      return;
    }
    if (sendLive(liveSession, 'La persona quiere registrar su voz. Llama a gestionar_voces con preparar_registro y guíala.')) {
      report('Gemini preparará el registro de voz.');
    } else {
      report('La llamada se ha desconectado.', true);
    }
  };
  $('voices-add-sample').onclick = () => {
    const voice = targetVoice();
    if (voice) showEditor('record', voice);
  };
  $('voices-remove').onclick = () => {
    const voice = targetVoice();
    if (voice) showEditor('delete', voice);
  };
  $('voices-back').onclick = () => {
    if (job?.kind === 'manual') cancelJob(job, '', false);
    showEditor('');
  };
  editor.onsubmit = async event => {
    event.preventDefault();
    try {
      if (mode === 'record') {
        if (job?.kind === 'manual' && job.sample?.seconds >= MIN_SECONDS) await finishRecording(job);
        else await startManual();
        return;
      }
      const id = editedId;
      const previousMode = mode;
      const name = nameInput.value;
      submit.disabled = true;
      await editVoices(rebuild, voices => {
        if (previousMode === 'manage') renameVoice(voices, id, name);
        else {
          const index = voices.findIndex(voice => voice.id === id);
          if (index < 0) throw new Error('Esta voz ya no está en la lista.');
          voices.splice(index, 1);
        }
      });
      showEditor('');
      report(previousMode === 'manage' ? 'Nombre actualizado.' : 'Voz eliminada.');
    } catch (error) {
      submit.disabled = false;
      report(error.message, true);
    }
  };
  $('voices-rebuild').onclick = () => {
    if (job) {
      report('Termina el registro en curso antes de reconstruir.', true);
      return;
    }
    rebuild = { original: saved, voices: [] };
    renderList();
    report();
    $('voices-manual').focus();
  };
  $('voices-discard').onclick = () => {
    if (job?.target === rebuild) cancelJob(job, 'Reconstrucción cancelada.');
    rebuild = null;
    renderList();
    report('Has conservado la lista anterior.');
    $('voices-rebuild').focus();
  };
  $('voices-apply').onclick = async () => {
    const draft = rebuild;
    if (!draft?.voices.length || job) return;
    try {
      await changeVoices(voices => {
        if (draft !== rebuild || job) throw new Error('Termina el registro en curso antes de aplicar la lista.');
        if (JSON.stringify(voices) !== JSON.stringify(draft.original)) {
          throw new Error('La lista anterior cambió en otra pestaña. Cancela y vuelve a empezar.');
        }
        voices.splice(0, voices.length, ...draft.voices);
      });
      rebuild = null;
      refresh();
      report('Lista nueva aplicada.');
      $('voices-manual').focus();
    } catch (error) {
      report(error.message, true);
    }
  };
  $('voices-export').onclick = () => {
    const file = new Blob([JSON.stringify({ format: BACKUP_FORMAT, voices: saved })], { type: 'application/json' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'voces-silenos.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const fileInput = $('voices-file');
  $('voices-import').onclick = () => fileInput.click();
  fileInput.onchange = async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    try {
      if (file.size > 4_000_000) throw new Error('El archivo de voces es demasiado grande.');
      const incoming = importVoices(await file.text());
      await changeVoices(voices => {
        if (rebuild) throw new Error('Termina la reconstrucción antes de importar voces.');
        mergeVoices(voices, incoming);
      });
      refresh();
      report('Voces importadas.');
    } catch (error) {
      report('No se pudo importar. ' + error.message, true);
    }
  };
  window.addEventListener('storage', event => {
    if (event.key === VOICES_KEY || event.key === null) refresh();
    if (event.key === DETECTION_KEY || event.key === null) {
      detectionEnabled = event.newValue === '1';
      resetDetection();
    }
  });
  window.addEventListener('pagehide', () => {
    if (job) clearJob(job);
  });

  try { detectionEnabled = localStorage.getItem(DETECTION_KEY) === '1'; } catch { /* Session-only setting. */ }
  refresh();
  if (detectionEnabled) void warmVoiceModel().catch(() => {});

  return {
    handleTool, consultSpeakers, replySpeaker, replyVoice, recentMemoryScope, hear, ingest, speaker,
    microphoneReady(session) {
      liveSession = session;
      speechHistory = [];
      lastPlayback = -Infinity;
      lastTranscribedAt = -Infinity;
      showLiveResult('');
      resetDetection();
    },
    turnComplete(session) {
      if (job?.session === session && job.phase === 'guiding') job.readyAt = performance.now() + 350;
    },
    playbackEnded(session) {
      if (session === liveSession) lastPlayback = performance.now();
    },
    cancelCalls(session, ids) {
      if (job?.session === session && ['confirm', 'guiding'].includes(job.phase) && ids.includes(job.callId)) {
        cancelJob(job, 'Gemini interrumpió el registro. Puedes volver a solicitarlo.', false);
      }
    },
    end(session) {
      if (session !== liveSession) return;
      pendingVoiceId = null;
      if (job?.session === session) cancelJob(job, 'La llamada terminó durante el registro.', false);
      resetDetection();
      speechHistory = [];
      liveSession = null;
      showLiveResult('');
    }
  };
}

