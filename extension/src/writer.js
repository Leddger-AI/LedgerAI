// Writes down what was said, in a worker so that nothing else has to wait. The words
// never leave this computer: only the model is fetched, once, and kept by the browser.
import { env, pipeline } from '@huggingface/transformers';

const MODEL = 'onnx-community/whisper-base'; // 99 languages, about 80 MB
env.allowLocalModels = false;
env.useWasmCache = false; // an extension may only run code from its own package
env.backends.onnx.wasm.wasmPaths = new URL('.', self.location.href).href;
// More than one would need a cross-origin isolated extension, and Chrome lets such a one capture no tab.
env.backends.onnx.wasm.numThreads = 1;

let model;
const load = () => { model ||= pipeline('automatic-speech-recognition', MODEL, { dtype: 'q8', device: 'wasm' }); return model; };

// What Whisper makes out of breathing and keyboards.
const NOISE = /^[\s.…,!?♪-]*$|^[[(*].*[\])*]$/;

let line = Promise.resolve();
self.onmessage = ({ data: { id, samples, language } }) => {
  line = line.then(async () => {
    try {
      const write = await load();
      const { text } = await write(Float32Array.from(samples, (s) => s / 32768), { language, task: 'transcribe', max_new_tokens: 220 });
      const said = text.trim();
      self.postMessage({ id, text: NOISE.test(said) ? '' : said });
    } catch (error) {
      model = null; // it may not have been fetched: the next try starts again
      self.postMessage({ id, error: String(error?.message || error) });
    }
  });
};
