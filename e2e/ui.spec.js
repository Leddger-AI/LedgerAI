// The shared parts in src/ui, on the development page that shows them all, and
// the Files page, the first one built only from them.
import { createRequire } from 'node:module';
import { test, expect } from '@playwright/test';
import { signIn, watchProblems, API_URL, FILES } from './helpers.js';

const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const barriers = async (page) => {
  if (!await page.evaluate(() => Boolean(window.axe))) await page.addScriptTag({ path: AXE });
  return page.evaluate(async () => (await window.axe.run(document, {
    runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'], resultTypes: ['violations'],
  })).violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')}`)));
};
const button = (page, name) => page.getByRole('button', { name, exact: true });

test.describe('shared parts', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/dev/ui');
    await expect(page.getByRole('heading', { level: 1, name: 'Shared parts' })).toBeVisible();
  });

  test('every part, in every state, can be read and used by everyone', async ({ page }) => {
    const problems = watchProblems(page);
    expect(await barriers(page), 'page').toEqual([]);
    for (const [name, title] of [['Open dialog', 'Delete this row?'], ['Open panel', 'Row details']]) {
      await button(page, name).click();
      await expect(page.getByRole('dialog', { name: title })).toBeVisible();
      expect(await barriers(page), name).toEqual([]);
      await page.keyboard.press('Escape');
    }
    await button(page, 'Show undo').click();
    await button(page, 'Show error').click();
    expect(await barriers(page), 'messages').toEqual([]);
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${width}px`).toBeLessThanOrEqual(1);
    }
    expect(problems).toEqual([]);
  });

  test('a dialog keeps focus inside, closes with Escape, and gives focus back', async ({ page }) => {
    await button(page, 'Open dialog').focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Delete this row?' });
    await expect(button(page, 'Keep row')).toBeFocused(); // never the destructive one
    await page.keyboard.press('Tab');
    await expect(button(page, 'Delete row')).toBeFocused();
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      // Between rounds the browser's own buttons get focus, and the page has none.
      expect(await page.evaluate(() => document.activeElement === document.body || Boolean(document.activeElement.closest('dialog')))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(button(page, 'Open dialog')).toBeFocused();

    await page.keyboard.press('Enter');
    await dialog.getByRole('heading').click();
    await expect(dialog).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(dialog).toHaveCount(0);
  });

  test('a dialog cannot be closed while its action is running', async ({ page }) => {
    await button(page, 'Open busy dialog').click();
    const dialog = page.getByRole('dialog');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.mouse.click(5, 5);
    await dialog.getByRole('button', { name: 'Delete row' }).click({ force: true });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('alert')).toHaveText('An error is shown here.');
  });

  test('tabs and switches work by keyboard', async ({ page }) => {
    await page.getByRole('tab', { name: 'Tab one' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Tab two' })).toBeFocused();
    await expect(page.getByRole('tabpanel')).toHaveText('Content two');
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Tab one', selected: true })).toBeFocused();
    const summary = page.getByRole('switch', { name: 'Weekly summary' });
    await summary.focus();
    await page.keyboard.press('Space');
    await expect(summary).toHaveAttribute('aria-checked', 'false');
  });

  test('messages go away by themselves, except errors, and can be undone', async ({ page }) => {
    await page.clock.install();
    await button(page, 'Show message').click();
    await button(page, 'Show error').click();
    await button(page, 'Show undo').click();
    await page.mouse.move(5, 5);
    await page.clock.runFor(7000);
    await expect(page.getByText('Saved.')).toHaveCount(0);
    await button(page, 'Undo').click();
    await expect(page.getByText('Row is back.')).toBeVisible();
    await page.mouse.move(5, 5);
    await page.clock.runFor(60_000);
    await expect(page.getByText('Row is back.')).toHaveCount(0);
    await expect(page.locator('[aria-live=assertive]').getByText('Could not save. Try again.')).toBeVisible();
    await button(page, 'Dismiss').click();
    await expect(page.getByText('Could not save. Try again.')).toHaveCount(0);
  });
});

test('Files: list, search, sort, delete, and room left', async ({ page }) => {
  const problems = watchProblems(page);
  const signedIn = page.waitForResponse((r) => r.url().includes('/token'));
  await signIn(page, FILES);
  const headers = { Authorization: `Bearer ${(await (await signedIn).json()).access_token}` };
  const main = page.locator('main.dashboard-viewport');
  await page.goto('/dashboard/files');
  await expect(main.getByRole('heading', { level: 1, name: 'Files' })).toBeVisible();
  await expect(main.getByText('No files yet')).toBeVisible();
  await expect(main.getByRole('link', { name: 'New file' })).toHaveCount(1);

  const save = async (name, celldata) => {
    const res = await page.request.post(`${API_URL}/api/spreadsheets`, { headers, data: { name, sheets: [{ name: 'Sheet1', row: 84, column: 60, celldata }] } });
    expect(res.ok()).toBe(true);
  };
  await save('Blank', []);
  await save('Applicants', [{ r: 0, c: 0, v: { v: 'Name', m: 'Name' } }, { r: 1, c: 1, v: { v: 'x', m: 'x' } }]);
  for (let i = 1; i <= 17; i++) await save(`Roster ${i}`, [{ r: 0, c: 0, v: { v: i, m: String(i) } }]);
  await page.reload();
  await expect(main.getByText('19 of 20 spreadsheets saved')).toBeVisible();
  await expect(main.getByText('Room for 1 more')).toBeVisible();
  const row = (name) => main.getByRole('row').filter({ has: page.getByRole('link', { name, exact: true }) });
  await expect(row('Applicants')).toContainText('2 rows × 2 columns');
  await expect(row('Blank')).toContainText('Blank');
  await page.addStyleTag({ content: '* { animation: none !important; transition: none !important; }' });
  expect(await barriers(page)).toEqual([]);

  await main.getByLabel('Sort files').selectOption('name');
  await expect(main.getByRole('rowheader').first()).toHaveText('Applicants');
  await main.getByLabel('Search files').fill('nothing like this');
  await expect(main.getByText('No file is called "nothing like this"')).toBeVisible();
  await button(page, 'Clear search').click();

  // Refused by the server: the file stays, and the dialog says so.
  const url = /\/api\/spreadsheets\/[0-9a-f]{24}$/;
  await page.route(url, (route) => (route.request().method() === 'DELETE' ? route.fulfill({ status: 500, json: { error: 'no' } }) : route.fallback()));
  await button(page, 'Delete Applicants').click();
  const dialog = page.getByRole('dialog', { name: 'Delete this file?' });
  await expect(button(page, 'Keep file')).toBeFocused();
  await button(page, 'Delete file').click();
  await expect(dialog.getByRole('alert')).toHaveText('The file was not deleted. Try again.');
  await page.unroute(url);
  await button(page, 'Delete file').click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('[aria-live=polite]').getByText('Deleted "Applicants".')).toBeVisible();
  await expect(main.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(row('Applicants')).toHaveCount(0);
  const left = await (await page.request.get(`${API_URL}/api/spreadsheets/metadata`, { headers })).json();
  expect(left.count).toBe(18);

  const download = page.waitForEvent('download');
  await button(page, 'Download Roster 1').click();
  expect((await download).suggestedFilename()).toBe('Roster 1.xlsx');

  for (const width of [768, 375]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await main.evaluate((el) => el.scrollWidth - el.clientWidth), `${width}px`).toBeLessThanOrEqual(1);
    expect(await main.locator('.ui-table-wrap').evaluate((el) => el.scrollWidth - el.clientWidth), `the last buttons are not cut off at ${width}px`).toBeLessThanOrEqual(1);
    await expect(button(page, 'Delete Roster 1')).toBeVisible();
  }
  expect(problems.filter((p) => !p.startsWith('api 500: DELETE'))).toEqual([]);
});

test('Files: a failed load says so and can be tried again', async ({ page }) => {
  await signIn(page, FILES);
  let fail = true;
  await page.route(`${API_URL}/api/spreadsheets/metadata`, (route) => (fail ? route.fulfill({ status: 500, json: {} }) : route.fallback()));
  await page.goto('/dashboard/files');
  await expect(page.getByRole('alert').getByText('Your files could not be loaded')).toBeVisible();
  fail = false;
  await button(page, 'Try again').click();
  await expect(page.getByText(/spreadsheets saved|No files yet/).first()).toBeVisible();
  await expect(page.getByText('Your files could not be loaded')).toHaveCount(0);
});
