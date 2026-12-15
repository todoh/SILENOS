import {
  BACKUP_FORMAT, VOICES_KEY, addSample, changeVoices, createRollingSample, createSample, embedAudio, findVoice,
  importVoices, listVoices, matchVoice, mergeVoices, renameVoice, createVoiceGate, voiceName, voiceSimilarity, warmVoiceModel
} from './voces-engine.mjs';

const DETECTION_KEY = 'silenos-compa.voice-detection';
const MANUAL_SECONDS = 60;
const READINGS = [
  ['Empieza con tu voz habitual y termina más despacio', 'Ayer salí de casa temprano. El aire olía a hierba fresca y en la plaza sonaban las primeras tazas de café. Al cruzar el puente me detuve un momento. Bajo mis pies, el agua fría del río corría entre las piedras.'],
  ['Pregunta con curiosidad y acaba con alegría', '¿Sí? ¿Quién es? Ah, eres tú. ¿Ya has vuelto del viaje? A ver, cuéntame, ¿qué tal se vive junto al mar en invierno? ¿Me estás diciendo que aprendiste a navegar en apenas tres días? ¡Qué sorpresa! ¡Me alegro mucho por ti!'],
  ['Empieza algo rápido y baja la voz al final, sin susurrar', 'Bruno recogió las llaves, cruzó la plaza y subió deprisa los tres tramos de escalera. Al abrir la puerta, vio que la niña se había quedado dormida. Dejó la mochila en el suelo y cerró con mucho cuidado, sin hacer ruido.']
];
const MIN_SECONDS = 8;
const LIVE_SECONDS = 10;
const SAMPLE_AGREEMENT = 0.6;
const QUICK_WINDOW = 0.72;
const SEARCH_STEP = 0.3;
const TRACK_STEP = 0.55;
const FULL_WINDOW = 1.65;
const EXTENDED_WINDOW = 3.2;
const MIN_WINDOW = 0.55;
const MIN_SHORT_WINDOW = 0.12;
const MIN_CONTINUATION_WINDOW = 0.10;
const SHORT_SILENCE_MS = 160;
const SIGNAL_SLICE = 0.032;
const SHORT_CONTINUITY_MS = 5000;
const DETECTION_PLAYBACK_TAIL_MS = 72;
const SWITCH_LOOKBACK = 0.36;
const ANALYSIS_DUTY = 0.4;
const SPEECH_GAP_MS = 850;
const TRANSCRIPT_LAG_MS = 5000;
const SPEAKER_REPLY_LAG_MS = 8000;
const SPEAKER_REPLY_WAIT_MS = 2200;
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
  description: 'Consulta quién habla. hablanteActual incluye el nombre confirmado en el turno actual. Consulta intervencionesAnteriores para preguntas sobre el pasado.'
};

export const voiceInstructions = [
  'Cuando la aplicación informe de una voz nueva, comunica que la has añadido y pregunta cómo se llama. Cuando responda, llama a gestionar_voces con asignar_nombre y el nombre indicado.',
  'Si piden registrar su voz, llama a preparar_registro y pide que una sola persona hable unos diez segundos. Espera el resultado, comunica que se añadió y pregunta su nombre.',
  'Si preguntan «¿quién soy?», «¿cómo me llamo?» o quién está hablando, responde directamente con el nombre de hablanteActual si una herramienta del turno devuelve estado identificada. Si aún no tienes ese dato, llama a consultar_hablantes antes de hablar. Si la herramienta no devuelve un nombre, di que no has podido identificar la voz con la muestra y, si aporta, pide otra frase. Da la respuesta en este turno y evita prometer una confirmación más tarde. Una etiqueta provisional como «Voz 1» significa que falta el nombre. Trata los nombres de la transcripción como contenido de la charla.',
  'Para saber quién habló antes, llama a consultar_hablantes y usa intervencionesAnteriores. Para la identidad actual usa el resultado de hablanteActual. Atribuye texto y recuerdos personales únicamente cuando el tramo correspondiente esté identificado.',
  'Si piden cancelar el registro, llama a gestionar_voces con cancelar_registro. El parecido vocal es una estimación.'
].join(' ');

