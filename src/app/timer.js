// The running meeting timer. It lives in this browser's storage, so it goes on
// after a reload, on other pages and in other tabs. Each account has its own.
import { useEffect, useState, useSyncExternalStore } from 'react';

const listeners = new Set();
const memory = new Map(); // when the browser refuses storage
const keyOf = (uid) => `ledgerai-timer:${uid}`;

const readRaw = (uid) => {
  try { return localStorage.getItem(keyOf(uid)); } catch { return memory.get(uid) ?? null; }
};
const cache = { raw: null, value: null };
function read(uid) {
  const raw = readRaw(uid);
  if (raw !== cache.raw) {
    let value = null;
    try {
      const v = JSON.parse(raw);
      if (v && Number.isFinite(v.before) && (v.since === null || Number.isFinite(v.since)) && !Number.isNaN(Date.parse(v.startedAt))) value = v;
    } catch { /* not ours: no timer */ }
    Object.assign(cache, { raw, value });
  }
  return cache.value;
}

export function writeTimer(uid, timer) {
  const raw = timer && JSON.stringify(timer);
  try {
    if (raw) localStorage.setItem(keyOf(uid), raw); else localStorage.removeItem(keyOf(uid));
  } catch {
    memory.set(uid, raw || null);
  }
  listeners.forEach((l) => l());
}

function subscribe(listener) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => { listeners.delete(listener); window.removeEventListener('storage', listener); };
}

/** { startedAt, since, before, title, project, attendees } or null. `since` is null while paused. */
export const useTimer = (uid) => useSyncExternalStore(subscribe, () => read(uid));

export const elapsedMs = (timer, now = Date.now()) => (timer ? timer.before + (timer.since === null ? 0 : Math.max(0, now - timer.since)) : 0);
export const pauseTimer = (timer, now = Date.now()) => ({ ...timer, before: elapsedMs(timer, now), since: null });

/** Milliseconds on the clock, updated while it runs. */
export function useElapsed(timer) {
  const [now, setNow] = useState(() => Date.now());
  const running = Boolean(timer && timer.since !== null);
  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [running]);
  return elapsedMs(timer, now);
}

/** 3725000 → "01:02:05" */
export function clock(ms) {
  const s = Math.floor(ms / 1000);
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':');
}
