import { fbank } from './voces-fbank.mjs';

const MODEL = 'https://huggingface.co/mrfakename/AntSpeaker-ONNX/resolve/4d7e9c2/onnx/model.onnx';
const MODEL_FALLBACK = 'https://huggingface.co/mrfakename/AntSpeaker-ONNX/resolve/main/onnx/model.onnx';
const RUNTIME = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
export const VOICES_KEY = 'voces-locales-antspeaker-v1';
export const BACKUP_FORMAT = 'silenos-voces-antspeaker-v1';
const DIMENSIONS = 192;
let sessionPromise;
let worker;
let warmRequest;
let nextRequest = 0;
const pending = new Map();

export function voiceName(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || name.length > 80) throw new Error('Introduce un nombre de 1 a 80 caracteres.');
  return name;
}

function nameKey(name) {
  return name.normalize('NFC').toLocaleLowerCase('es');
}

export function findVoice(voices, name) {
  return voices.find(voice => nameKey(voice.name) === nameKey(name));
}

function normalize(vector) {
  if ((!Array.isArray(vector) && !ArrayBuffer.isView(vector)) ||
      vector.length !== DIMENSIONS || !Array.from(vector).every(Number.isFinite)) {
    throw new Error('El perfil contiene una muestra incompatible.');
  }
  const norm = Math.hypot(...vector);
  if (!Number.isFinite(norm) || norm < 1e-12) throw new Error('El perfil contiene una muestra vacía.');
  return Array.from(vector, value => value / norm);
}

export function listVoices() {
  const voices = JSON.parse(localStorage.getItem(VOICES_KEY) ?? '[]');
  if (!Array.isArray(voices)) throw new Error('La lista local de voces está dañada.');
  return voices;
}

export function changeVoices(edit) {
  const commit = async () => {
    const voices = listVoices();
    const result = edit(voices);
    localStorage.setItem(VOICES_KEY, JSON.stringify(voices));
    return result;
  };
  return navigator.locks ? navigator.locks.request(VOICES_KEY, commit) : commit();
}

export function addSample(voices, name, embedding, { id, verifyExisting = false } = {}) {
  name = voiceName(name);
  const sample = normalize(embedding);
  const existing = findVoice(voices, name);
  if (id) {
    const target = voices.find(voice => voice.id === id);
    if (!target) throw new Error('Esta voz ya no está en la lista.');
    target.embeddings.push(sample);
    return target;
  }
  if (existing) {
    if (!verifyExisting) throw new Error('Ya hay una voz con ese nombre. Abre Gestionar para añadirle una muestra.');
    if (matchVoice(sample, voices)?.id !== existing.id) {
      throw new Error('La muestra no coincide con ese perfil. Elige otro nombre o vuelve a grabar.');
    }
    existing.embeddings.push(sample);
    return existing;
  }
  const voice = { id: crypto.randomUUID(), name, embeddings: [sample] };
  voices.push(voice);
  return voice;
}

export function renameVoice(voices, id, name) {
  name = voiceName(name);
  if (voices.some(voice => voice.id !== id && nameKey(voice.name) === nameKey(name))) {
    throw new Error('Ya hay una voz con ese nombre.');
  }
  const voice = voices.find(voice => voice.id === id);
  if (!voice) throw new Error('Esta voz ya no está en la lista.');
  voice.name = name;
}

export function importVoices(text) {
  const data = JSON.parse(text);
  const records = Array.isArray(data) ? data : data?.format === BACKUP_FORMAT ? data.voices : null;
  if (!Array.isArray(records) || !records.length) throw new Error('Elige un archivo con perfiles AntSpeaker.');
  return records.map(voice => {
    const name = voiceName(voice?.name);
    if (!Array.isArray(voice.embeddings) || !voice.embeddings.length) {
      throw new Error('Faltan muestras en el perfil de ' + name + '.');
    }
    return { name, embeddings: voice.embeddings.map(normalize) };
  });
}

