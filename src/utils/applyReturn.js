// Somebody who has to sign in before applying comes back to the application, also
// when the sign-in goes through Google or the link in an email opens a new tab.
const KEY = 'ledgerai_apply';
const HOUR = 3_600_000;
export const CODE = /^REC-[A-Z2-9]{10}$/;

export function rememberApply(code) {
  try { localStorage.setItem(KEY, JSON.stringify({ code, until: Date.now() + HOUR })); } catch { /* they open the link again */ }
}
export function forgetApply() {
  try { localStorage.removeItem(KEY); } catch { /* nothing was kept */ }
}
/** The application that waits, or null. */
export function applyWaiting() {
  try {
    const { code, until } = JSON.parse(localStorage.getItem(KEY));
    return CODE.test(code) && until > Date.now() ? `/apply/${code}` : null;
  } catch { return null; }
}
