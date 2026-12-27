import { api } from '../utils/api.js';

const FROM = 'meet-from'; // where the person was when they went to Google

/** Opens Google's page. `back` is the page to return to; without it, Settings. */
export async function connectMeet(back) {
  const { authUrl } = await api('/google-meet/auth');
  try { if (back) sessionStorage.setItem(FROM, back); else sessionStorage.removeItem(FROM); } catch { /* then Settings */ }
  window.location.href = authUrl;
}

// What Google sent back, once: it is removed from the address straight away.
export function takeAnswer() {
  const answer = new URLSearchParams(window.location.hash.slice(1));
  if (!answer.has('meet_grant')) return null;
  window.history.replaceState(window.history.state, '', window.location.pathname);
  let from = null;
  try { from = sessionStorage.getItem(FROM); sessionStorage.removeItem(FROM); } catch { /* stay here */ }
  return { from, body: { code: answer.get('meet_grant'), state: answer.get('meet_state') } };
}
