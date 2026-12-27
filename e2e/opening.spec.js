// The animation between signing in and the dashboard.
import { expect, test } from '@playwright/test';
import { API_URL, FILLED, signIn } from './helpers.js';

const opening = (page) => page.locator('.opening');
/** How long the animation is there, from now on. */
const lasts = async (page) => {
  await expect(opening(page)).toBeVisible();
  const start = Date.now();
  await expect(opening(page)).toHaveCount(0, { timeout: 25_000 });
  return Date.now() - start;
};

test('it shows for at least 3 seconds, on the paper, and the pages behind it are complete', async ({ page }) => {
  await signIn(page, FILLED, { watch: true });
  await expect(page.getByRole('status').filter({ hasText: 'Welcome back' })).toBeVisible();
  // A sticker: its corner is see-through, its middle is not.
  await expect.poll(() => opening(page).locator('canvas').evaluate((c) => {
    const alpha = (x, y) => c.getContext('2d').getImageData(x, y, 1, 1).data[3];
    const row = Array.from({ length: 40 }, (_, i) => alpha(Math.floor((c.width * i) / 40), Math.floor(c.height / 2)));
    return [alpha(2, 2), Math.max(...row)];
  })).toEqual([0, 255]);
  expect(await opening(page).evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('cream-wall');
  const time = await lasts(page);
  expect(time).toBeGreaterThan(1500); // it was there for a while before the clock started
  expect(time).toBeLessThan(12_000);
  await expect(page.locator('.dashboard-viewport .ui-skeleton')).toHaveCount(0);
  // The next page has its list already.
  await page.evaluate(() => { window.bones = 0; new MutationObserver(() => { window.bones += document.querySelectorAll('.dashboard-viewport .ui-skeleton').length; }).observe(document.body, { childList: true, subtree: true }); });
  await page.getByRole('link', { name: 'Time', exact: true }).first().click();
  await page.getByRole('link', { name: 'Projects', exact: true }).click();
  await expect(page.locator('main').getByRole('heading', { name: 'Projects', level: 1 })).toBeVisible();
  expect(await page.evaluate(() => window.bones)).toBe(0);
});

test('it waits for a slow server and says so, up to 20 seconds, and a reload does not show it', async ({ page }) => {
  test.setTimeout(60_000);
  await page.route(`${API_URL}/api/meetings*`, () => {}); // never answered
  await signIn(page, FILLED, { watch: true });
  const words = opening(page).getByRole('status');
  for (const text of ['Getting your meetings and projects…', 'Getting your candidates and emails…', 'Wait a little longer while we get everything ready…', 'Almost there. Thank you for waiting…']) {
    await expect(words).toContainText(text, { timeout: 8000 });
  }
  await lasts(page); // it goes in the end
  await page.unroute(`${API_URL}/api/meetings*`);
  await page.reload();
  await expect(page.locator('main.dashboard-viewport')).toBeVisible();
  await expect(opening(page)).toHaveCount(0);
});

test('nothing ends it early, and the keyboard cannot reach the pages behind it', async ({ page }) => {
  await signIn(page, FILLED, { watch: true });
  await expect(opening(page).getByRole('button')).toHaveCount(0);
  await page.mouse.click(40, 300);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Tab');
  await page.waitForTimeout(600); // the fade takes 250 ms
  await expect(opening(page)).toBeVisible();
  expect(await page.evaluate(() => document.activeElement?.closest('.frame, main')?.tagName)).toBeUndefined();
  await lasts(page);
});

test('a new account is welcomed, and with less motion there are only the words', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  // The account of the test was made long ago; here it was made just now.
  const young = async (route) => {
    const answer = await route.fetch();
    const body = await answer.json();
    if (body.user) body.user.created_at = new Date().toISOString();
    await route.fulfill({ response: answer, json: body });
  };
  await page.route('**/auth/v1/token*', young);
  await page.route(`${API_URL}/api/meetings*`, async (route) => { await new Promise((r) => { setTimeout(r, 3000); }); await route.continue(); });
  await signIn(page, FILLED, { watch: true });
  await expect(opening(page)).toContainText('Welcome to LedgerAI');
  await expect(opening(page)).toContainText('Setting up your dashboard…');
  await expect(opening(page).locator('canvas')).toHaveCount(0);
  await lasts(page);
  await context.close();
});
