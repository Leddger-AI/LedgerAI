import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

// One switch for all the movement on the front page. Things that move by
// themselves for longer than five seconds need one (WCAG 2.2.2).
let paused = false;
const listeners = new Set();
const listen = (tell) => { listeners.add(tell); return () => listeners.delete(tell); };
export const isPaused = () => paused;
export const usePaused = () => useSyncExternalStore(listen, isPaused, () => false);
export const setPaused = (value) => { paused = value; listeners.forEach((tell) => tell()); };

/** Less movement was asked for, on the device or in LedgerAI. */
export const wantsCalm = () => document.documentElement.dataset.motion === 'less' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Whether a part of the page is on the screen. */
export function useSeen(place, options = { threshold: 0.35 }) {
  const [seen, setSeen] = useState(false);
  const { threshold, rootMargin } = options;
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { threshold, rootMargin });
    watch.observe(place.current);
    return () => watch.disconnect();
  }, [place, threshold, rootMargin]);
  return seen;
}

/**
 * Plays a scene: `beats` are the lengths of its steps in milliseconds. The page from
 * the build, and everybody who wants less movement, gets the last step at once.
 * `go(step)` jumps and stays there, because now somebody else is in charge.
 */
export default function useStory(beats, playing) {
  const last = beats.length - 1;
  const [step, setStep] = useState(last);
  const [held, setHeld] = useState(false);
  const started = useRef(false);
  const stopped = usePaused();

  useEffect(() => {
    if (!playing || held || stopped || wantsCalm()) return undefined;
    const wait = started.current ? beats[step] : 60;
    const timer = setTimeout(() => { setStep(started.current ? (step + 1) % beats.length : 0); started.current = true; }, wait);
    return () => clearTimeout(timer);
  }, [playing, held, stopped, step, beats]);

  const go = useCallback((to) => { started.current = true; setHeld(true); setStep(to); }, []);
  return { step, go, held, release: useCallback(() => setHeld(false), []) };
}
