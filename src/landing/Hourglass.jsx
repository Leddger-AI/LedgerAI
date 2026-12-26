import { useCallback, useEffect, useRef, useState } from 'react';
import { BELLY, GRAINS, HALF, R, createSand, width } from './sand.js';
import { usePaused, useSeen, wantsCalm } from './useStory.js';

// The meetings of a month, together exactly the 60 hours of the budget.
const MEETINGS = [['Weekly planning', 6], ['Design review', 3], ['Checkout workshop', 6], ['Sprint planning', 8], ['Customer calls', 5], ['Retrospective', 4], ['Launch plan', 6], ['Weekly planning', 6], ['Bug triage', 8], ['Launch rehearsal', 8]];
const WARN = 0.8; // like server/utils/budgetAlerts.js
const W = 340;
const H = 560;
const ROOM = 660; // the drawing is a square around the glass, so that no corner is cut off while it turns
const SIDE = 214; // and it steps back so far that it never reaches the words beside it
const stepBack = (turn) => Math.min(1, SIDE / ((BELLY + 36) * Math.abs(Math.cos(turn)) + (HALF + 24) * Math.abs(Math.sin(turn))));
const START = 5; // how many are in before anybody has scrolled here

function paint(pen, sand, turn, colors, grain) {
  pen.clearRect(0, 0, ROOM, ROOM);
  pen.save();
  pen.translate(ROOM / 2, ROOM / 2);
  pen.rotate(turn);
  pen.scale(stepBack(turn), stepBack(turn));
  const outline = () => {
    pen.beginPath();
    for (let y = -HALF; y <= HALF; y += 4) pen.lineTo(width(y) + 4, y);
    for (let y = HALF; y >= -HALF; y -= 4) pen.lineTo(-width(y) - 4, y);
    pen.closePath();
  };
  // Three posts and two plates of black wood hold the glass.
  pen.fillStyle = colors.ink;
  for (const x of [-BELLY - 24, BELLY + 16]) pen.fillRect(x, -HALF, 8, HALF * 2);
  outline();
  const glass = pen.createLinearGradient(-BELLY, 0, BELLY, 0);
  [[0, 0.75], [0.18, 0.35], [0.5, 0.2], [0.85, 0.4], [1, 0.8]].forEach(([at, strong]) => { glass.addColorStop(at, `rgb(from ${colors.white} r g b / ${strong})`); });
  pen.fillStyle = glass; pen.fill();
  for (const g of sand.grains) pen.drawImage(grain[g.shade > 0.5 ? 0 : 1], g.x - R - 1, g.y - R - 1, R * 2 + 2, R * 2 + 2);
  outline();
  pen.lineWidth = 3; pen.strokeStyle = colors.line; pen.stroke();
  pen.lineCap = 'round'; pen.lineWidth = 7; pen.strokeStyle = colors.white; pen.globalAlpha = 0.75;
  for (const [from, to] of [[-HALF + 34, -88], [100, HALF - 60]]) { pen.beginPath(); for (let y = from; y <= to; y += 4) pen.lineTo(-width(y) + 16, y); pen.stroke(); }
  pen.globalAlpha = 1;
  pen.fillStyle = colors.ink;
  for (const y of [-HALF - 24, HALF + 2]) { pen.beginPath(); pen.roundRect(-BELLY - 36, y, (BELLY + 36) * 2, 22, 7); pen.fill(); }
  pen.restore();
}

/** One grain, lit from the top left. */
function drawGrain(from, to, light) {
  const pad = Object.assign(document.createElement('canvas'), { width: 72, height: 72 });
  const pen = pad.getContext('2d');
  const shade = pen.createRadialGradient(26, 22, 3, 36, 36, 34);
  shade.addColorStop(0, light); shade.addColorStop(0.35, from); shade.addColorStop(1, to);
  pen.fillStyle = shade; pen.beginPath(); pen.arc(36, 36, 33, 0, Math.PI * 2); pen.fill();
  return pad;
}

