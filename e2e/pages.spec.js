// Every page opens signed in, shows its own content, makes no failing API
// call, and fits both a phone and a laptop.
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { signIn, watchProblems, PAGES } from './helpers.js';

// Taken from the app itself, so a new page cannot be added without being tested.
const source = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const mapSource = source.slice(source.indexOf('const PATH_TAB_MAP'), source.indexOf('const TAB_PATH_MAP'));
const paths = [...mapSource.matchAll(/'(\/dashboard[^']*)':/g)].map((m) => m[1]);

test('the page list covers the whole dashboard', () => {
  expect(paths.length).toBeGreaterThanOrEqual(37);
});

for (const path of paths) {
  test(`page ${path}`, async ({ page }) => {
    const problems = watchProblems(page);
    await signIn(page, PAGES);
    await page.goto(path);
    const main = page.locator('main.dashboard-viewport');
    await expect(main).not.toContainText('Loading…');
    await page.waitForLoadState('networkidle');
    await expect(main).not.toContainText('Page not found');
    expect((await main.innerText()).trim().length, 'page has content').toBeGreaterThan(40);

    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 800 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `sideways scroll at ${width}px`).toBeLessThanOrEqual(1);
    }
    expect(problems).toEqual([]);
  });
}

test('an unknown dashboard address says so instead of showing Home', async ({ page }) => {
  await signIn(page, PAGES);
  await page.goto('/dashboard/does-not-exist');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await page.getByRole('button', { name: 'Return to Home' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

for (const [path, text] of Object.entries({
  '/': /ledd?ger/i,
  '/login': 'Sign In with Email',
  '/welcome': /ledd?ger/i,
  '/privacy': /privacy/i,
  '/terms': /terms/i,
})) {
  test(`public page ${path}`, async ({ page }) => {
    const problems = watchProblems(page);
    await page.goto(path);
    await expect(page.locator('body')).toContainText(text);
    await page.setViewportSize({ width: 375, height: 800 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    expect(problems).toEqual([]);
  });
}

test('pages behind sign-in send visitors away', async ({ page }) => {
  for (const path of ['/dashboard', '/dashboard/projects', '/recruiter', '/candidate-flow', '/analytics']) {
    await page.goto(path);
    await expect(page).toHaveURL(/:\d+\/$/);
  }
});
