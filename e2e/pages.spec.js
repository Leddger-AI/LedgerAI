import { NOT_LIVE, PATH_TAB_MAP } from '../src/dashboardTabs.js';
import { API, expect, test } from './fixtures.js';

test.describe.configure({ mode: 'parallel' }); // these only read

test.describe('every dashboard page opens', () => {
  for (const [path, tab] of Object.entries(PATH_TAB_MAP)) {
    test(`${tab} (${path})`, async ({ page }) => {
      const problems = [];
      page.on('pageerror', error => problems.push(`exception: ${error.message}`));
      page.on('response', res => {
        if (res.url().startsWith(API) && res.status() >= 400 && !NOT_LIVE[tab]) problems.push(`${res.status()} ${res.url()}`);
      });
      await page.goto(path);
      await expect(page.locator('.dashboard-viewport')).toBeVisible({ timeout: 15_000 });
      await page.waitForLoadState('networkidle');
      await expect(page.locator('.dashboard-viewport')).not.toHaveText('');
      const notice = page.getByRole('note', { name: 'Not live yet' });
      await expect(notice).toHaveCount(NOT_LIVE[tab] ? 1 : 0);
      expect(problems).toEqual([]);
    });
  }
});

test('public pages open without signing in', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('requestfailed', request => { if (request.url().includes('127.0.0.1')) console.log(`failed: ${request.url()} ${request.failure().errorText}`); });
  for (const path of ['/', '/login', '/privacy', '/terms']) {
    await page.goto(path);
    await expect(page.locator('#root')).not.toHaveText('');
  }
  await page.goto('/dashboard');
  await expect(page).toHaveURL('/'); // signed out: sent to the landing page
  expect(errors).toEqual([]);
});

test('a page file that does not download is tried again, then explained', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  let failures = 1;
  await page.route(/PrivacyPolicy.*\.js/, route => (failures-- > 0 ? route.abort() : route.continue()));
  await page.goto('/privacy');
  await expect(page.getByRole('heading', { name: /Privacy Policy/ }).first()).toBeVisible();

  await page.evaluate(() => sessionStorage.clear());
  failures = Infinity;
  await page.reload();
  await expect(page.getByRole('heading', { name: 'This page could not be opened' })).toBeVisible();
  await page.waitForTimeout(1000); // it does not keep reloading
  await expect(page.getByRole('alert')).toContainText('did not download');
  failures = 0;
  await page.getByRole('button', { name: 'Reload' }).click();
  await expect(page.getByRole('heading', { name: /Privacy Policy/ }).first()).toBeVisible();
});
