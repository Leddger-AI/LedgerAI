// The front page: there before any script, true, light, and never in the way of somebody who is signed in.
import { test, expect } from '@playwright/test';
import { signIn, unreadable, watchProblems, API_URL, OTHER } from './helpers.js';

const HEADLINE = 'One ledger for your team’s time and hiring.';
const TITLES = [HEADLINE, 'A one-hour meeting with six people takes six hours.', 'Know where the hours go.', 'Follow every candidate.',
  'Write once. Send to each by name.', 'Private applications. Not even we can read them.', 'Read every line.', 'Start with this week’s meetings.'];
const titles = (page) => page.locator('h1, h2').allInnerTexts();

/** Notes in the page itself whether the front page was ever visible. */
const watchFrontPage = (page) => page.addInitScript(() => {
  window.sawFrontPage = false;
  const look = () => {
    const h1 = document.querySelector('.landing h1');
    if (h1 && getComputedStyle(h1).visibility === 'visible') window.sawFrontPage = true;
    requestAnimationFrame(look);
  };
  look();
});

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false });
  test('every title and the first picture are there', async ({ page }) => {
    await page.goto('/');
    expect(await titles(page)).toEqual(TITLES);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.getByRole('img', { name: /^The Time overview/ })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Start free' }).first()).toHaveAttribute('href', '/login?new');
  });
});

test('the app takes over the page that is there instead of drawing it again', async ({ page }) => {
  const problems = watchProblems(page);
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { document.querySelector('h1').firstChild.fromBuild = true; }));
  const awake = page.waitForResponse(`${API_URL}/api/awake`); // sent by the app, so it runs
  await page.goto('/');
  expect((await awake).status()).toBe(204);
  await page.waitForLoadState('networkidle');
  expect(await page.evaluate(() => document.querySelector('h1').firstChild.fromBuild)).toBe(true);
  expect(await titles(page)).toEqual(TITLES);
  expect(problems).toEqual([]);
});

test('somebody who is signed in goes to the dashboard and never sees the front page', async ({ page }) => {
  await signIn(page, OTHER);
  await watchFrontPage(page);
  await page.goto('/');
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.locator('main.dashboard-viewport')).toBeVisible();
  expect(await page.evaluate(() => window.sawFrontPage)).toBe(false);
});

test('it shows again when the session has ended, and after signing out', async ({ page }) => {
  await signIn(page, OTHER);
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.endsWith('-auth-token'));
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), expires_at: 1, refresh_token: 'gone' }));
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: HEADLINE })).toBeVisible({ timeout: 3_000 }); // before the page gives up waiting by itself

  await signIn(page, OTHER);
  await page.goto('/');
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto('/dashboard/settings/security');
  await page.getByRole('button', { name: 'Sign out', exact: true }).last().click();
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(page.getByRole('heading', { name: HEADLINE })).toBeVisible({ timeout: 3_000 });
});

test('its buttons lead to pages that work', async ({ page }) => {
  for (const [link, title] of [['Start free', 'Create an account'], ['Sign in', 'Sign in'], ['Privacy', 'Privacy policy'], ['Terms', /Terms/], ['Apply with a code', /./]]) {
    await page.goto('/');
    await page.getByRole('link', { name: link, exact: true }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(page.locator('.landing')).toHaveCount(0);
  }
});

test('old addresses still lead somewhere', async ({ page }) => {
  await page.goto('/welcome');
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(page.getByRole('heading', { name: HEADLINE })).toBeVisible();
  await page.goto('/security');
  await expect(page.getByRole('heading', { name: /^Private applications/ })).toBeInViewport();
});

test('what is typed is scrambled with the real encryption and goes nowhere', async ({ page }) => {
  const sent = [];
  await page.goto('/');
  page.on('request', (r) => { if (r.method() !== 'GET') sent.push(r.url()); });
  const box = page.getByLabel('On the candidate’s device');
  await box.scrollIntoViewIfNeeded();
  const server = page.locator('.landing-sealed p');
  await expect(server).toHaveText(/^[A-Za-z0-9+/]{100,}=*$/);
  const before = await server.innerText();
  await box.fill('Hello');
  await expect(server).not.toHaveText(before);
  await expect(server).toHaveText(/^[A-Za-z0-9+/]{20,60}=*$/); // as long as the text is
  expect(atob(await server.innerText())).not.toContain('Hello');
  expect(sent).toEqual([]);
});

test('the pictures are light and all arrive', async ({ browser }) => {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport });
    let bytes = 0;
    page.on('response', async (r) => { if (r.request().resourceType() === 'image') bytes += Number(r.headers()['content-length'] || (await r.body()).length); });
    await page.goto('/');
    const pictures = page.locator('.landing-shot img');
    await expect(pictures).toHaveCount(4);
    for (const picture of await pictures.all()) {
      await picture.scrollIntoViewIfNeeded();
      await expect.poll(() => picture.evaluate((img) => img.naturalWidth)).toBeGreaterThan(600);
      // The place kept for it has the right shape, so nothing jumps when it arrives.
      expect(await picture.evaluate((img) => {
        const kept = (matchMedia('(max-width: 800px)').matches && img.parentElement.querySelector('source')) || img;
        return Math.abs(img.naturalWidth / img.naturalHeight - kept.getAttribute('width') / kept.getAttribute('height'));
      })).toBeLessThan(0.01);
      expect((await picture.getAttribute('alt')).length).toBeGreaterThan(20);
    }
    expect(bytes).toBeGreaterThan(50_000);
    expect(bytes).toBeLessThan(300_000);
    await page.close();
  }
});

test('a link to it has a preview, and a form does not borrow it', async ({ page }) => {
  const read = async (path) => (await page.request.get(path)).text();
  const front = await read('/');
  for (const part of ['name="description"', 'property="og:title"', 'property="og:description"', 'property="og:url"', 'rel="canonical"']) expect(front).toContain(part);
  const picture = front.match(/property="og:image" content="https:\/\/[^/]+(\/[^"]+)"/)[1];
  expect((await page.request.get(picture)).headers()['content-type']).toBe('image/jpeg');
  const form = await read('/form/Some.Form/abc');
  expect(form).toContain('<div id="root"></div>');
  expect(form).not.toContain('og:');
});

test('everybody can read and use it', async ({ page }) => {
  for (const width of [1280, 820, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    expect(await unreadable(page), `${width} px`).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${width} px`).toBeLessThanOrEqual(0);
  }
});
