import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect } from '@playwright/test';
import { API_PORT, MAIL_PORT, SMTP_PORT } from './ports.mjs';

export const API_URL = `http://127.0.0.1:${API_PORT}`;
export const OWNER = { email: 'owner@e2e.test', password: 'owner-pass' };
export const OTHER = { email: 'other@e2e.test', password: 'other-pass' };
export const PAGES = { email: 'pages@e2e.test', password: 'pages-pass' };
export const FILLED = { email: 'filled@e2e.test', password: 'filled-pass' };
export const FILES = { email: 'files@e2e.test', password: 'files-pass' };
export const FRAME = { email: 'frame@e2e.test', password: 'frame-pass' };
export const TODAY = { email: 'today@e2e.test', password: 'today-pass' };
export const TIME = { email: 'time@e2e.test', password: 'time-pass' };
export const FORMS = { email: 'forms@e2e.test', password: 'forms-pass' };
export const EMAIL = { email: 'email@e2e.test', password: 'email-pass' };
export const INSIGHTS = { email: 'insights@e2e.test', password: 'insights-pass' };
export const KNOWLEDGE = { email: 'knowledge@e2e.test', password: 'knowledge-pass' };
export const SETTINGS = { email: 'settings@e2e.test', password: 'settings-pass' };
export const LEAVING = { email: 'leaving@e2e.test', password: 'leaving-pass' };
export const RECRUITER = { email: 'recruiter@e2e.test', password: 'recruiter-pass' };
export const APPLICANT = { email: 'applicant@e2e.test', password: 'applicant-pass' };
export const IMPORTER = { email: 'importer@e2e.test', password: 'importer-pass' };
export const HIRING = { email: 'hiring@e2e.test', password: 'hiring-pass' };
export const KEYS = { email: 'keys@e2e.test', password: 'keys-pass' };
export const SPEED = { email: 'speed@e2e.test', password: 'speed-pass' };
export const MEET = { email: 'meet@e2e.test', password: 'meet-pass' };
export const EXAMPLES = { email: 'examples@e2e.test', password: 'examples-pass' };

/** An open form of the person signed in on `page`: { id, answer(data) }. */
export async function openForm(page, title, templateType = 'student', toggles = { fullName: true, collegeEmail: true, github: true }) {
  const { draftId: id } = await api(page, '/drafts', { title, templateType, config: { toggles } });
  await api(page, `/drafts/${id}/activate`, { expiresAt: new Date(Date.now() + 86_400_000).toISOString() }, 'put');
  return { id, answer: (submittedData) => api(page, `/forms/${id}/submit`, { submittedData }) };
}

/** Connects the stand-in mail server as a sender of the person signed in on `page`. */
export const addSender = (page, email = 'sender@e2e.test') => api(page, '/email/accounts', { email, authMethod: 'app_password', appPassword: 'e2e', smtpHost: '127.0.0.1', smtpPort: SMTP_PORT });

/** What the mail server really got for an address: [{ headers, subject, html }]. */
export async function mailbox(address) {
  const raws = await (await fetch(`http://127.0.0.1:${MAIL_PORT}/?to=${encodeURIComponent(address)}`)).json();
  const words = (text) => text.replace(/\?=\s+=\?/g, '?==?').replace(/=\?utf-8\?([bq])\?(.*?)\?=/gi, (_, kind, data) => (kind.toLowerCase() === 'b' ? Buffer.from(data, 'base64').toString() : quoted(data.replace(/_/g, ' '))));
  return raws.map((raw) => {
    const [head, ...body] = raw.split('\r\n\r\n');
    const headers = Object.fromEntries(head.replace(/\r\n[ \t]+/g, ' ').split('\r\n').map((l) => [l.slice(0, l.indexOf(':')).toLowerCase(), words(l.slice(l.indexOf(':') + 2))]));
    const text = body.join('\r\n\r\n');
    const html = { 'quoted-printable': quoted, base64: (t) => Buffer.from(t, 'base64').toString() }[headers['content-transfer-encoding']]?.(text) ?? text;
    return { headers, subject: headers.subject, html: html.trim() };
  });
}
const quoted = (text) => Buffer.from(text.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16))), 'latin1').toString();

/** `watch` shows the animation after signing in, which takes at least 3 seconds. Without it the page asks for less motion until the dashboard is there. */
export async function signIn(page, user = OWNER, { watch } = {}) {
  await page.goto('/login');
  const calm = await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (!watch) await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill(user.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.locator('main.dashboard-viewport')).toBeVisible();
  if (!watch) { await expect(page.locator('.opening')).toHaveCount(0, { timeout: 25_000 }); if (!calm) await page.emulateMedia({ reducedMotion: 'no-preference' }); }
}

/** Collects crashes, console errors and failed API calls while a page is used. */
export function watchProblems(page) {
  const problems = [];
  page.on('pageerror', (e) => problems.push(`crash: ${e.message}`));
  page.on('console', (m) => {
    // Third-party hosts (GitHub) may be unreachable in CI;
    // failures of our own API are reported by the response listener below.
    if (m.type() === 'error' && !/Failed to load resource|net::ERR/i.test(m.text())) {
      problems.push(`console: ${m.text().slice(0, 300)}`);
    }
  });
  page.on('request', (r) => {
    // Fonts come from our own site, so visitors are not reported to Google.
    if (/fonts\.(googleapis|gstatic)\.com/.test(r.url())) problems.push(`outside font: ${r.url()}`);
  });
  page.on('response', (r) => {
    if (r.url().startsWith(API_URL) && r.status() >= 400) {
      problems.push(`api ${r.status()}: ${r.request().method()} ${r.url().replace(API_URL, '')}`);
    }
  });
  return problems;
}

/** Calls the API as the person signed in on `page`. */
export const api = async (page, path, data, method = 'post') => {
  const token = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.endsWith('-auth-token'));
    return JSON.parse(localStorage.getItem(key)).access_token;
  });
  const res = await page.request[method](`${API_URL}/api${path}`, { headers: { Authorization: `Bearer ${token}` }, data });
  expect(res.ok(), path).toBe(true);
  return res.json();
};

// WCAG 2.2 A and AA with axe-core: contrast, names, labels, roles, room to tap. The
// spreadsheet is another project's component and draws on a canvas.
const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
/** Not as a script on the page: the site's own policy blocks those, as it should. */
export const addAxe = (page) => page.evaluate(AXE);
export async function unreadable(page) {
  await addAxe(page);
  return page.evaluate(async () => {
    // Contrast is only checked on a plain colour: without the grain, the wall is its average colour.
    document.documentElement.style.setProperty('--wall', 'var(--paper)');
    // A text that is just fading in (0.2 s) is pale for that moment; what counts is how it stays.
    await Promise.race([Promise.allSettled(document.getAnimations().map((a) => a.finished)), new Promise((done) => { setTimeout(done, 1000); })]);
    const { violations } = await window.axe.run({ exclude: [['.fortune-container']] }, {
      runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'], resultTypes: ['violations'],
      // Experimental, and wrong for controls that wrap a picture of a form field.
      rules: { 'label-content-name-mismatch': { enabled: false } },
    });
    return violations.flatMap(({ id, nodes }) => nodes.map(({ target }) => `${id}: ${target.join(' ')}`));
  });
}
