// The menu, the search box, and what is shown while a page is on its way.
import { test, expect } from '@playwright/test';
import { API_URL, FRAME, api, signIn, watchProblems } from './helpers.js';

// Inside the search box only: a page can have lists of its own.
const options = (page, filter) => page.getByRole('listbox', { name: 'Results' }).getByRole('option', filter);
const search = (page) => page.getByRole('combobox', { name: /Search pages/ });

test('any page, project or form opens from search with only the keyboard', async ({ page }) => {
  const problems = watchProblems(page);
  await signIn(page, FRAME);
  const project = `Harbour ${Date.now()}`;
  await api(page, '/projects', { name: project, code: `H${Date.now()}`, monthlyHours: 5 });
  await api(page, '/drafts', { title: 'Older form', templateType: 'student', config: {} });
  const form = await api(page, '/drafts', { title: 'Lighthouse survey', templateType: 'student', config: {} });
  await api(page, '/drafts', { title: 'Newer form', templateType: 'student', config: {} });

  await page.keyboard.press('Control+k');
  await expect(search(page)).toBeFocused();
  await page.keyboard.type('budg');
  await expect(options(page, { name: 'Time budgets' })).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/dashboard\/budgets$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Time budgets' })).toBeVisible();
  await expect(page).toHaveTitle('Time budgets · LedgerAI');
  // The keyboard goes on from the new page, not from the menu.
  await expect(page.locator('main')).toBeFocused();

  await page.keyboard.press('Meta+k');
  await page.keyboard.type(project.toLowerCase());
  await expect(options(page, { name: project })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: project })).toBeVisible();

  await page.keyboard.press('Control+k');
  await page.keyboard.type('survey');
  await expect(options(page, { name: /Lighthouse survey/ })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Lighthouse survey' })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(form.draftId));

  // Arrow keys choose, and wrap around; Escape leaves everything as it was.
  await page.keyboard.press('Control+k');
  await page.keyboard.type('form');
  const first = await options(page).first().innerText();
  await page.keyboard.press('ArrowDown');
  await expect(options(page).first()).toHaveAttribute('aria-selected', 'false');
  await page.keyboard.press('ArrowUp');
  await expect(options(page, { selected: true })).toHaveText(first.replace(/\n/g, ''));
  await page.keyboard.press('Escape');
  await expect(search(page)).toHaveCount(0);
  await expect(page).toHaveURL(/builder/);
  expect(problems).toEqual([]);
});

test('a candidate opens from search, and a list that fails is named', async ({ page }) => {
  await signIn(page, FRAME);
  const person = { id: 'c-1', name: 'Noor Haddad', email: 'noor@example.com', status: 'new' };
  await page.route(`${API_URL}/api/candidates`, (r) => r.fulfill({ json: { candidates: [person] } }));
  await page.route(`${API_URL}/api/candidates/c-1`, (r) => r.fulfill({ json: { candidate: person, applications: [] } }));
  await page.route(`${API_URL}/api/projects`, (r) => r.fulfill({ status: 500, json: {} }));

  await expect(page.locator('.frame-side').getByText('Search'), 'the menus have no search').toHaveCount(0);
  await page.keyboard.press('Control+k');
  await expect(page.getByText('Could not search projects right now.')).toBeVisible();
  await search(page).fill('noor');
  await options(page, { name: /Noor Haddad/ }).click();
  await expect(page.getByRole('dialog', { name: 'Noor Haddad' })).toContainText('noor@example.com');

  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.press('Control+k');
  await search(page).fill('zzz');
  await expect(page.getByText('Nothing is called “zzz”.')).toBeVisible();
});

