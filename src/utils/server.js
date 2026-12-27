import { useSyncExternalStore } from 'react';

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

// The free server sleeps after 15 minutes without visitors and needs up to a
// minute to wake up. Who waits for that is told so. A server that has answered a
// moment ago is awake, only busy.
const SLOW = 4000;
const AWAKE = 14 * 60_000;

const waiting = new Set(); // requests that wait longer than SLOW for a server that may sleep
const listeners = new Set();
let answered = -Infinity;
const change = (work) => { work(); listeners.forEach((tell) => tell()); };

// What the server answered last, by path. A page that opens again starts with it and
// asks for what is new at the same time, so nobody waits for what was here before.
// Every change that is sent, and signing out, forgets all of it.
const answers = new Map();
let round = 0;
export const forgetKept = () => { round += 1; answers.clear(); };
/** The last answer to a GET with api(path), or undefined. */
export const kept = (path) => answers.get(path);
/** The last answers to several of them, or null while one is missing. */
export const allKept = (...paths) => (paths.every((path) => answers.has(path)) ? paths.map(kept) : null);
/** Remembers an answer, unless something was changed since keeper() was called. */
export const keeper = (path) => { const mine = round; return (data) => { if (mine === round) answers.set(path, data); }; };

let open = 0;
/** True while an answer is on its way. */
export const busy = () => open > 0;

/** fetch() for LedgerAI's own server. `path` starts with /api. */
export async function server(path, options) {
  const changes = !['GET', undefined].includes(options?.method);
  if (changes) forgetKept();
  open += 1;
  const wait = {};
  const timer = Date.now() - answered > AWAKE && setTimeout(() => {
    if (Date.now() - answered > AWAKE) change(() => waiting.add(wait));
  }, SLOW);
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, options);
    answered = Date.now();
    if (waiting.size) change(() => waiting.clear());
    return response;
  } finally {
    open -= 1;
    if (changes) forgetKept();
    clearTimeout(timer);
    if (waiting.has(wait)) change(() => waiting.delete(wait));
  }
}

/** Wakes the server before it is needed. */
export const wakeServer = () => { server('/api/awake').catch(() => {}); };

/** True while somebody waits for a server that is waking up. */
export const useWaking = () => useSyncExternalStore(
  (tell) => { listeners.add(tell); return () => listeners.delete(tell); },
  () => waiting.size > 0,
);
