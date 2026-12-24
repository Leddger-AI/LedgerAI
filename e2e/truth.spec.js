// What the site says is true, and what a person is typing is never thrown away.
import { test, expect } from '@playwright/test';
import { signIn, API_URL, OWNER, OTHER } from './helpers.js';

test('opening a second tab keeps what is being typed in the first', async ({ page, context }) => {
  await signIn(page, OTHER);
  await page.goto('/dashboard/projects');
  await page.getByRole('button', { name: 'New project' }).first().click();
  const field = page.locator('main.dashboard-viewport form input').first();
  await field.fill('Half-typed project');

  const second = await context.newPage();
  await second.goto('/dashboard');
  await expect(second.locator('main.dashboard-viewport')).toBeVisible();
  await page.bringToFront();
  // The other tab's message arrives a moment later; the loader took 0.6 s.
  await page.waitForTimeout(2000);
  await expect(field).toHaveValue('Half-typed project');
});

test('alerts on screen go away when the server has none', async ({ page }) => {
  let alerts = [{ id: 'a1', type: 'warning', title: 'Budget nearly used', description: '80% of 10 h', resolved: false }];
  await page.route(`${API_URL}/api/alerts`, (route) => route.fulfill({ json: { alerts } }));
  await signIn(page, OTHER);
  await page.goto('/dashboard/alerts');
  await expect(page.getByText('Budget nearly used').first()).toBeVisible();
  alerts = [];
  // Another tab opening makes this one load its data again.
  const second = await page.context().newPage();
  await second.goto('/dashboard');
  await expect(page.getByText('No active alerts')).toBeVisible();
});

test('the landing page only describes features that exist', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('led_intro_seen', '1'));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const text = await page.locator('body').innerText();
  expect(text).not.toMatch(/plagiarism|match score|\d% ?match|commit pulse|private repositor(y|ies) access|torvalds|endorsed by/i);
  expect(text).toMatch(/LedgerAI/);
  expect(text).not.toMatch(/Leddger|Ledger AI/i);
});

test('the email checker counts what is really in the email', async ({ page }) => {
  await signIn(page, OTHER);
  await page.goto('/dashboard/email?draft=new&step=message');
  await page.getByRole('textbox', { name: 'Message' }).click();
  await page.keyboard.type('Can you join? Click here: https://example.com/a?b=1 or https://example.com/c. Any questions, {{name}}?');
  const fact = (name) => page.locator('dt', { hasText: name }).locator('+ dd');
  await expect(fact('Words')).toHaveText('11');
  await expect(fact('Links')).toHaveText('2');
  await expect(fact('Personal details')).toHaveText('1');
  await expect(page.getByText('Spam filters often react to: click here.')).toBeVisible();
});

test('the spreadsheet opens on cell A1', async ({ page }) => {
  await signIn(page, OTHER);
  await page.goto('/dashboard/roster-studio');
  await expect(page.locator('.fortune-name-box')).toHaveText('A1');
});

test('the unsubscribe page is a plain page with one button', async ({ page }) => {
  await page.goto('/unsubscribe');
  await expect(page.getByRole('heading', { name: 'Email preferences' })).toBeVisible();
  await expect(page.getByRole('link')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Unsubscribe' })).toHaveCSS('min-height', '48px');
});

test('the recruiter page offers only fields a candidate really gets', async ({ page }) => {
  await signIn(page, OWNER);
  await page.goto('/recruiter');
  await expect(page.getByText('Request LinkedIn Profile')).toBeVisible();
  await expect(page.getByText(/resume/i)).toHaveCount(0);
  await expect(page.getByText('/candidate-flow', { exact: false }).last()).toBeVisible();
});

test('no landing page text is cut off on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => sessionStorage.setItem('led_intro_seen', '1'));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // The headline font is wide; the layout only settles once it has loaded.
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  const cutOff = await page.locator('h1, h2:not([aria-hidden]), h3, p').evaluateAll((all) => all
    .map((el) => [el.innerText.slice(0, 40), el.getBoundingClientRect()])
    .filter(([text, box]) => text && box.width && (box.left < 0 || box.right > window.innerWidth))
    .map(([text]) => text));
  expect(cutOff).toEqual([]);
});