test('two menus: icons for the groups, and the pages of the group you are in', async ({ page }) => {
  await signIn(page, FRAME);
  const mini = page.getByRole('navigation', { name: 'Main', exact: true });
  const pages = (group) => page.getByRole('navigation', { name: `Pages in ${group}` });
  await expect(mini.getByRole('link')).toHaveCount(8); // the person, and seven groups
  await expect(pages('Today').getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page');

  // One click opens a group: its first page, and its pages beside the icons.
  const hiring = mini.getByRole('link', { name: 'Hiring' });
  await hiring.hover();
  await expect(hiring.locator('.frame-mini-name'), 'an icon says its name').toHaveCSS('opacity', '1');
  await hiring.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sourcing' })).toBeVisible();
  await expect(hiring).toHaveAttribute('aria-current', 'true');
  await expect(pages('Today')).toHaveCount(0);
  await expect(pages('Hiring').getByRole('link')).toHaveText(['Sourcing', 'Private applications', 'Interviews']);
  await expect(pages('Hiring').locator('.frame-link svg'), 'each page has its icon').toHaveCount(3);
  await pages('Hiring').getByRole('link', { name: 'Interviews' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Interviews' })).toBeVisible();
  await expect(pages('Hiring').getByRole('link', { name: 'Interviews' })).toHaveAttribute('aria-current', 'page');

  // The mini menu is in the corner, and the wall shows around every box.
  const [first, second, main] = await Promise.all(['.frame-mini', '.frame-pages', 'main'].map((q) => page.locator(q).boundingBox()));
  expect(first.x).toBe(first.y);
  expect(second.x - first.x - first.width).toBeCloseTo(first.x, 0);
  expect(main.x - second.x - second.width).toBeCloseTo(first.x, 0);
});

test('the cream wall has its paper grain on the front page, at sign-in and in the app', async ({ page }) => {
  const wall = async (path, selector) => {
    await page.goto(path);
    await expect(page.locator(selector)).toHaveCSS('background-image', /cream-wall/);
  };
  const picture = page.waitForResponse(/cream-wall.*\.webp/);
  await wall('/', '.landing');
  expect((await picture).ok()).toBe(true);
  await wall('/login', '.account');
  await signIn(page, FRAME);
  await wall('/dashboard', '.frame');
});

test('on a phone, four tabs and "More" reach every page', async ({ page }) => {
  await signIn(page, FRAME);
  await page.setViewportSize({ width: 375, height: 760 });
  const tabs = page.getByRole('navigation', { name: 'Main, small screen' });
  await expect(tabs.getByRole('link')).toHaveText(['Today']);
  await expect(tabs.getByRole('button')).toHaveText(['Time', 'Hiring', 'Email', 'More']);

  // Top bar, then the page, then the tabs, together exactly one screen.
  const [top, middle, bottom] = await Promise.all(['.frame-top', 'main', '.frame-tabs'].map((q) => page.locator(q).boundingBox()));
  expect(top.y).toBe(0);
  expect(middle.y).toBeCloseTo(top.height, 0);
  expect(bottom.y).toBeGreaterThanOrEqual(middle.y + middle.height);
  expect(bottom.y + bottom.height).toBeCloseTo(760, 0);

  await tabs.getByRole('button', { name: 'More' }).click();
  const sheet = page.getByRole('dialog', { name: 'More' });
  await sheet.getByRole('link', { name: 'Reports' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Reports' })).toBeVisible();
  await expect(tabs.getByRole('button', { name: 'More' })).toHaveAttribute('aria-current', 'true');

  await tabs.getByRole('button', { name: 'Time' }).click();
  await page.getByRole('dialog', { name: 'Time' }).getByRole('link', { name: 'Live timer' }).click();
  await expect(page).toHaveURL(/live-ticker/);
  await page.getByRole('link', { name: 'Alerts' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Alerts' })).toBeVisible();
});

test('a slow server shows the page shape, never zeros; a failing one says so', async ({ page }) => {
  await signIn(page, FRAME);
  let answer = 'wait';
  await page.route(`${API_URL}/api/meetings`, async (route) => {
    while (answer === 'wait') await new Promise((r) => { setTimeout(r, 50); });
    if (answer === 'fail') await route.fulfill({ status: 503, json: {} });
    else await route.continue().catch(() => {});
  });
  await page.goto('/dashboard/reports');
  const main = page.locator('main');
  await expect(main.getByRole('heading', { level: 1, name: 'Reports' })).toBeVisible();
  await expect(main.locator('.ui-skeleton')).toBeVisible();
  await expect(main).not.toContainText('No meetings yet');

  // The menu works meanwhile, and pages without meetings do not wait.
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('link', { name: 'Appearance' }).click();
  await expect(main.locator('.ui-card').first()).toBeVisible();
  await page.goBack(); // Settings opens at Profile
  await page.goBack();

  answer = 'fail';
  await expect(main.getByRole('alert')).toContainText('could not be loaded');
  answer = 'work';
  await main.getByRole('button', { name: 'Try again' }).click();
  await expect(main).toContainText('No meetings yet');
});
