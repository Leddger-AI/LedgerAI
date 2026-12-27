// Starts and stops recordings, and refuses every call that is not an interview in LedgerAI.
import { codeOf, interviewOf, read, write } from './shared.js';

const badge = async () => {
  const { recording, writing, done, problem } = await read();
  const [text, color] = recording ? ['REC', '#B3261E'] : writing.length ? [`${Math.floor(writing[0].progress * 100)}%`, '#141414'] : problem ? ['!', '#B3261E'] : done.length ? ['✓', '#1E6B3A'] : ['', '#141414'];
  await Promise.all([chrome.action.setBadgeText({ text }), chrome.action.setBadgeBackgroundColor({ color }), chrome.action.setBadgeTextColor({ color: '#FFFFFF' })]);
};
chrome.storage.onChanged.addListener(badge);
// After the browser was closed, nothing is recorded or written any more.
const fresh = () => write({ recording: null, writing: [] });
chrome.runtime.onStartup.addListener(fresh);
chrome.runtime.onInstalled.addListener(fresh);

// One change after the other, so that none is lost.
let line = Promise.resolve();
const update = (change) => { line = line.then(async () => write(change(await read()))).catch(console.error); return line; };

async function openRecorder() {
  if (await chrome.offscreen.hasDocument()) return;
  await chrome.offscreen.createDocument({ url: 'recorder.html', reasons: ['USER_MEDIA', 'WORKERS'], justification: 'Records the interview and writes down what was said.' });
}

async function start({ tabId, language }) {
  const [known, tab] = [await read(), await chrome.tabs.get(tabId)];
  const interview = interviewOf(known, tab.url);
  if (!interview || !known.owner) throw new Error('This call does not belong to an interview in LedgerAI, so it cannot be recorded.');
  if (known.recording) throw new Error('A recording is already running.');
  await openRecorder();
  const muted = await chrome.tabs.sendMessage(tabId, { type: 'is-muted' }).catch(() => false);
  const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
  const { error } = await chrome.runtime.sendMessage({ to: 'recorder', type: 'start', streamId, interview, owner: known.owner, language, muted });
  if (error) throw new Error(error);
  await update(() => ({ language, problem: null, recording: { interviewId: interview.id, name: interview.name, code: interview.code, tabId, startedAt: Date.now() } }));
}

async function stop() {
  await update(() => ({ recording: null }));
  await chrome.runtime.sendMessage({ to: 'recorder', type: 'stop' }).catch(() => {});
}

async function openCall({ url, screen }) {
  if (!codeOf(url)) return;
  // A normal window, because only that has the button. Beside LedgerAI if there is room.
  if (screen.availWidth < 1200) { await chrome.tabs.create({ url }); return; }
  await chrome.windows.create({ url, type: 'normal', left: screen.availLeft, top: screen.availTop, width: screen.availWidth - 480, height: screen.availHeight });
}

const HANDLERS = {
  start: async (m) => { await start(m); return { ok: true }; },
  stop,
  open: openCall,
  left: async (m, sender) => { const { recording } = await read(); if (recording && recording.tabId === sender.tab?.id) await stop(); },
  file: async ({ url, fileName }) => {
    const id = await chrome.downloads.download({ url, filename: `LedgerAI/${fileName}`, conflictAction: 'uniquify', saveAs: false });
    await filed(id); // a small file is there at once
  },
  writing: ({ key, interviewId, name, progress }) => update(({ writing }) => ({
    writing: [...writing.filter((w) => w.key !== key), { key, interviewId, name, progress }].sort((a, b) => a.key - b.key),
  })),
  written: async ({ key, owner, name, fileName, problem, recording }) => {
    if (recording.lines.length) {
      const time = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
      const words = recording.lines.map((l) => `${time(l.at)}  ${l.who === 'you' ? 'You' : name}: ${l.text}`).join('\r\n');
      await chrome.downloads.download({ url: `data:text/plain;charset=utf-8,${encodeURIComponent(words)}`, filename: `LedgerAI/${fileName}`, conflictAction: 'uniquify', saveAs: false }).catch(console.warn);
    }
    await update(({ writing, done }) => ({
      problem: problem || (recording.lines.length ? null : 'Nothing was said that could be written down. The recording is in your downloads.'),
      writing: writing.filter((w) => w.key !== key),
      done: recording.lines.length ? [...done, { key, owner, name, recording }] : done,
    }));
  },
  idle: async () => { const { recording } = await read(); if (!recording) await chrome.offscreen.closeDocument().catch(() => {}); },
};
// Asks Chrome instead of remembering: this script may have slept while a long recording was saved.
async function filed(id) {
  const [file] = await chrome.downloads.search({ id });
  if (file && file.state !== 'in_progress') await chrome.runtime.sendMessage({ to: 'recorder', type: 'filed', url: file.url }).catch(() => {});
}
chrome.downloads.onChanged.addListener(({ id, state }) => { if (state) filed(id); });

chrome.runtime.onMessage.addListener((message, sender, answer) => {
  if (message.to !== 'background' || !Object.hasOwn(HANDLERS, message.type)) return undefined;
  // A web page can only ask for these two; the rest comes from the extension itself.
  if (sender.tab && !sender.url?.startsWith(chrome.runtime.getURL('')) && !['open', 'left'].includes(message.type)) return undefined;
  Promise.resolve(HANDLERS[message.type](message, sender)).then((value) => answer(value || {}), (error) => answer({ error: error.message }));
  return true;
});

// The recording ends when its tab goes to another page.
chrome.tabs.onUpdated.addListener(async (tabId, change, tab) => {
  if (!change.url && change.status !== 'loading') return;
  const { recording } = await read();
  if (recording?.tabId === tabId && codeOf(tab.url) !== recording.code) await stop();
});
chrome.tabs.onRemoved.addListener(async (tabId) => { const { recording } = await read(); if (recording?.tabId === tabId) await stop(); });
