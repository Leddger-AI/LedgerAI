import { codeOf, interviewOf, read, write } from './shared.js';

const LANGUAGES = {
  en: 'English', hi: 'Hindi', bn: 'Bengali', ta: 'Tamil', te: 'Telugu', mr: 'Marathi', gu: 'Gujarati', kn: 'Kannada', ml: 'Malayalam', pa: 'Punjabi', ur: 'Urdu',
  ar: 'Arabic', zh: 'Chinese', cs: 'Czech', nl: 'Dutch', fr: 'French', de: 'German', it: 'Italian', ja: 'Japanese', ko: 'Korean', pl: 'Polish', pt: 'Portuguese', ru: 'Russian', es: 'Spanish', sv: 'Swedish', tr: 'Turkish', uk: 'Ukrainian',
};
const room = document.querySelector('main');
/** make('p', { className: 'note' }, 'Words', …) */
const make = (tag, props, ...inside) => { const el = Object.assign(document.createElement(tag), props); el.append(...inside); return el; };
const clock = (from) => { const s = Math.max(0, Math.round((Date.now() - from) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
let ticking;

async function show() {
  clearInterval(ticking);
  const [known, [tab], microphone] = await Promise.all([read(), chrome.tabs.query({ active: true, lastFocusedWindow: true }), navigator.permissions.query({ name: 'microphone' })]);
  const parts = [];
  const { recording, writing, done, problem } = known;
  const interview = interviewOf(known, tab?.url);

  if (recording) {
    const time = make('strong', { className: 'time' }, clock(recording.startedAt));
    ticking = setInterval(() => { time.textContent = clock(recording.startedAt); }, 1000);
    parts.push(
      make('h1', {}, make('span', { className: 'dot' }), 'Recording ', time), make('p', {}, `Interview with ${recording.name}. While you are muted in Meet, your voice is not recorded.`),
      make('button', { className: 'main', onclick: () => { chrome.runtime.sendMessage({ to: 'background', type: 'stop' }); } }, 'Stop recording'),
    );
  } else if (interview) {
    const agreed = make('input', { type: 'checkbox' });
    const start = make('button', { className: 'main', disabled: true }, 'Start recording');
    const language = make('select', {}, ...Object.entries(LANGUAGES).map(([value, name]) => make('option', { value }, name)));
    const usual = known.language || navigator.language.slice(0, 2);
    language.value = LANGUAGES[usual] ? usual : 'en';
    const wrong = make('p', { className: 'bad' });
    wrong.setAttribute('role', 'alert');
    agreed.onchange = () => { start.disabled = !agreed.checked; };
    start.onclick = async () => {
      start.disabled = true;
      const { error } = await chrome.runtime.sendMessage({ to: 'background', type: 'start', tabId: tab.id, language: language.value });
      if (error) { wrong.textContent = error; start.disabled = false; }
    };
    parts.push(make('h1', {}, `Interview with ${interview.name}`), make('p', {}, interview.role));
    if (microphone.state !== 'granted') {
      parts.push(make('p', {}, 'Your own voice needs the microphone. Chrome asks for it once.'), make('button', { className: 'main', onclick: () => { chrome.tabs.create({ url: 'microphone.html' }); } }, 'Allow the microphone'));
    } else {
      if (!interview.told) parts.push(make('p', { className: 'warn' }, 'The invitation did not say that the interview may be recorded. Ask first.'));
      parts.push(
        make('label', { className: 'field' }, 'Spoken language', language),
        make('label', { className: 'agree' }, agreed, make('span', {}, 'Everybody in the call knows that I record it, and agrees.')), start, wrong,
      );
    }
  } else if (codeOf(tab?.url)) {
    parts.push(make('h1', {}, 'This call cannot be recorded'), make('p', {}, known.owner ? 'It does not belong to an interview in LedgerAI.' : 'Sign in to LedgerAI in this browser first. Only calls of your interviews can be recorded.'));
  } else {
    parts.push(make('h1', {}, 'Interview recorder'), make('p', {}, 'Join the Google Meet call of an interview, then press this button again.'));
  }

  for (const w of writing) parts.push(make('p', { className: 'job' }, `Writing down the interview with ${w.name}: ${Math.round(w.progress * 100)}%. Keep the browser open.`));
  if (done.length) parts.push(make('p', { className: 'job' }, `Ready: ${done.map((d) => d.name).join(', ')}. Open LedgerAI to save ${done.length === 1 ? 'the transcript' : 'the transcripts'} there.`));
  if (problem) parts.push(make('p', { className: 'bad' }, problem, ' ', make('button', { className: 'plain', onclick: () => write({ problem: null }) }, 'OK')));
  parts.push(make('button', { className: 'plain', onclick: () => { chrome.tabs.create({ url: `${known.site}/dashboard/meet` }); } }, 'Open LedgerAI'));
  room.replaceChildren(...parts);
}
let last = '';
chrome.storage.onChanged.addListener(async () => {
  const { recording, writing, done, problem } = await read();
  const now = JSON.stringify([recording, writing, done.length, problem]);
  if (now !== last) { last = now; show(); } // a changed language keeps the ticked box
});
show();
