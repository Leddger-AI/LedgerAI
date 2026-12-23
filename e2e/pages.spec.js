// Every page opens signed in, shows its own content, makes no failing API
// call, fits both a phone and a laptop, and can be read and used by keyboard.
import { createRequire } from 'node:module';
import { test, expect } from '@playwright/test';
import { PAGES as pageList } from '../src/app/pageList.js';
import { API_URL, signIn, watchProblems, PAGES } from './helpers.js';

// The app's own list, so a page cannot be added without being tested.
const paths = pageList.map((p) => p.path);

// WCAG 2.1 A and AA with axe-core: contrast, names, labels, roles. The
// spreadsheet is another project's component and draws on a canvas.
const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
async function unreadable(page) {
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

// These have a design of their own until their phase (4 and 7).
const OWN_TITLE = /^\/dashboard$|templates\/(student|employee|team|studio)$/;

test('the page list covers the whole dashboard', () => {
  expect(paths.length).toBeGreaterThanOrEqual(37);
});

for (const path of paths) {
  test(`page ${path}`, async ({ page }) => {
    const problems = watchProblems(page);
    await signIn(page, PAGES);
    // Slow answers, as on a real connection, and a record of anything that moves.
    await page.route(`${API_URL}/**`, async (route) => {
      await new Promise((r) => { setTimeout(r, 400); });
      await route.continue().catch(() => {});
    });
    await page.addInitScript(() => {
      window.moved = [];
      new PerformanceObserver((list) => list.getEntries().forEach((e) => {
        const what = e.sources.map((x) => x.node?.className || x.node?.nodeName);
        // The spreadsheet component lays itself out in steps.
        if (!e.hadRecentInput && !what.every((name) => /luckysheet|fortune/.test(name))) window.moved.push({ by: e.value, what });
      })).observe({ type: 'layout-shift', buffered: true });
      // Where the title is, on every frame from the first.
      window.titleWas = new Set();
      const look = () => {
        const title = [...document.querySelectorAll('main h1')].find((x) => x.offsetHeight);
        if (title) { const { x, y } = title.getBoundingClientRect(); window.titleWas.add(`${Math.round(x)}, ${Math.round(y)}`); }
        requestAnimationFrame(look);
      };
      look();
    });
    await page.goto(path);
    const main = page.locator('main.dashboard-viewport');
    await expect(main.locator('h1')).toHaveCount(1);
    await page.waitForLoadState('networkidle');
    await expect(main.locator('.ui-skeleton')).toHaveCount(0);
    await expect(main.locator('h1'), 'one title').toHaveCount(1);
    const moved = await page.evaluate(() => window.moved);
    expect(moved.reduce((sum, m) => sum + m.by, 0), `moved while loading: ${JSON.stringify(moved)}`).toBeLessThan(0.005);
    if (!OWN_TITLE.test(path)) expect(await page.evaluate(() => [...window.titleWas]), 'the title stays in one place').toHaveLength(1);
    await expect(main).not.toContainText('Page not found');
    expect((await main.innerText()).trim().length, 'page has content').toBeGreaterThan(40);
    expect(await unreadable(page), 'readable').toEqual([]);

    for (const width of [1280, 1024, 375]) {
      await page.setViewportSize({ width, height: 800 });
      // Charts follow the new width a moment later.
      await expect.poll(() => page.evaluate(() => {
        const inside = document.querySelector('main.dashboard-viewport');
        return Math.max(document.documentElement.scrollWidth - window.innerWidth, inside.scrollWidth - inside.clientWidth);
      }), { message: `sideways scroll at ${width}px` }).toBeLessThanOrEqual(1);
    }
    expect(problems).toEqual([]);
  });
}

test('an unknown dashboard address says so instead of showing Today', async ({ page }) => {
  await signIn(page, PAGES);
  await page.goto('/dashboard/does-not-exist');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await page.getByRole('link', { name: 'Return to Today' }).click();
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

test('a page file that does not download is tried again, then explained', async ({ page }) => {
  let failures = 1;
  await page.route(/PrivacyPolicy.*\.js/, (route) => (failures-- > 0 ? route.abort() : route.continue()));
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
