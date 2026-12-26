// The front page: there before any script, true, light, and never in the way of somebody who is signed in.
import { test, expect } from '@playwright/test';
import { signIn, unreadable, watchProblems, API_URL, OTHER } from './helpers.js';
import { GRAINS, HALF, R, createSand, width } from '../src/landing/sand.js';

const HEADLINE = 'One ledger for your team’s time and hiring.';
const TITLES = [HEADLINE, 'A one-hour meeting with six people takes six hours.', 'It suggests the project. You decide.', 'From first form to hired.',
  'One message, made personal.', 'Hear the bell before the hours run out.', 'Private applications. Not even we can read them.', 'Built by us.', 'Start with this week’s meetings.'];
const titles = (page) => page.locator('h1, h2').allTextContents();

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
  test('every title and a picture of the notebook are there', async ({ page }) => {
    await page.goto('/');
    expect(await titles(page)).toEqual(TITLES);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.getByRole('img', { name: /^A black notebook/ })).toBeVisible();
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

/** Scrolls slowly enough for the page to follow, like a person. */
const scrollTo = (page, windows) => page.evaluate((y) => window.scrollTo(0, y * window.innerHeight), windows);

test('a private message is locked with the real encryption, we cannot read it, and the recruiter can', async ({ page }) => {
  const sent = [];
  await page.goto('/');
  page.on('request', (r) => { if (r.method() !== 'GET') sent.push(r.url()); });
  const box = page.getByLabel('Your message');
  await box.scrollIntoViewIfNeeded();
  const letter = page.locator('.landing-secret p');
  const step = (name) => page.getByRole('button', { name });
  await expect(step('We open it')).toBeEnabled();
  await box.fill('Hello from Ada');
  await expect(letter).toHaveText('Hello from Ada');
  await step('We open it').click();
  await expect(letter).toHaveText(/^[A-Za-z0-9+/]{40,100}=*$/); // as long as the message is
  await expect(async () => expect(atob(await letter.innerText())).not.toContain('Hello')).toPass(); // once all signs have changed
  await expect(page.getByText('We opened it. We still can’t read it.')).toBeVisible();
  await step('The recruiter opens it').click();
  await expect(letter).toHaveText('Hello from Ada');
  expect(sent).toEqual([]);
});

test('the pages of the notebook turn while scrolling, and what is on them works', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const top = await page.locator('.landing-note').evaluate((el) => el.offsetTop / window.innerHeight);
  await scrollTo(page, top + 0.2);
  await page.getByRole('slider', { name: /People in the meeting/ }).fill('10');
  await expect(page.locator('.landing-rows tfoot td')).toHaveText('19 h'); // 3 + 6 + 10
  await expect(page.locator('.landing-page-right').nth(2)).toHaveCSS('opacity', '0');

  await scrollTo(page, top + 1.6);
  await expect(page.locator('.landing-page-right').nth(0)).toHaveCSS('opacity', '0'); // turned
  await page.getByRole('button', { name: 'Accept' }).click();
  await expect(page.locator('.landing-projects li').first()).toHaveText('Shop27 h');

  await scrollTo(page, top + 2.9);
  await page.getByRole('button', { name: 'Hired', exact: true }).click();
  await expect(page.locator('.landing-hired')).toBeVisible();

  // With the keyboard: going back to the slider turns the pages back.
  await page.getByRole('slider').focus();
  await expect(page.locator('.landing-page-right').nth(0)).toHaveCSS('opacity', '1');
  await expect(page.getByRole('slider')).toBeInViewport();
});

test('the hourglass counts the hours, rings at 80% and starts again', async ({ page }) => {
  await page.goto('/');
  await page.locator('.landing-sand').scrollIntoViewIfNeeded();
  const used = page.locator('.landing-used');
  const add = page.getByRole('button', { name: 'Add a meeting' });
  await add.click();
  for (let i = 0; i < 10 && !/^(5\d|60) /.test(await used.innerText()); i += 1) await add.click();
  await expect(page.getByText(/^(More than 80% is used|The budget is used up)/)).toBeVisible();
  while (await add.isVisible()) await add.click();
  await expect(used).toHaveText('60 of 60 hours used');
  await page.getByRole('button', { name: 'Start a new month' }).click();
  await expect(used).toHaveText('0 of 60 hours used');
});