export function mergeVoices(voices, incoming) {
  for (const { name, embeddings } of incoming) {
    let target = findVoice(voices, name);
    if (!target) {
      target = { id: crypto.randomUUID(), name, embeddings: [] };
      voices.push(target);
    }
    for (const embedding of embeddings) {
      const alreadySaved = target.embeddings.some(saved =>
        saved.every((value, index) => Math.abs(value - embedding[index]) < 1e-10));
      if (!alreadySaved) target.embeddings.push(embedding);
    }
  }
}

export function matchVoice(vector, voices, threshold = 0.45, minMargin = 0.07) {
  const sample = normalize(vector);
  const scores = [];
  for (const voice of voices) {
    const center = new Float64Array(DIMENSIONS);
    for (const embedding of voice.embeddings) {
      for (let index = 0; index < DIMENSIONS; index++) center[index] += embedding[index];
    }
    const norm = Math.hypot(...center);
    if (!Number.isFinite(norm) || norm < 1e-12) continue;
    const score = sample.reduce((sum, value, index) => sum + value * center[index] / norm, 0);
    scores.push({ id: voice.id, name: voice.name, score });
  }
  scores.sort((left, right) => right.score - left.score);
  const [best, second] = scores;
  if (!best || best.score < threshold) return null;
  const margin = second ? best.score - second.score : Infinity;
  return margin >= minMargin ? { ...best, margin } : null;
}

export function voiceSimilarity(first, second) {
  const left = normalize(first);
  const right = normalize(second);
  return left.reduce((sum, value, index) => sum + value * right[index], 0);
}

async function modelBytes() {
  const cache = await globalThis.caches?.open('voces-modelo-v1').catch(() => null);
  let response = await cache?.match(MODEL);
  if (!response) {
    response = await fetch(MODEL).catch(() => null);
    if (!response?.ok) response = await fetch(MODEL_FALLBACK);
    if (!response.ok) throw new Error('No se pudo descargar el modelo de voz.');
    await cache?.put(MODEL, response.clone()).catch(() => {});
  }
  return response.arrayBuffer();
}

async function loadModel() {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const [ort, bytes] = await Promise.all([import(RUNTIME + 'ort.webgpu.min.mjs'), modelBytes()]);
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.wasmPaths = RUNTIME;
      return { ort, session: await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] }) };
    })().catch(error => {
      sessionPromise = null;
      console.warn('Silenos Compa: modelo de voz no disponible.', error);
      throw new Error('No se pudo cargar el modelo de voz. Comprueba tu conexión e inténtalo otra vez.');
    });
  }
  return sessionPromise;
}

