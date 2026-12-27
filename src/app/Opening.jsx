import { useEffect, useRef, useState } from 'react';
import { busy } from '../utils/server.js';
import sticker from '../ui/sticker.js';
import { film as files, still } from './signingIn.js';
import { warmUp } from './warmUp.js';
import './opening.css';

const LEAST = 3000; // shorter looks like a flash
const MOST = 5000; // a server that sleeps needs longer; the dashboard says so itself
const LEAVES = 250; // the fade in opening.css

/**
 * Between signing in and the dashboard. The dashboard is already there underneath
 * and loads, and so do the lists of the other pages. This goes when all of that is
 * here: not before 3 seconds, never after more than 5. A click or a key ends it.
 */
export default function Opening({ ready, onDone }) {
  const [skip] = useState(still);
  const [leaving, setLeaving] = useState(false);
  const canvas = useRef(null);
  const now = useRef(ready);
  useEffect(() => { now.current = ready; }, [ready]);
  useEffect(() => { if (skip) onDone(); }, [skip, onDone]);

  useEffect(() => {
    if (skip) return undefined;
    const film = sticker(canvas.current, files, true);
    film.play().catch(() => {}); // the words are still there
    return () => film.stop();
  }, [skip]);

  useEffect(() => {
    if (skip) return undefined;
    const start = Date.now();
    let warm = null; // the other lists wait until this page has its own
    const timer = setInterval(() => {
      const passed = Date.now() - start;
      const here = now.current && !busy() && !document.querySelector('.dashboard-viewport .ui-skeleton');
      if (here && !warm) { warm = { done: false }; warmUp().finally(() => { warm.done = true; }); }
      if (passed >= MOST || (passed >= LEAST && here && warm.done)) setLeaving(true);
    }, 100);
    const close = () => setLeaving(true);
    window.addEventListener('keydown', close);
    return () => { clearInterval(timer); window.removeEventListener('keydown', close); };
  }, [skip]);

  useEffect(() => {
    if (!leaving) return undefined;
    const t = setTimeout(onDone, LEAVES);
    return () => clearTimeout(t);
  }, [leaving, onDone]);

  if (skip) return null;
  return (
    // The keyboard has the same: any key ends it.
    <div className={`opening${leaving ? ' leaving' : ''}`} onClick={() => setLeaving(true)}>
      <canvas ref={canvas} width="720" height="548" aria-hidden="true" />
      <div role="status">
        <p className="opening-title">Setting things up for you</p>
        <p>Preparing your dashboard…</p>
      </div>
      <button type="button" className="ui-btn ui-btn-secondary opening-skip">Skip</button>
    </div>
  );
}
