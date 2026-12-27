import { useEffect, useRef, useState } from 'react';
import { isPaused, wantsCalm } from './useStory.js';

/**
 * The first screen: the notebook lies beside the words, and opens and fills itself
 * while the page is scrolled. A picture takes its place where 3D is not
 * possible or not wanted.
 */
export default function Opening({ children }) {
  const place = useRef(null);
  const canvas = useRef(null);
  const [state, setState] = useState(null);

  useEffect(() => {
    if (wantsCalm()) return undefined;
    let book; let frame; let gone = false; let near = true;
    let slow = 0; // pictures in a row that took too long
    let time = 0; let before = 0; let shown = 0; let arrive = 0;
    const pointer = [0, 0]; const aim = [0, 0];
    const room = place.current;

    const tick = (now) => {
      if (!canvas.current) { frame = 0; return; } // the visitor has just gone to another page
      frame = near && !document.hidden ? requestAnimationFrame(tick) : 0;
      slow = now - before > 45 ? slow + 1 : 0;
      if (slow > 5) slow = book.lighter() ? 0 : -Infinity;
      const passed = Math.max(0, Math.min(0.05, (now - before) / 1000)); before = now; // a busy browser can name a time before we woke
      const box = room.getBoundingClientRect();
      const goal = Math.min(1, Math.max(0, -box.top / (box.height - canvas.current.offsetHeight || 1)));
      const still = isPaused();
      if (still && Math.abs(goal - shown) < 0.0005 && arrive === 1) return; // nothing to draw
      shown += (goal - shown) * (1 - Math.exp(-passed * 9));
      arrive = Math.min(1, arrive + passed / 1.5);
      if (!still) { time += passed; pointer.forEach((_, i) => { pointer[i] += (aim[i] - pointer[i]) * (1 - Math.exp(-passed * 5)); }); }
      room.style.setProperty('--p', shown.toFixed(4));
      book.draw(shown, time, pointer, 1 - (1 - arrive) ** 3);
    };
    const wake = () => { if (book && !frame && near && !document.hidden) { before = performance.now(); frame = requestAnimationFrame(tick); } };
    const move = (e) => { if (e.pointerType === 'mouse') { aim[0] = (e.clientX / window.innerWidth) * 2 - 1; aim[1] = (e.clientY / window.innerHeight) * 2 - 1; } };
    const resize = () => book?.size();
    const watch = new IntersectionObserver(([entry]) => { near = entry.isIntersecting; wake(); });

    const start = async () => {
      try {
        const { createBook } = await import('./book3d.js');
        if (gone) return;
        book = await createBook(canvas.current);
        if (gone) { book.dispose(); return; }
      } catch { if (!gone) setState('failed'); return; } // no 3D here: the picture takes its place
      setState('alive');
      watch.observe(room);
      wake();
    };
    // The words come first; the 3D code is fetched when the browser has nothing better to do.
    const idle = window.requestIdleCallback || ((run) => setTimeout(run, 300));
    const ready = () => idle(start, { timeout: 2500 });
    if (document.readyState === 'complete') ready(); else window.addEventListener('load', ready, { once: true });
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', wake);
    return () => {
      gone = true; cancelAnimationFrame(frame); watch.disconnect(); book?.dispose();
      window.removeEventListener('load', ready); window.removeEventListener('pointermove', move);
      window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', wake);
    };
  }, []);

  return (
    <div className="landing-open" ref={place} data-alive={state === 'alive' || undefined} data-failed={state === 'failed' || undefined}>
      <div className="landing-open-stage">
        <div className="landing-poster"><img src="/landing/book.webp" width="1100" height="1100" loading="lazy" alt="A black notebook with orange edges. Slips of paper float around it: a meeting, an application and an email." /></div>
        <canvas ref={canvas} aria-hidden="true" />
        <div className="landing-wide landing-hero">{children}</div>
        <p className="landing-open-line" aria-hidden="true">Everything becomes a line in one book.</p>
      </div>
    </div>
  );
}
