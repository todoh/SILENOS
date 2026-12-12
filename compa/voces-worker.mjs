import { analyzeAudio, prepareVoiceModel } from './voces-engine.mjs';

let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  queue = queue.then(async () => {
    try {
      if (!data.samples) await prepareVoiceModel();
      const embedding = data.samples ? await analyzeAudio(data.samples) : null;
      self.postMessage({ id: data.id, embedding });
    } catch (error) {
      self.postMessage({ id: data.id, error: error.message || 'No se pudo analizar la voz.' });
    }
  });
};
