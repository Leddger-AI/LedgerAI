// The animation between signing in and the dashboard.
import { expect, test } from '@playwright/test';
import { API_URL, FILLED, signIn } from './helpers.js';

const opening = (page) => page.locator('.opening');
/** How long the animation is there, from now on. */
const lasts = async (page) => {
  await expect(opening(page)).toBeVisible();
  const start = Date.now();
  await expect(opening(page)).toHaveCount(0, { timeout: 9000 });
  return Date.now() - start;
};

test('it shows for 3 to 5 seconds, on the paper, and the pages behind it are complete', async ({ page }) => {
  await signIn(page, FILLED, { watch: true });
  await expect(page.getByRole('status').filter({ hasText: 'Setting things up for you' })).toBeVisible();
  // A sticker: its corner is see-through, its middle is not.
  await expect.poll(() => opening(page).locator('canvas').evaluate((c) => {
    const alpha = (x, y) => c.getContext('2d').getImageData(x, y, 1, 1).data[3];
    const row = Array.from({ length: 40 }, (_, i) => alpha(Math.floor((c.width * i) / 40), Math.floor(c.height / 2)));
    return [alpha(2, 2), Math.max(...row)];
  })).toEqual([0, 255]);
  expect(await opening(page).evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('cream-wall');
  const time = await lasts(page);
  expect(time).toBeGreaterThan(1500); // it was there for a while before the clock started
  expect(time).toBeLessThan(6000);
  await expect(page.locator('.dashboard-viewport .ui-skeleton')).toHaveCount(0);
  // The next page has its list already.
  await page.evaluate(() => { window.bones = 0; new MutationObserver(() => { window.bones += document.querySelectorAll('.dashboard-viewport .ui-skeleton').length; }).observe(document.body, { childList: true, subtree: true }); });
  await page.getByRole('link', { name: 'Time', exact: true }).first().click();
  await page.getByRole('link', { name: 'Projects', exact: true }).click();
  await expect(page.locator('main').getByRole('heading', { name: 'Projects', level: 1 })).toBeVisible();
  expect(await page.evaluate(() => window.bones)).toBe(0);
});

test('a server that does not answer cannot hold it, and a reload does not show it', async ({ page }) => {
  await page.route(`${API_URL}/api/meetings*`, () => {}); // never answered
  await signIn(page, FILLED, { watch: true });
  expect(await lasts(page)).toBeLessThan(6500);
  await page.unroute(`${API_URL}/api/meetings*`);
  await page.reload();
  await expect(page.locator('main.dashboard-viewport')).toBeVisible();
  await expect(opening(page)).toHaveCount(0);
});

test('Skip ends it, and who wants less motion never sees it', async ({ page, browser }) => {
  await signIn(page, FILLED, { watch: true });
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(opening(page)).toHaveCount(0, { timeout: 1500 });
  const calm = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await calm.addInitScript(() => new MutationObserver(() => { if (document.querySelector('.opening')) window.seen = true; }).observe(document, { childList: true, subtree: true }));
  await signIn(calm, FILLED, { watch: true });
  await calm.waitForTimeout(500);
  expect(await calm.evaluate(() => window.seen)).toBeUndefined();
  await calm.context().close();
});
