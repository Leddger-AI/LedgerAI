// In Google Meet: notices when the own microphone is switched off, and when the call is left.
import { codeOf } from './shared.js';

const code = codeOf(window.location.href);
// Meet marks its microphone and camera buttons with this; the microphone comes first.
const button = () => document.querySelector('[data-is-muted]');
const isMuted = () => button()?.dataset.isMuted === 'true';
const say = (message) => chrome.runtime.sendMessage(message).catch(() => {}); // nobody listens while nothing is recorded

let muted = null;
const listen = () => { if (button() && muted !== isMuted()) { muted = isMuted(); say({ to: 'recorder', type: 'muted', muted }); } };
new MutationObserver(listen).observe(document, { subtree: true, attributeFilter: ['data-is-muted'] });

let there = false;
let gone = 0;
setInterval(() => {
  const now = Boolean(button());
  if (now) {
    there = true;
    gone = 0;
    listen();
  } else if (there) {
    gone += 1;
    if (gone === 5) { there = false; say({ to: 'background', type: 'left', code }); } // five seconds: the call is over
  }
}, 1000);
chrome.runtime.onMessage.addListener((message, sender, answer) => { if (message.type === 'is-muted') answer(isMuted()); });
