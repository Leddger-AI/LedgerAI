import { useEffect, useRef, useState } from 'react';
import { busy } from '../utils/server.js';
import sticker from '../ui/sticker.js';
import { film as files, still } from './signingIn.js';
import { warmUp } from './warmUp.js';
import './opening.css';

const LEAST = 3000; // shorter looks like a flash
const LEAST_STILL = 500; // without the moving picture
const MOST = 20_000; // a server that sleeps needs longer; the dashboard says so itself
const LEAVES = 250; // the fade in opening.css
const NEW = 60 * 60_000; // an account this young has just been made

// What stands below the animation, and from which second.
const STEPS = [0, 2, 4, 7, 12];
const FIRST_TIME = ['Setting up your account…', 'Setting up your dashboard…', 'Preparing your pages…', 'Wait a little longer while we set up your dashboard…', 'Almost there. Thank you for waiting…'];
const AGAIN = ['Opening your ledger…', 'Getting your meetings and projects…', 'Getting your candidates and emails…', 'Wait a little longer while we get everything ready…', 'Almost there. Thank you for waiting…'];

/**
 * Between signing in and the dashboard. The dashboard is already there underneath
 * and loads, and so do the lists of the other pages. This goes when all of that is
 * here: not before 3 seconds, never after more than 20. Nothing else ends it.
 * `user` is null until the server has said who it is.
 */
export default function Opening({ user, ready, onDone }) {
  const [calm] = useState(still); // the words without the moving picture
  const [leaving, setLeaving] = useState(false);
  const [step, setStep] = useState(0);
  const [opened] = useState(() => Date.now());
  const canvas = useRef(null);
  const now = useRef(ready);
  useEffect(() => { now.current = ready; }, [ready]);

  useEffect(() => {
    if (calm) return undefined;
    const film = sticker(canvas.current, files, true);
    film.play().catch(() => {}); // the words are still there
    return () => film.stop();
  }, [calm]);

  useEffect(() => {
    let warm = null; // the other lists wait until this page has its own
    const timer = setInterval(() => {
      const passed = Date.now() - opened;
      setStep(STEPS.findLastIndex((s) => passed >= s * 1000));
      const here = now.current && !busy() && !document.querySelector('.dashboard-viewport .ui-skeleton');
      if (here && !warm) { warm = { done: false }; warmUp().finally(() => { warm.done = true; }); }
      if (passed >= MOST || (passed >= (calm ? LEAST_STILL : LEAST) && here && warm.done)) setLeaving(true);
    }, 100);
    return () => clearInterval(timer);
  }, [calm, opened]);

  useEffect(() => {
    if (!leaving) return undefined;
    const t = setTimeout(onDone, LEAVES);
    return () => clearTimeout(t);
  }, [leaving, onDone]);

  const isNew = user && opened - new Date(user.created_at) < NEW;
  const words = (isNew ? FIRST_TIME : AGAIN)[step];
  return (
    <div className={`opening${leaving ? ' leaving' : ''}`}>
      {!calm && <canvas ref={canvas} width="720" height="548" aria-hidden="true" />}
      <div role="status" className="opening-words">
        <p className="opening-title">{user ? (isNew ? 'Welcome to LedgerAI' : 'Welcome back') : 'LedgerAI'}</p>
        <p key={words} className="opening-now">{words}</p>
      </div>
    </div>
  );
}