/** A budget as an hourglass: each grain is one hour, and a bell rings before it is empty. */
export default function Hourglass() {
  const place = useRef(null);
  const canvas = useRef(null);
  const world = useRef(null);
  const seen = useSeen(place, { threshold: 0.3 });
  const paused = usePaused();
  const [count, setCount] = useState(START);
  const [held, setHeld] = useState(false);
  const used = MEETINGS.slice(0, count).reduce((sum, [, hours]) => sum + hours, 0);
  const warned = used >= GRAINS * WARN;

  // The world is made once; it only moves while there is something to see.
  useEffect(() => {
    const style = getComputedStyle(document.documentElement);
    const color = (name) => style.getPropertyValue(`--${name}`).trim();
    const colors = { ink: color('ink'), white: color('white'), line: color('line-2') };
    const grain = [drawGrain(color('accent-bright'), color('accent'), color('accent-wash')), drawGrain(color('accent'), color('accent'), color('accent-bright'))];
    const pen = canvas.current.getContext('2d');
    const sharp = Math.min(2, window.devicePixelRatio || 1);
    canvas.current.width = ROOM * sharp; canvas.current.height = ROOM * sharp;
    pen.scale(sharp, sharp);
    const sand = createSand();
    const it = { sand, turn: 0, turning: false, frame: 0, poured: 0, later: 0 };
    const draw = () => paint(pen, sand, it.turn, colors, grain);
    const settle = (n) => { for (let i = 0; i < n; i += 1) sand.move(); };
    settle(160);
    let before = 0; let owed = 0; let quiet = 0;
    const tick = (now) => {
      owed = Math.min(50, owed + now - before); before = now;
      let fastest = 9;
      while (owed >= 8) { // 120 small steps a second, on any screen
        owed -= 8;
        if (it.turning && !sand.busy()) { // the last grains fall first
          it.turn = Math.min(Math.PI, it.turn + 0.02);
          if (it.turn === Math.PI) { sand.turned(); it.turn = 0; it.turning = false; sand.pour(it.later); it.later = 0; }
        }
        fastest = sand.move(it.turn);
      }
      draw();
      quiet = fastest < 0.06 && !it.turning ? quiet + 1 : 0;
      it.frame = quiet < 30 && !document.hidden ? requestAnimationFrame(tick) : 0;
    };
    it.run = () => { quiet = 0; if (!it.frame) { before = performance.now(); it.frame = requestAnimationFrame(tick); } };
    it.jump = (hours) => { sand.pour(hours); settle(hours * 8 + 260); draw(); };
    world.current = it;
    it.poured = MEETINGS.slice(0, START).reduce((sum, [, hours]) => sum + hours, 0);
    it.jump(it.poured);
    return () => { cancelAnimationFrame(it.frame); world.current = null; };
  }, []);

  useEffect(() => {
    const it = world.current;
    if (used === it.poured) return;
    const calm = wantsCalm();
    if (used < it.poured) { if (calm) { it.sand.turned(); it.jump(0); } else { it.turning = true; it.run(); } }
    else if (calm) it.jump(used - it.poured);
    else { if (it.turning) it.later += used - it.poured; else it.sand.pour(used - it.poured); it.run(); }
    it.poured = used;
  }, [used]);

  const next = useCallback(() => setCount((n) => (n === MEETINGS.length ? 0 : n + 1)), []);
  useEffect(() => {
    if (!seen || held || paused || wantsCalm()) return undefined;
    const wait = count === MEETINGS.length ? 3600 : count === 0 ? 2600 : warned ? 3000 : 1700;
    const timer = setTimeout(next, wait);
    return () => clearTimeout(timer);
  }, [seen, held, paused, count, warned, next]);

  const recent = MEETINGS.map((m, i) => [...m, i]).slice(Math.max(0, count - 3), count).reverse();
  return (
    <section className="landing-sand" ref={place}>
      <div className="landing-wide">
        <div className="landing-words">
          <h2>Hear the bell <em>before</em> the hours run out.</h2>
          <p className="landing-lead">Give a project its hours for the month. Here each grain is one hour, and every meeting lets some fall.</p>
          <div className="landing-actions">
            <button className="landing-button" type="button" onClick={() => { setHeld(true); next(); }}>{count === MEETINGS.length ? 'Start a new month' : 'Add a meeting'}</button>
          </div>
        </div>
        <div className="landing-glass" style={{ '--wide': W, '--high': H, '--room': ROOM }}>
          <canvas ref={canvas} width={ROOM} height={ROOM} role="img" aria-label="An hourglass with 60 orange grains, one for each hour of the budget." />
        </div>
        <div className="landing-budget" data-warned={warned || undefined}>
          <p className="landing-quiet">Shop relaunch, this month</p>
          <p className="landing-used"><b key={used}>{used}</b> of {GRAINS} hours used</p>
          <p className="landing-bell">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a6.5 6.5 0 0 0-6.5 6.500c0 5-2 6.5-2.5 8h18c-.5-1.5-2.5-3-2.5-8A6.5 6.5 0 0 0 12 2zM9.5 18.500a2.5 2.5 0 0 0 5 0z" /></svg>
            <span>{used >= GRAINS ? 'The budget is used up.' : warned ? 'More than 80% is used. You get an alert.' : 'The bell rings at 80%.'}</span>
          </p>
          <ul>{recent.map(([name, hours, i]) => <li key={`${name} ${i}`}><span>{name}</span><b>{hours} h</b></li>)}</ul>
        </div>
      </div>
    </section>
  );
}
