/**
 * Turning a phone or tablet changes how long every part of the page is, so the browser would end up
 * somewhere else. This remembers the part in the middle of the screen, and goes back to it.
 */
export default function keepPlace(page) {
  let width = window.innerWidth;
  let kept = null; let frame = 0;
  const parts = () => [...page.querySelectorAll('.landing-open, section')];
  const note = () => {
    if (window.innerWidth !== width) return; // the screen has just been turned: this place is not the visitor's
    const middle = window.innerHeight / 2;
    const part = parts().find((el) => { const box = el.getBoundingClientRect(); return box.top <= middle && box.bottom > middle; });
    // How far through the part: 0 when it begins to fill the screen, 1 when it ends to.
    const box = part?.getBoundingClientRect();
    kept = part && window.scrollY > 0 ? { part, share: (middle - box.top) / box.height } : null;
  };
  const turned = () => {
    if (window.innerWidth === width) return; // only the address bar of a phone came or went
    width = window.innerWidth;
    const { part, share } = kept || {};
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!part) return;
      const box = part.getBoundingClientRect();
      window.scrollTo({ top: window.scrollY + box.top + share * box.height - window.innerHeight / 2, behavior: 'instant' });
    });
  };
  window.addEventListener('scroll', note, { passive: true });
  window.addEventListener('resize', turned);
  return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', note); window.removeEventListener('resize', turned); };
}
