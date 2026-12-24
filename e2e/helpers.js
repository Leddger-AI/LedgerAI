import { createRequire } from 'node:module';
import { expect } from '@playwright/test';
import { API_PORT } from './ports.mjs';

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
export const HIRING = { email: 'hiring@e2e.test', password: 'hiring-pass' };

/** An open form of the person signed in on `page`: { id, answer(data) }. */
export async function openForm(page, title, templateType = 'student', toggles = { fullName: true, collegeEmail: true, github: true }) {
  const { draftId: id } = await api(page, '/drafts', { title, templateType, config: { toggles } });
  await api(page, `/drafts/${id}/activate`, { expiresAt: new Date(Date.now() + 86_400_000).toISOString() }, 'put');
  return { id, answer: (submittedData) => api(page, `/forms/${id}/submit`, { submittedData }) };
}

export async function signIn(page, user = OWNER) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Password').fill(user.password);
  await page.getByRole('button', { name: 'Sign In with Email' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.locator('main.dashboard-viewport')).toBeVisible();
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

// WCAG 2.1 A and AA with axe-core: contrast, names, labels, roles. The
// spreadsheet is another project's component and draws on a canvas.
const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
export async function unreadable(page) {
  await page.addScriptTag({ path: AXE });
  return page.evaluate(async () => {
    const { violations } = await window.axe.run({ exclude: [['.fortune-container']] }, {
      runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'], resultTypes: ['violations'],
      // Experimental, and wrong for controls that wrap a picture of a form field.
      rules: { 'label-content-name-mismatch': { enabled: false } },
    });
    return violations.flatMap(({ id, nodes }) => nodes.map(({ target }) => `${id}: ${target.join(' ')}`));
  });
}
