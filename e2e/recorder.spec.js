/* global chrome */
// The recorder, LedgerAI's browser extension, as people download it: in a real browser
// with a stand-in for Google Meet. Only the speech model is replaced, because it is 80 MB.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium, expect, test } from '@playwright/test';
import { fingerprint } from '../extension/fingerprint.mjs';
import { createListener, FRAME } from '../extension/src/speech.js';
import { MEET, api, signIn, unreadable } from './helpers.js';
import { WEB_PORT } from './ports.mjs';

const ZIP = 'public/recorder/ledgerai-recorder.zip';
const read = (file) => execFileSync('unzip', ['-p', ZIP, file], { encoding: 'utf8' });

/** A sound file of beeps: [[from, to], …] in seconds. */
function beeps(length, times) {
  const rate = 16_000;
  const wav = Buffer.alloc(44 + length * rate * 2);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
  for (const [from, to] of times) for (let i = from * rate; i < to * rate; i += 1) wav.writeInt16LE(Math.sin(i / 6) * 12_000, 44 + i * 2);
  return wav;
}

test('the download was built from the source next to it', () => {
  expect(read('built-from.txt'), 'Run "npm run build" in extension/').toBe(fingerprint());
  const manifest = JSON.parse(read('manifest.json'));
  expect(manifest.host_permissions).toEqual(['https://meet.google.com/*']);
  expect(manifest.content_scripts[0].matches).toEqual(['https://leddger-ai.pages.dev/*']);
});

test('speech is cut at pauses, with its time, and silence is left out', () => {
  const parts = [];
  const listener = createListener((part) => parts.push(part));
  const say = (seconds, level) => { for (let i = 0; i < seconds * 10; i += 1) listener.push(Float32Array.from({ length: FRAME }, (_, n) => Math.sin(n / 6) * level)); };
  say(2, 0.001); say(3, 0.3); say(2, 0.001); say(0.2, 0.3); say(2, 0.001); say(60, 0.3);
  listener.end();
  expect(parts[0].at).toBeCloseTo(1.7, 1);
  expect(parts[0].samples.length / 16_000).toBeCloseTo(3.5, 1);
  expect(parts[1].at).toBeCloseTo(8.9, 1); // the cough at 7 s is no speech
  expect(parts.slice(1)).toHaveLength(3); // a minute in pieces that the model can hear
  expect(parts.every((p) => p.samples.length <= 25 * 16_000)).toBe(true);
});