function requestAnalysis(samples) {
  if (!worker) {
    worker = new Worker(new URL('./voces-worker.mjs', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const request = pending.get(data.id);
      if (!request) return;
      pending.delete(data.id);
      if (data.error) request.reject(new Error(data.error));
      else request.resolve(data.embedding);
    };
    worker.onerror = event => {
      console.warn('Silenos Compa: falló el analizador de voz.', event.message || event.type);
      const failedRequests = [...pending.values()];
      pending.clear();
      worker.terminate();
      worker = null;
      warmRequest = null;
      fetch(new URL('./voces-worker.mjs', import.meta.url)).then(response =>
        response.status === 404
          ? 'Reinicia el lanzador de Silenos para cargar el analizador de voz.'
          : 'No se pudo iniciar el analizador de voz. Recarga la página y vuelve a intentarlo.'
      ).catch(() => 'No se pudo conectar con el servidor local de Silenos.').then(message => {
        for (const request of failedRequests) request.reject(new Error(message));
      });
    };
  }
  const copy = samples ? new Float32Array(samples) : null;
  return new Promise((resolve, reject) => {
    const id = ++nextRequest;
    pending.set(id, { resolve, reject });
    worker.postMessage({ id, samples: copy }, copy ? [copy.buffer] : []);
  });
}

export async function warmVoiceModel() {
  if (!warmRequest) {
    const request = requestAnalysis(null).catch(error => {
      if (warmRequest === request) warmRequest = null;
      throw error;
    });
    warmRequest = request;
  }
  return warmRequest;
}

export async function embedAudio(samples, sampleRate) {
  if (sampleRate !== 16000) {
    const offline = new OfflineAudioContext(1, Math.ceil(samples.length * 16000 / sampleRate), 16000);
    const input = offline.createBuffer(1, samples.length, sampleRate);
    input.copyToChannel(samples, 0);
    const source = offline.createBufferSource();
    source.buffer = input;
    source.connect(offline.destination);
    source.start();
    samples = (await offline.startRendering()).getChannelData(0);
  }
  return requestAnalysis(samples);
}

export async function prepareVoiceModel() {
  await loadModel();
}

export async function analyzeAudio(samples) {
  const { ort, session } = await loadModel();
  const features = fbank(samples);
  const output = await session.run({ fbank: new ort.Tensor('float32', features.data, [1, features.frames, 80]) });
  if (!output.embedding?.data) throw new Error('El modelo no devolvió un perfil de voz.');
  return normalize(output.embedding.data);
}

export function createSample(rate, seconds) {
  const samples = new Float32Array(Math.round(rate * seconds));
  let count = 0;
  return {
    rate,
    append(input) {
      const chunk = input.subarray(0, samples.length - count);
      samples.set(chunk, count);
      count += chunk.length;
      return count === samples.length;
    },
    get seconds() { return count / rate; },
    get data() { return samples.subarray(0, count); }
  };
}

export function createRollingSample(capacity) {
  const samples = new Float32Array(capacity);
  let count = 0;
  return {
    append(input) {
      const recent = input.subarray(Math.max(0, input.length - capacity));
      const start = (count + input.length - recent.length) % capacity;
      const firstPart = Math.min(recent.length, capacity - start);
      samples.set(recent.subarray(0, firstPart), start);
      samples.set(recent.subarray(firstPart), 0);
      count += input.length;
    },
    latest(length) {
      const start = (count - length) % capacity;
      const firstPart = Math.min(length, capacity - start);
      const result = new Float32Array(length);
      result.set(samples.subarray(start, start + firstPart));
      result.set(samples.subarray(0, length - firstPart), firstPart);
      return result;
    },
    get count() { return count; }
  };
}

export function signalLevel(samples) {
  if (!samples.length) return 0;
  let sum = 0;
  let energy = 0;
  for (const sample of samples) {
    sum += sample;
    energy += sample * sample;
  }
  return Math.sqrt(Math.max(0, energy / samples.length - (sum / samples.length) ** 2));
}

// Keep quieter consonants adjacent to speech, without counting silence as recorded voice.
export function createVoiceGate() {
  let background = 0.0003;
  let previous = [];
  let tail = 0;
  return {
    reset() {
      background = 0.0003;
      previous = [];
      tail = 0;
    },
    accept(slice, rate) {
      const level = signalLevel(slice);
      const threshold = Math.max(0.0008, background * 3);
      if (level >= threshold) {
        tail = Math.round(rate * 0.096);
      } else {
        const keep = tail > 0 && level >= Math.max(0.00035, background * 1.4);
        tail = Math.max(0, tail - slice.length);
        if (!keep) {
          background += (level - background) * Math.min(1, slice.length / rate);
          if (level >= Math.max(0.00035, background * 1.4)) {
            previous.push(slice.slice());
            if (previous.length > 3) previous.shift();
          } else {
            previous.length = 0;
          }
          return null;
        }
      }
      if (!previous.length) return slice;
      const result = new Float32Array(previous.reduce((total, part) => total + part.length, slice.length));
      let offset = 0;
      for (const part of previous) {
        result.set(part, offset);
        offset += part.length;
      }
      previous.length = 0;
      result.set(slice, offset);
      return result;
    }
  };
}