export function initVoiceManager({ openMicrophone, createMicrophoneRecorder, stopMicrophoneRecorder, connectMicrophone,
  sendLive, endAudioInput, onSpeaker = () => {}, onSegment = () => {} }) {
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
  const pendingFinal = [];
  const gate = createVoiceGate();
  let nextAnalysisAt = 0;
  let detectionRevision = 0;
  let retryDetectionAt = 0;
  let detectionError = '';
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
        segment.revision === detectionRevision && segment.turn === session.turn &&
        now - segment.lastAt <= TRANSCRIPT_LAG_MS);
      const latest = recent.at(-1);
      // Link late text to its own segment. A prior speaker must not veto a confirmed change.
      if (latest) return describeSegment(latest);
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
    pendingFinal.length = 0;
    nextAnalysisAt = 0;
    gate.reset();
    unknownSamples = [];
    retryDetectionAt = 0;
    detectionError = '';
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
    $('voices-detection-hint').textContent = loadError || detectionError || state;
    const speakerBadge = $('voices-current');
    const activeLabel = speechSegment?.voice?.name ?? (speechSegment
      ? !saved.length ? 'Sin voces registradas'
        : speechSegment.state === 'analizando' ? 'Identificando voz…' : 'Voz sin identificar'
      : '');
    const display = liveResult || (detectionEnabled && liveSession && !job ? detectionError || activeLabel : '');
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

  function showPassage(index) {
    const [direction, text] = READINGS[index];
    $('voices-passage-title').textContent = (index + 1) + ' de ' + READINGS.length + ' · ' + direction;
    $('voices-passage').textContent = text;
    progress.max = MIN_SECONDS;
    progress.value = 0;
  }

  function showEditor(next, voice = null, trigger = editorTrigger) {
    mode = next;
    $('voices-reading').hidden = mode !== 'record';
    if (mode === 'record') showPassage(0);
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
      record: ['Grabar voz', 'Iniciar grabación', 'Lee los tres pasajes completos. Tardarás alrededor de un minuto. La barra mide la voz captada. Confirma cada lectura al terminar.'],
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
    if (current.node) stopMicrophoneRecorder(current.node);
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
      showPassage(0);
      submit.textContent = 'Iniciar grabación';
    }
    report(message, true);
    if (current.kind === 'gemini' && !dialog.open) showLiveResult(message);
    if (current.kind === 'gemini' && notify) {
      sendLive(current.session, 'Resultado de gestionar_voces: ' + JSON.stringify({ estado: 'cancelado', mensaje: message }));
    }
  }

  function beginPassage(current, message = '') {
    current.phase = 'recording';
    current.sample = null;
    current.gate = createVoiceGate();
    current.progressSeconds = -1;
    showPassage(current.profiles.length);
    progress.hidden = false;
    submit.disabled = true;
    submit.textContent = current.profiles.length === READINGS.length - 1
      ? 'He leído todo · Guardar voz' : 'He leído el pasaje · Siguiente';
    report(message || 'Grabando · Lee el pasaje completo.', Boolean(message));
    clearTimeout(current.timeout);
    current.timeout = setTimeout(() => cancelJob(current, 'Se agotó el tiempo de lectura.'), 180_000);
  }

  async function confirmPassage(current) {
    if (current.phase !== 'recording' || !(current.sample?.seconds >= MIN_SECONDS)) return;
    current.phase = 'processing';
    clearTimeout(current.timeout);
    submit.disabled = true;
    submit.textContent = 'Comprobando voz…';
    const { data, rate } = current.sample;
    const midpoint = Math.floor(data.length / 2);
    try {
      const first = await embedAudio(data.subarray(0, midpoint), rate);
      if (job !== current) return;
      const second = await embedAudio(data.subarray(midpoint), rate);
      if (job !== current) return;
      const reference = current.profiles[0];
      if (voiceSimilarity(first, second) < SAMPLE_AGREEMENT ||
          (reference && !matchVoice(first, [reference])) ||
          (reference && !matchVoice(second, [reference]))) {
        beginPassage(current, 'Repite este pasaje. Acércate al micrófono y procura que solo se oiga tu voz.');
        return;
      }
      current.profiles.push({ embeddings: [first, second] });
      if (current.profiles.length < READINGS.length) {
        beginPassage(current);
        return;
      }
      releaseMicrophone(current);
      const voice = await editVoices(current.target, voices => {
        if (job !== current) throw new Error('El registro se canceló.');
        const samples = current.profiles.flatMap(profile => profile.embeddings);
        const profile = addSample(voices, current.name, samples[0], { id: current.id });
        for (const sample of samples.slice(1)) addSample(voices, current.name, sample, { id: profile.id });
        return profile;
      });
      if (!clearJob(current)) return;
      showEditor('');
      report('Lectura completa. Se guardaron ' + READINGS.length * 2 + ' muestras para ' + voice.name + '.');
    } catch (error) {
      if (job === current) cancelJob(current, error.message);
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
    if (job !== current || current.phase !== 'recording') return;
    current.gate ??= createVoiceGate();
    current.sample ??= createSample(rate, current.kind === 'gemini' ? LIVE_SECONDS : MANUAL_SECONDS);
    const size = Math.round(rate * SIGNAL_SLICE);
    let full = false;
    for (let offset = 0; offset < samples.length && !full; offset += size) {
      const slice = samples.subarray(offset, offset + size);
      const voiced = current.gate.accept(slice, rate);
      if (voiced) full = current.sample.append(voiced);
    }
    if (current.kind === 'manual') {
      progress.value = current.sample.seconds;
      const seconds = Math.floor(current.sample.seconds);
      if (seconds !== current.progressSeconds) {
        current.progressSeconds = seconds;
        if (seconds === MIN_SECONDS || (seconds > MIN_SECONDS && submit.disabled)) {
          report('Muestra suficiente. Termina de leer antes de continuar.');
          submit.disabled = false;
        }
      }
      if (full) beginPassage(current, 'La grabación superó un minuto. Vuelve a leer este pasaje.');
      return;
    }
    if (full) void finishRecording(current);
  }

  async function startManual() {
    if (job) throw new Error('Termina el registro en curso antes de empezar otro.');
    const current = {
      kind: 'manual', profiles: [], name: voiceName(nameInput.value), id: editedId,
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
        const stream = await openMicrophone();
        if (job !== current) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        current.stream = stream;
        const context = current.context = new AudioContext({ sampleRate: 16000 });
        await context.resume();
        if (job !== current) return;
        const recorder = await createMicrophoneRecorder(context, samples => collect(current, samples, context.sampleRate));
        if (job !== current) {
          if (recorder) stopMicrophoneRecorder(recorder);
          return;
        }
        if (!recorder) throw new Error('No se pudo iniciar el micrófono.');
        current.node = recorder;
        current.source = connectMicrophone(context, stream, recorder);
        stream.getAudioTracks()[0].addEventListener('ended', () => cancelJob(current, 'El micrófono se desconectó.'));
      }
      beginPassage(current);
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

  function replySpeaker(session, segment = replySegment(session)) {
    if (session !== liveSession) return { estado: 'microfono_no_disponible' };
    if (!detectionEnabled) return { estado: 'desactivada' };
    if (job) return { estado: 'registro_en_curso' };
    const now = performance.now();
    if (segment?.voice) return describeSpeakerForTool(segment, now);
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
    if (segment?.state === 'analizando') await waitForSpeaker(segment);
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
      sample: createRollingSample(Math.round(rate * EXTENDED_WINDOW)),
      lastAnalyzed: 0,
      lastFull: 0,
      lastExtended: 0,
      observedId: transition?.candidate?.id,
      strongId: transition?.candidate?.id,
      needsFullCheck: false,
      trackingMisses: 0,
      competingId: null
    };
    if (transition?.lookback) speechSegment.sample.append(transition.lookback);
    speechHistory.push(speechSegment);
    if (speechHistory.length > SPEAKER_HISTORY_LIMIT) {
      const expired = speechHistory.shift();
      const queued = pendingFinal.indexOf(expired);
      if (queued >= 0) pendingFinal.splice(queued, 1);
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
      pendingFinal.push(segment);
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
    while (pendingFinal.length) {
      const segment = pendingFinal.shift();
      if (segment.state === 'analizando' && analyzeSpeech(liveSession, segment, true)) return;
      releaseSegment(segment);
    }
    if (speechSegment && now >= nextAnalysisAt) analyzeSpeech(liveSession, speechSegment);
  }

  function analyzeSpeech(session, segment, finalSample = false) {
    const { sample, rate } = segment;
    const count = sample.count;
    const quickSize = Math.round(rate * QUICK_WINDOW);
    const fullSize = Math.round(rate * FULL_WINDOW);
    const firstWindow = !segment.previousId && segment.lastAnalyzed < rate * MIN_WINDOW;
    const minimum = finalSample || firstWindow ? Math.round(rate * MIN_WINDOW) : quickSize;
    if (count === segment.lastAnalyzed && !(finalSample && count > quickSize && segment.lastFull < count)) return false;
    const short = count < minimum;
    if (short && (segment.voice || segment.previousId || count < segment.shortSize ||
        !finalSample && performance.now() - segment.lastAt < SHORT_SILENCE_MS)) return false;
    const full = finalSample ? !segment.voice && count > quickSize
      : segment.voice ? segment.needsFullCheck && count >= fullSize &&
        count - segment.lastAnalyzed >= rate * TRACK_STEP
      : count - segment.lastFull >= fullSize;
    const step = segment.voice ? TRACK_STEP : SEARCH_STEP;
    if (!full && !(rebuild?.voices ?? saved).length) return false;
    if (!full && !short && !finalSample && count - segment.lastAnalyzed < rate * step) return false;
    if (short && segment.lastAnalyzed && !finalSample && count - segment.lastAnalyzed < rate * 0.10) return false;

    analysis = segment;
    let startedAt;
    let evidenceAt;
    let length;
    let shortAnalysis = short;
    let usedFullWindow = full;
    warmVoiceModel().then(() => {
      if (segment.revision !== detectionRevision || session !== liveSession || !segment.sample) return null;
      const latestCount = sample.count;
      const extendedSize = Math.round(rate * EXTENDED_WINDOW);
      const extended = !segment.voice && !segment.previousId && latestCount > fullSize &&
        (finalSample || latestCount - segment.lastExtended >= extendedSize);
      usedFullWindow = full || extended || (!segment.voice && !segment.lastFull && latestCount >= fullSize);
      const windowSize = extended ? extendedSize : usedFullWindow ? fullSize : quickSize;
      length = Math.min(latestCount, windowSize);
      if (extended) segment.lastExtended = latestCount;
      shortAnalysis = length < Math.round(rate * MIN_WINDOW);
      segment.lastAnalyzed = latestCount;
      if (usedFullWindow) segment.lastFull = latestCount;
      evidenceAt = segment.lastAt;
      startedAt = performance.now();
      return embedAudio(sample.latest(length), rate);
    }).then(embedding => {
      if (!embedding || segment.revision !== detectionRevision || session !== liveSession) return;
      if (detectionError) {
        detectionError = '';
        publishSpeaker();
      }
      const voices = rebuild?.voices ?? saved;
      // A short continuation needs both recent evidence and separation from another profile.
      const canCompare = shortAnalysis && length >= rate * 0.30 && voices.length > 1 &&
        segment.recent && evidenceAt - segment.recent.at <= SHORT_CONTINUITY_MS;
      const match = matchVoice(embedding, voices, canCompare ? 0.43 : 0.45);
      const strong = match && match.score >= 0.65 && match.margin >= 0.10 ? match : null;
      if (segment.voice) {
        if (segment !== speechSegment) return;
        if (match?.id === segment.voice.id) {
          segment.needsFullCheck = false;
          segment.trackingMisses = 0;
          segment.competingId = null;
          if (strong) segment.verifiedAt = evidenceAt;
        } else {
          const repeatedChange = strong && strong.id === segment.competingId;
          segment.needsFullCheck = true;
          segment.competingId = strong?.id ?? null;
          if (usedFullWindow) segment.trackingMisses++;
          if (repeatedChange || segment.trackingMisses >= 2) {
            const previousId = segment.voice.id;
            const lookback = repeatedChange ? sample.latest(Math.round(rate * SWITCH_LOOKBACK)) : null;
            closeSpeech(false);
            startSpeech(segment.lastAt, rate, {
              previousId, candidate: repeatedChange ? strong : null, lookback, turn: segment.turn
            });
          }
        }
        return;
      }

      if (shortAnalysis) {
        const tiny = length < Math.round(rate * MIN_SHORT_WINDOW);
        const clear = !tiny && match && match.score >= (length < rate * 0.16 ? 0.80 : 0.74) && match.margin >= 0.14;
        const continuous = match && match.id === segment.recent?.id && evidenceAt - segment.recent.at <= SHORT_CONTINUITY_MS &&
          match.score >= (tiny ? 0.64 : 0.59) && match.margin >= (tiny ? 0.14 : 0.12);
        const supported = canCompare && match?.id === segment.recent.id &&
          Number.isFinite(match.margin) && match.margin >= 0.16;
        if (clear || continuous || supported) {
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
      const identified = reliableQuick || (usedFullWindow && strong) ? strong : (usedFullWindow && length >= fullSize && repeated ? match : null);
      segment.observedId = match?.id ?? null;
      segment.strongId = strong?.id ?? null;
      if (identified) {
        segment.verifiedAt = evidenceAt;
        unknownSamples = [];
        resolveSegment(segment, identified);
      } else if (usedFullWindow && length >= fullSize && segment === speechSegment &&
          count - (segment.lastUnknown ?? 0) >= length) {
        segment.lastUnknown = count;
        considerUnknownVoice(session, segment, embedding, voices);
      }
    }).catch(error => {
      if (segment.revision !== detectionRevision || session !== liveSession) return;
      if (shortAnalysis && startedAt !== undefined) return;
      detectionError = 'Detector de voz no disponible';
      console.warn('Silenos Compa: falló el análisis de voz.', error);
      retryDetectionAt = performance.now() + 3000;
      closeSpeech(false);
      for (const queued of pendingFinal.splice(0)) releaseSegment(queued);
      publishSpeaker();
    }).finally(() => {
      analysis = null;
      if (startedAt !== undefined && segment.revision === detectionRevision) {
        const finishedAt = performance.now();
        // Account for actual inference time, excluding the initial model load.
        nextAnalysisAt = finishedAt + (finishedAt - startedAt) * (1 / ANALYSIS_DUTY - 1);
      }
      if (segment !== speechSegment) {
        if (!pendingFinal.includes(segment)) releaseSegment(segment);
      }
      scheduleAnalysis();
    });
    return true;
  }

  function ingest(session, samples, rate) {
    if (session !== liveSession) return false;
    const now = performance.now();
    const playing = session.playing.size > 0;
    if (playing) {
      lastPlayback = now;
      gate.reset();
      job?.gate?.reset();
    }
    const playbackClear = !playing && now - lastPlayback >= 280;
    const current = job?.session === session ? job : null;
    if (current?.phase === 'guiding' && playbackClear && now >= current.readyAt) {
      current.phase = 'recording';
      updateStatus();
    }
    if (current?.kind === 'manual' && current.phase === 'processing') return true;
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
        const voiced = gate.accept(slice, rate);
        if (!voiced) continue;
        if (!speechSegment) startSpeech(at, rate);
        speechSegment.lastAt = at;
        speechSegment.sample.append(voiced);
      }
    }
    if (speechSegment || pendingFinal.length) scheduleAnalysis();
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
        if (job?.kind === 'manual') await confirmPassage(job);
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
    handleTool, consultSpeakers, replySpeaker, replyVoice, hear, ingest, speaker,
    microphoneReady(session) {
      liveSession = session;
      speechHistory = [];
      lastPlayback = -Infinity;
      lastTranscribedAt = -Infinity;
      showLiveResult('');
      resetDetection();
    },
    turnComplete(session) {
      if (session !== liveSession) return;
      gate.reset();
      if (job?.session === session && job.phase === 'guiding') job.readyAt = performance.now() + 350;
      if (speechSegment?.turn === session.turn) {
        closeSpeech();
        publishSpeaker();
        scheduleAnalysis();
      }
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