test('every grain of sand stays in the glass and as many fall as hours are used', () => {
  const sand = createSand();
  const run = (steps, turn) => { for (let i = 0; i < steps; i += 1) sand.move(turn); };
  const below = () => sand.grains.filter((g) => g.y > 0).length;
  const inside = () => sand.grains.every((g) => Math.abs(g.y) <= HALF - R + 0.01 && Math.abs(g.x) <= width(g.y) + 1);
  run(300);
  expect(below()).toBe(0);
  sand.pour(28); run(800);
  expect(below()).toBe(28);
  expect(inside()).toBe(true);
  sand.pour(32); run(900);
  expect(below()).toBe(GRAINS);
  for (let turn = 0; turn < Math.PI; turn += 0.02) sand.move(turn);
  sand.turned(); run(300);
  expect(below()).toBe(0);
  expect(inside()).toBe(true);
});

test('everything that moves by itself can be stopped', async ({ page }) => {
  await page.goto('/');
  await page.locator('.landing-letters').scrollIntoViewIfNeeded();
  const desk = page.locator('.landing-desk');
  await expect(desk).toHaveAttribute('data-step', '1');
  await page.getByRole('button', { name: 'Pause the moving pictures' }).click();
  const step = await desk.getAttribute('data-step');
  await page.waitForTimeout(3_500); // longer than any of its steps
  await expect(desk).toHaveAttribute('data-step', step);
  await page.getByRole('button', { name: 'Play the moving pictures' }).click();
  await expect(desk).not.toHaveAttribute('data-step', step);
});

test.describe('with less motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('every scene is finished and still, and no 3D is loaded', async ({ page }) => {
    const code = [];
    page.on('request', (r) => { if (/book3d/.test(r.url())) code.push(r.url()); });
    await page.goto('/');
    await expect(page.getByRole('img', { name: /^A black notebook/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pause the moving pictures' })).toBeHidden();
    await page.locator('.landing-letters').scrollIntoViewIfNeeded();
    await expect(page.locator('.landing-letter').first()).toContainText('Hello Noor');
    await expect(page.locator('.landing-rows tfoot td')).toHaveText('15 h');
    await expect(page.locator('.landing-hired')).toBeVisible();
    await page.waitForTimeout(1_500);
    await expect(page.locator('.landing-desk')).toHaveAttribute('data-step', 'rest');
    expect(code).toEqual([]);
  });
});

test('the 3D notebook comes after the words, and a picture takes its place without 3D', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.landing-open')).toHaveAttribute('data-alive', 'true');
  await expect(page.getByRole('img', { name: /^A black notebook/ })).toBeHidden();
  await page.addInitScript(() => { const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function get(kind, ...rest) { return /webgl/.test(kind) ? null : real.call(this, kind, ...rest); }; });
  await page.goto('/privacy'); // a new page, so that the script above runs
  await page.goto('/');
  await expect(page.getByRole('img', { name: /^A black notebook/ })).toBeVisible();
});

test('the people who built it are there, and all pictures are light', async ({ page }) => {
  let bytes = 0;
  page.on('response', async (r) => { if (r.request().resourceType() === 'image') bytes += Number(r.headers()['content-length'] || (await r.body()).length); });
  await page.goto('/');
  const faces = page.locator('.landing-faces img');
  await faces.first().scrollIntoViewIfNeeded();
  await expect(faces).toHaveCount(5);
  for (const face of await faces.all()) await expect.poll(() => face.evaluate((img) => img.naturalWidth)).toBe(200);
  expect(bytes).toBeGreaterThan(10_000);
  expect(bytes).toBeLessThan(200_000);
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
