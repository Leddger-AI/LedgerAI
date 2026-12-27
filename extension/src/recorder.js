// Out of sight: records the tab and the microphone, then has the words written down.
import { createListener } from './speech.js';

const VIDEO = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm'];
const say = (message) => chrome.runtime.sendMessage({ to: 'background', ...message }).catch(() => {});
let now = null; // the recording that runs
let jobs = 0; // files and words still on their way
const waiting = new Map(); // saved files, by their address
const rest = () => { if (!now && !jobs) say({ type: 'idle' }); };

async function start({ streamId, interview, owner, language, muted }) {
  if (now) throw new Error('A recording is already running.');
  const from = (more) => ({ mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId, ...more } });
  // The microphone first: without it there is nothing to start.
  let mic;
  try {
    mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (error) {
    throw new Error(error.name === 'NotAllowedError' ? 'The microphone is not allowed. Press the button again to allow it.' : `The microphone could not be used: ${error.message}. Is it connected?`, { cause: error });
  }
  let tab;
  try {
    tab = await navigator.mediaDevices.getUserMedia({ audio: from(), video: from({ maxWidth: 1280, maxHeight: 720, maxFrameRate: 15 }) });
  } catch (error) {
    mic.getTracks().forEach((t) => t.stop());
    throw new Error(`The call could not be recorded: ${error.message}. Load the page of the call again, then try once more.`, { cause: error });
  }

  // For people: the call stays audible while it is recorded, and the file has both sides.
  const room = new AudioContext();
  const mix = room.createMediaStreamDestination();
  const call = room.createMediaStreamSource(tab);
  call.connect(room.destination);
  call.connect(mix);
  const own = room.createGain();
  room.createMediaStreamSource(mic).connect(own).connect(mix);

  // For the transcript: each side on its own.
  const ears = new AudioContext({ sampleRate: 16_000 });
  await ears.audioWorklet.addModule('tap.js');
  const parts = [];
  const listen = (stream, who) => {
    const listener = createListener((part) => parts.push({ ...part, who }));
    const volume = ears.createGain();
    const tap = new AudioWorkletNode(ears, 'tap', { channelCount: 1, channelCountMode: 'explicit' });
    tap.port.onmessage = ({ data }) => listener.push(data);
    ears.createMediaStreamSource(stream).connect(volume).connect(tap).connect(ears.destination); // it plays silence
    return { listener, volume };
  };
  const sides = [listen(new MediaStream(tab.getAudioTracks()), 'them'), listen(mic, 'you')];
  // Who is muted in the call is not recorded either.
  const mute = (yes) => { own.gain.value = yes ? 0 : 1; sides[1].volume.gain.value = yes ? 0 : 1; };
  mute(muted);

  const type = VIDEO.find((t) => MediaRecorder.isTypeSupported(t));
  const film = new MediaRecorder(new MediaStream([...tab.getVideoTracks(), ...mix.stream.getAudioTracks()]), { mimeType: type, videoBitsPerSecond: 1_000_000, audioBitsPerSecond: 96_000 });
  const pieces = [];
  film.ondataavailable = ({ data }) => { if (data.size) pieces.push(data); };
  const startedAt = Date.now();
  const stop = () => {
    if (!now) return;
    now = null;
    jobs += 1;
    const seconds = Math.round((Date.now() - startedAt) / 1000);
    sides.forEach(({ listener }) => listener.end());
    film.onstop = async () => {
      [...tab.getTracks(), ...mic.getTracks()].forEach((t) => t.stop());
      await Promise.all([room.close(), ears.close()]);
      const date = new Date(startedAt);
      const name = `Interview ${interview.name} ${[date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-')} ${[date.getHours(), date.getMinutes()].map((n) => String(n).padStart(2, '0')).join('.')}`
        .replace(/[\\/:*?"<>|~\p{Cc}]/gu, ' ').replace(/\s+/g, ' ').trim();
      const fileName = `${name}.${type.startsWith('video/mp4') ? 'mp4' : 'webm'}`;
      await save(new Blob(pieces, { type }), fileName);
      await writeDown({ key: String(startedAt), interview, owner, parts, name, recording: { interviewId: interview.id, recordedAt: date.toISOString(), seconds, fileName } }, language);
      jobs -= 1;
      rest();
    };
    film.stop();
  };
  tab.getVideoTracks()[0].onended = () => { say({ type: 'stop' }); stop(); }; // the tab was closed
  film.start(5000);
  now = { stop, mute };
}

/** Puts a file into the downloads. Waits until it is there, because this page has to stay until then. */
async function save(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const done = new Promise((resolve) => { waiting.set(url, resolve); setTimeout(resolve, 10 * 60_000); });
  await say({ type: 'file', url, fileName });
  await done;
  waiting.delete(url);
  URL.revokeObjectURL(url);
}

let writer;
let number = 0;
function ask(samples, language) {
  writer ||= new Worker('writer.js', { type: 'module' });
  number += 1;
  const id = number;
  return new Promise((resolve, reject) => {
    const hear = ({ data }) => {
      if (data.id !== id) return;
      writer.removeEventListener('message', hear);
      if (data.error) reject(new Error(data.error)); else resolve(data.text);
    };
    writer.addEventListener('message', hear);
    writer.postMessage({ id, samples, language });
  });
}

async function writeDown({ key, interview, owner, parts, name, recording }, language) {
  parts.sort((a, b) => a.at - b.at);
  const lines = [];
  const all = parts.reduce((sum, p) => sum + p.samples.length, 0) || 1;
  let heard = 0;
  await say({ type: 'writing', key, interviewId: interview.id, name: interview.name, progress: 0 });
  let problem = null;
  for (const { at, who, samples } of parts) {
    let text = null;
    for (let tries = 1; text === null && tries <= 3; tries += 1) {
      try { text = await ask(samples, language); } catch (error) {
        console.warn('Not written down:', error.message);
        problem = 'The transcript could not be written: the speech model could not be fetched or used. The recording is in your downloads.';
        if (tries < 3) await new Promise((r) => { setTimeout(r, tries * 5000); });
      }
    }
    if (text === null) break;
    problem = null;
    const last = lines.at(-1);
    if (text && last?.who === who && last.text.length < 400) last.text += ` ${text}`;
    else if (text) lines.push({ at, who, text });
    heard += samples.length;
    say({ type: 'writing', key, interviewId: interview.id, name: interview.name, progress: heard / all });
  }
  await say({ type: 'written', key, owner, name: interview.name, fileName: `${name}.txt`, problem, recording: { ...recording, lines } });
}

chrome.runtime.onMessage.addListener((message, sender, answer) => {
  if (message.to !== 'recorder') return undefined;
  if (message.type === 'start') {
    start(message).then(() => answer({ ok: true }), (error) => { answer({ error: error.message }); rest(); });
    return true;
  }
  if (message.type === 'stop') now?.stop();
  if (message.type === 'muted') now?.mute(message.muted);
  if (message.type === 'filed') waiting.get(message.url)?.();
  return undefined;
});
