// What Opening.jsx needs before it is on screen.
import mp4 from '../assets/opening.mp4';
import webm from '../assets/opening.webm';

export const film = { mp4, webm };
const KEY = 'signing-in';

/** Less motion is asked for, or less data: then no animation. */
export const still = () => document.documentElement.dataset.motion === 'less' || matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData;

/** Google and GitHub sign-in leave the site. This remembers, in this tab, that somebody is about to come back. */
export const signingIn = (yes) => { try { if (yes) sessionStorage.setItem(KEY, '1'); else sessionStorage.removeItem(KEY); } catch { /* then without the animation */ } };
export const cameBack = () => {
  if (typeof window === 'undefined' || !window.location.pathname.startsWith('/dashboard')) return false;
  let yes = null;
  try { yes = sessionStorage.getItem(KEY); } catch { /* see above */ }
  signingIn(false);
  return Boolean(yes);
};

/** Gets the animation while somebody types their password. */
export function fetchOpening() {
  if (still()) return;
  fetch(document.createElement('video').canPlayType('video/mp4; codecs="avc1.640020"') ? film.mp4 : film.webm, { priority: 'low' }).catch(() => {});
}
