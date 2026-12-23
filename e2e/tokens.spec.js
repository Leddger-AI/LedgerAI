// Colours and fonts come from src/styles/tokens.css and really reach the page.
import { createRequire } from 'node:module';
import { test, expect } from '@playwright/test';
import { signIn, watchProblems, OTHER, FILLED, API_URL } from './helpers.js';

const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

const loadedFonts = (page) => page.evaluate(async () => {
  await document.fonts.ready;
  return [...new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')))].sort();
});

for (const path of ['/', '/login', '/welcome', '/privacy', '/terms']) {
  test(`${path} loads only our two fonts`, async ({ page }) => {
    const problems = watchProblems(page);
    await page.addInitScript(() => sessionStorage.setItem('led_intro_seen', '1'));
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const fonts = await loadedFonts(page);
    expect(fonts).toContain('Inter Variable');
    expect(fonts.filter((name) => !['Inter Variable', 'Outfit Variable'].includes(name))).toEqual([]);
    expect(problems).toEqual([]);
  });
}

test('buttons and fields use the page font, not the browser default', async ({ page }) => {
  await signIn(page, OTHER);
  await page.goto('/dashboard/projects');
  await page.getByRole('button', { name: 'New project' }).first().click();
  const fonts = await page.locator('main.dashboard-viewport').locator('button, input, select').evaluateAll(
    (all) => [...new Set(all.map((el) => getComputedStyle(el).fontFamily.split(',')[0].replace(/"/g, '')))],
  );
  expect(fonts.length).toBeGreaterThan(0);
  expect(fonts.filter((name) => !['Inter Variable', 'Outfit Variable'].includes(name))).toEqual([]);
});

test('form builder switches that are on can be seen', async ({ page }) => {
  await signIn(page, OTHER);
  await page.goto('/dashboard/templates/employee');
  const on = page.locator('.tb-switch.on').first();
  await expect(on).toBeVisible();
  await expect(on).toHaveCSS('background-color', 'rgb(20, 20, 20)');
  await expect(page.locator('.device-toggle-btn.active').first()).toHaveCSS('background-color', 'rgb(20, 20, 20)');
});

// pages.spec.js checks nearly empty pages. Chips, links and charts only
// appear once there is data, and that is where pale text used to hide.
test('text is readable on pages that hold data', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const token = page.waitForResponse((r) => r.url().includes('/token'));
  await signIn(page, FILLED);
  const { access_token: jwt } = await (await token).json();
  const save = async (path, data) => {
    const res = await page.request.post(`${API_URL}/api/${path}`, { data, headers: { Authorization: `Bearer ${jwt}` } });
    expect(res.ok(), path).toBe(true);
  };
  await save('projects', { name: 'Website relaunch', code: 'WEB', monthlyHours: 10, lead: 'Owner', description: 'New site' });
  await save('team-members', { name: 'Priya N', role: 'Designer', dept: 'Design', hours: 32 });
  const startTime = new Date();
  await save('meetings', {
    title: 'Homepage review', startTime, endTime: new Date(+startTime + 36e5), durationMinutes: 60,
    attendees: [{ name: 'A' }, { name: 'B' }], aiProject: 'Website relaunch', aiConfidence: 95, requiresHumanReview: false,
  });

  const pages = { projects: 'Website relaunch', teams: 'Priya N', budgets: 'Website relaunch', calendar: 'Homepage review', 'command-center': 'Homepage review' };
  for (const [path, text] of Object.entries(pages)) {
    await page.goto(`/dashboard/${path}`);
    await expect(page.locator('main.dashboard-viewport').getByText(text).first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    await page.addScriptTag({ path: AXE });
    const pale = await page.evaluate(async () => (
      (await window.axe.run(document, { runOnly: ['color-contrast'], resultTypes: ['violations'] }))
        .violations.flatMap((v) => v.nodes.map((n) => n.target.join(' ')))));
    expect(pale, path).toEqual([]);
  }
});
