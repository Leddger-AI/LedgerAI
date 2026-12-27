// Finds the parts of a voice in which something is said, so that silence is not
// written down and every line knows when it was said and by whom.
export const RATE = 16_000;
export const FRAME = RATE / 10; // 100 ms

const LEAD = 3; // frames kept from before a voice is heard
const PAUSE = 8; // frames of silence that end a part
const SHORTEST = 4; // a cough
const LONGEST = 250; // Whisper hears 30 seconds at a time
const BREATH = 180; // from here on a short pause is enough
const QUIET = 0.004;

const loudness = (frame) => Math.sqrt(frame.reduce((sum, s) => sum + s * s, 0) / frame.length);

/** push(frame) takes 100 ms of one voice (Float32Array); onPart gets { at, samples: Int16Array } for each part. */
export function createListener(onPart) {
  let count = 0; // frames so far
  let floor = QUIET; // how loud silence is here
  let before = [];
  let part = null; // { from, frames, voiced, silent }

  const end = () => {
    if (part && part.voiced >= SHORTEST) {
      const frames = part.frames.slice(0, part.frames.length - Math.max(0, part.silent - 2));
      const samples = new Int16Array(frames.length * FRAME);
      frames.forEach((frame, i) => frame.forEach((s, n) => { samples[i * FRAME + n] = Math.max(-1, Math.min(1, s)) * 32767; }));
      onPart({ at: part.from / 10, samples });
    }
    part = null;
  };

  return {
    push(frame) {
      const level = loudness(frame);
      const voice = level > Math.max(QUIET, floor * 3);
      // Silence gets louder slowly and quieter at once, so a long talk does not become silence.
      floor = level < floor ? level : Math.min(0.02, floor * 1.01);
      if (!part && voice) part = { from: count - before.length, frames: before, voiced: 0, silent: 0 };
      if (part) {
        part.frames.push(frame);
        if (voice) { part.voiced += 1; part.silent = 0; } else part.silent += 1;
        const long = part.frames.length;
        if (part.silent >= PAUSE || long >= LONGEST || (long >= BREATH && part.silent >= 2)) end();
        before = [];
      } else {
        before = [...before, frame].slice(-LEAD);
      }
      count += 1;
    },
    end,
  };
}
