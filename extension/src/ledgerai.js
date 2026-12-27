// On LedgerAI's own pages: hands messages between the page and the extension.
import { codeOf, read, write } from './shared.js';

const say = (message) => window.postMessage({ from: 'ledgerai-recorder', ...message }, window.location.origin);
const text = (value) => String(value ?? '').slice(0, 200);

async function tell() {
  const { recording, writing, done, owner } = await read();
  const [first] = writing;
  say({ type: 'state', phase: recording ? 'recording' : first ? 'writing' : null, interviewId: (recording || first)?.interviewId ?? null, progress: first?.progress ?? 0 });
  for (const { key, owner: whose, recording: words } of done) if (whose === owner) say({ type: 'recording', owner: whose, recording: { key, ...words } });
}

window.addEventListener('message', async ({ source, origin, data }) => {
  if (source !== window || origin !== window.location.origin || data?.from !== 'ledgerai') return;
  if (data.type === 'hello') tell();
  if (data.type === 'interviews') {
    const interviews = (Array.isArray(data.interviews) ? data.interviews : []).slice(0, 500)
      .map((i) => ({ id: text(i.id), code: codeOf(`https://meet.google.com/${i.code}`), name: text(i.name), role: text(i.role), told: i.told === true, until: Number(i.until) || 0 })).filter((i) => i.code);
    await write({ owner: data.owner ? text(data.owner) : null, site: window.location.origin, interviews });
    if (data.owner) tell();
  }
  if (data.type === 'saved') { const { done } = await read(); await write({ done: done.filter((d) => d.key !== data.key) }); }
  if (data.type === 'open') {
    const { availWidth, availHeight, availLeft = 0, availTop = 0 } = window.screen;
    chrome.runtime.sendMessage({ to: 'background', type: 'open', url: String(data.url), screen: { availWidth, availHeight, availLeft, availTop } });
  }
});
chrome.storage.onChanged.addListener((changes) => { if (['recording', 'writing', 'done'].some((key) => key in changes)) tell(); });
tell();