test('only the call of an interview can be recorded, and what was said arrives in LedgerAI', async () => {
  test.setTimeout(90_000);
  const folder = mkdtempSync(path.join(tmpdir(), 'recorder-'));
  const extension = path.join(folder, 'extension');
  execFileSync('unzip', ['-q', ZIP, '-d', extension]);
  const manifest = JSON.parse(readFileSync(path.join(extension, 'manifest.json'), 'utf8'));
  manifest.content_scripts[0].matches = ['http://127.0.0.1/*'];
  writeFileSync(path.join(extension, 'manifest.json'), JSON.stringify(manifest));
  writeFileSync(path.join(extension, 'writer.js'), 'self.onmessage = ({ data }) => self.postMessage({ id: data.id, text: `Heard in ${data.language}.` });');
  const id = [...createHash('sha256').update(extension).digest('hex').slice(0, 32)].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
  // The microphone was allowed before.
  mkdirSync(path.join(folder, 'profile/Default'), { recursive: true });
  writeFileSync(path.join(folder, 'profile/Default/Preferences'), JSON.stringify({ profile: { content_settings: { exceptions: { media_stream_mic: { [`chrome-extension://${id}/,*`]: { setting: 1 } } } } } }));
  writeFileSync(path.join(folder, 'own.wav'), beeps(60, [[0, 1.5], [6, 60]]));

  const context = await chromium.launchPersistentContext(path.join(folder, 'profile'), {
    channel: 'chromium', baseURL: `http://127.0.0.1:${WEB_PORT}`, ignoreDefaultArgs: ['--mute-audio'], viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`, '--enable-unsafe-extension-debugging', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${folder}/own.wav`, '--autoplay-policy=no-user-gesture-required'],
  });
  try {
    const background = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    await context.route('https://meet.google.com/**', (route) => (route.request().url().endsWith('.wav')
      ? route.fulfill({ contentType: 'audio/wav', body: beeps(3, [[0, 2]]) })
      : route.fulfill({ contentType: 'text/html', body: '<h1>Call</h1><button data-is-muted="false">Microphone</button><audio src="/voice.wav"></audio>' })));
    const page = await context.newPage();
    await signIn(page, MEET);
    const code = `abc-defg-${Array.from({ length: 3 }, () => String.fromCharCode(97 + Math.random() * 26)).join('')}`;
    const { interview } = await api(page, '/interviews', { candidateName: 'Ravi Recorded', role: 'Designer', scheduledAt: new Date(Date.now() + 600_000).toISOString(), meetingUrl: `https://meet.google.com/${code}` });
    await page.goto(`/dashboard/meet?interview=${interview._id}`);
    await expect.poll(() => background.evaluate(async (c) => (await chrome.storage.local.get('interviews')).interviews?.some((i) => i.code === c), code)).toBe(true);

    const call = await context.newPage();
    const browser = await context.browser().newBrowserCDPSession();
    /** Presses the extension's button in the call, and shows its popup in a tab, where a test can reach it. */
    const press = async () => {
      await call.bringToFront();
      const { targetInfos } = await browser.send('Target.getTargets', { filter: [{ type: 'tab' }] });
      await browser.send('Extensions.triggerAction', { id, targetId: targetInfos.find((t) => t.url.includes('meet.google.com')).targetId });
      const [tab] = await background.evaluate(() => chrome.tabs.query({ url: 'https://meet.google.com/*' }));
      const popup = await context.newPage();
      await popup.addInitScript((t) => { chrome.tabs.query = async () => [t]; }, tab);
      await popup.goto(`chrome-extension://${id}/popup.html`);
      return popup;
    };

    await call.goto('https://meet.google.com/zzz-zzzz-zzz');
    let popup = await press();
    await expect(popup.getByRole('heading')).toHaveText('This call cannot be recorded');
    await expect(popup.getByRole('button', { name: 'Start recording' })).toHaveCount(0);
    // Not even when something asks the background for it directly.
    const refused = await popup.evaluate(async () => { const [t] = await chrome.tabs.query({}); return chrome.runtime.sendMessage({ to: 'background', type: 'start', tabId: t.id, language: 'en' }); });
    expect(refused.error).toContain('does not belong to an interview');
    await popup.close();

    await call.goto(`https://meet.google.com/${code}`);
    popup = await press();
    await expect(popup.getByRole('heading')).toHaveText('Interview with Ravi Recorded');
    await expect(popup.getByText('Ask first.')).toBeVisible();
    await expect(popup.getByRole('button', { name: 'Start recording' })).toBeDisabled();
    expect(await unreadable(popup)).toEqual([]);
    await popup.getByLabel('Spoken language').selectOption('hi');
    await popup.getByRole('checkbox').check();
    await popup.getByRole('button', { name: 'Start recording' }).click();
    await expect(popup.getByRole('heading')).toContainText('Recording');
    expect(await unreadable(popup)).toEqual([]);
    await popup.close();

    await call.waitForTimeout(2500);
    await call.evaluate(() => { document.querySelector('button').dataset.isMuted = 'true'; }); // from here on the own voice is private
    await call.evaluate(() => document.querySelector('audio').play());
    await call.waitForTimeout(6000);
    await page.bringToFront();
    await expect(page.getByText('Recording', { exact: false }).first()).toBeVisible();
    await call.goto('about:blank'); // leaving the call ends the recording

    await expect(page.getByText('The transcript of the interview with Ravi Recorded is saved.')).toBeVisible({ timeout: 30_000 });
    const { transcript } = await api(page, `/interviews/${interview._id}/transcript`, undefined, 'get');
    expect(transcript.lines.map((l) => [l.who, l.text])).toEqual([['you', 'Heard in hi.'], ['them', 'Heard in hi.']]);
    expect(transcript.fileName).toMatch(/^Interview Ravi Recorded .*\.(webm|mp4)$/);
    const files = await background.evaluate(async () => (await chrome.downloads.search({})).map((f) => [f.state, f.fileSize > 0]));
    expect(files).toEqual([['complete', true], ['complete', true]]);
    // Nothing is left behind, and nothing runs any more.
    await expect.poll(() => background.evaluate(async () => [(await chrome.storage.local.get('done')).done.length, await chrome.offscreen.hasDocument()])).toEqual([0, false]);
  } finally {
    await context.close();
    rmSync(folder, { recursive: true, force: true });
  }
});
