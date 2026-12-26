// Today and Time overview: their numbers are the server's numbers, both pages
// agree, and every number leads to the meetings behind it.
import { test, expect } from '@playwright/test';
import { API_URL, OTHER, PAGES, TODAY, api, signIn, unreadable, watchProblems } from './helpers.js';
import { byWeek, dayKey, formatHours, inPeriod, nextMeetings, parseDay, weekStart } from '../src/app/meetingTime.js';

const main = (page) => page.locator('main');
const monday = weekStart(new Date());
const at = (days, hour) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + days, hour);
const total = (list) => formatHours(list.reduce((sum, m) => sum + m.personHours, 0));

test('weeks start on Monday, in local time, across a year and a clock change', () => {
  expect(dayKey(weekStart(new Date(2027, 0, 3)))).toBe('2026-12-28'); // a Sunday
  expect(dayKey(weekStart(new Date(2026, 11, 28)))).toBe('2026-12-28');
  expect(weekStart(new Date(2026, 2, 31, 12), 0).getHours()).toBe(0);
  expect(parseDay('2026-02-30')).toBeNull();
  expect(parseDay('nonsense')).toBeNull();
  const now = new Date(2026, 11, 23, 12);
  const m = (y, mo, d, h = 9) => ({ start_time: new Date(y, mo, d, h).toISOString(), hours: 1, minutes: 30 });
  const list = [m(2026, 11, 21, 0), m(2026, 11, 27, 23), m(2026, 11, 28, 0), m(2026, 11, 20, 23), { start_time: null, hours: 5 }];
  expect(inPeriod(list, 'week', now)).toEqual(list.slice(0, 2));
  expect(inPeriod(list, '2026-12-16', now)).toEqual([list[3]]);
  expect(inPeriod(list, 'all', now)).toHaveLength(5);
  expect(byWeek(list, 2, now).map((w) => w.hours)).toEqual([1, 2]);
  // Running now counts as next; over does not.
  const running = { start_time: new Date(2026, 11, 23, 11, 45).toISOString(), minutes: 30 };
  const over = { start_time: new Date(2026, 11, 23, 11).toISOString(), minutes: 30 };
  expect(nextMeetings([list[2], over, list[1], running, list[4]], 3, now)).toEqual([running, list[1], list[2]]);
});

test('a new account gets three steps; then every number matches the server', async ({ page }) => {
  const problems = watchProblems(page);
  await signIn(page, TODAY);
  const steps = main(page).getByRole('listitem');
  await expect(steps).toHaveCount(3);
  await expect(main(page)).not.toContainText(/\b0 h\b/);
  await page.goto('/dashboard/command-center');
  await expect(main(page).getByRole('heading', { name: 'No meetings yet' })).toBeVisible();

  // A step that is done says so.
  await api(page, '/projects', { name: 'Harbour', code: 'HRB', monthlyHours: 4 });
  await api(page, '/budgets', { project: 'Harbour', monthlyHours: 4 });
  await page.goto('/dashboard');
  await expect(steps.nth(1).getByRole('heading')).toHaveText('Create a project (done)');
  await expect(steps.nth(2).getByRole('heading')).toHaveText('Set a time budget (done)');
  await expect(steps.nth(0).getByRole('heading')).toHaveText('Bring in your meetings');

  const add = (title, start, minutes, people, project) => api(page, '/meetings', {
    title, startTime: start.toISOString(), endTime: new Date(+start + minutes * 60_000).toISOString(), durationMinutes: minutes,
    attendees: Array.from({ length: people }, (_, i) => ({ name: `P${i}` })),
    ...(project && { aiProject: project, aiConfidence: 95, requiresHumanReview: false }),
  });
  await add('Kick-off', at(0, 0), 60, 5, 'Harbour');
  await add('Sunday retro', at(6, 23), 30, 3, 'Beacon');
  await add('Last week', at(-3, 10), 90, 2, 'Harbour');
  await add('No home yet', at(-8, 10), 40, 2);
  const inOrder = [30, 8, 9, 20].map((days) => ({ days, title: `In ${days} days` }));
  for (const { days, title } of inOrder) await add(title, at(days + 7, 9), 15, 1, 'Beacon');

  const { meetings } = await api(page, '/meetings', undefined, 'get');
  const week = meetings.filter((m) => new Date(m.start_time) >= at(0, 0) && new Date(m.start_time) < at(7, 0));
  expect(week).toHaveLength(2);

  await page.goto('/dashboard');
  const headline = page.getByRole('link', { name: /this week, see the meetings/ });
  await expect(headline).toHaveText(total(week));
  await expect(headline).toHaveText('6.5 h');
  await expect(page.getByRole('heading', { name: 'Meetings to review (1)' })).toBeVisible();
  // The next ones by date, not the first in the list.
  const next = page.locator('section', { has: page.getByRole('heading', { name: 'Next meetings' }) });
  const coming = meetings.filter((m) => new Date(m.end_time) > new Date()).sort((a, b) => new Date(a.start_time) - new Date(b.start_time));
  await expect(next.locator('strong')).toHaveText(coming.slice(0, 3).map((m) => m.title));

  // The budget line is the server's own sum for the month.
  const { rows } = await api(page, '/budgets/overview', undefined, 'get');
  const harbour = rows.find((r) => r.project === 'Harbour');
  const near = page.locator('section', { has: page.getByRole('heading', { name: 'Budgets close to their limit' }) });
  if (harbour.pct >= 80) await expect(near).toContainText(`${formatHours(harbour.usedHours)} of 4 h this month`);
  else await expect(near).toContainText('under 80%');

  expect(await unreadable(page), 'Today is readable').toEqual([]);

  // The headline opens the same number, with its meetings.
  await headline.click();
  await expect(page).toHaveURL(/command-center\?period=week$/);
  await expect(page.getByRole('button', { name: `${total(week)} in total, show the meetings` })).toBeVisible();
  await expect(main(page).getByRole('row').filter({ hasNot: page.locator('thead *') })).toHaveCount(3);
  await expect(main(page).getByRole('rowheader')).toHaveText(['Sunday retro', 'Kick-off']);

  await page.getByRole('button', { name: 'All meetings' }).click();
  await expect(page.getByRole('button', { name: `${total(meetings)} in total, show the meetings` })).toBeVisible();
  await page.getByRole('button', { name: /^Harbour/ }).click();
  const heading = main(page).locator('#records');
  await expect(heading).toHaveText(`2 meetings, ${total(meetings.filter((m) => m.ai_project === 'Harbour'))}`);
  await expect(heading).toBeFocused();
  await page.getByRole('button', { name: /without a project, show/ }).click();
  await expect(main(page).getByRole('rowheader')).toHaveText(['No home yet']);

  expect(await unreadable(page), 'Time overview is readable').toEqual([]);

  // One week in the chart, then back. The day opens in the calendar.
  await page.getByRole('group', { name: 'Person-hours per week' }).getByRole('button').nth(10).click();
  await page.getByRole('button', { name: 'No project, show every project' }).click();
  await expect(main(page).getByRole('rowheader')).toHaveText(['Last week']);
  await main(page).getByRole('row').getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(`calendar\\?day=${dayKey(at(-3, 10))}$`));
  await expect(main(page).locator('.cal-day[data-chosen]')).toHaveAttribute('aria-label', /1 meeting$/);
  await expect(main(page).getByText('Last week')).not.toHaveCount(0);
  expect(problems).toEqual([]);
});

test('a budget near or over its limit is on Today; a failed load says so', async ({ page }) => {
  await signIn(page, OTHER);
  await page.route(`${API_URL}/api/meetings`, (r) => r.fulfill({ json: { meetings: [{ id: 1, title: 'Old', start_time: '2026-01-05T10:00:00Z', duration_minutes: 30, personHours: 1 }] } }));
  const row = (project, usedHours, pct) => ({ project, monthlyHours: 10, usedHours, pct });
  let answer = { json: { rows: [row('Calm', 2, 20), row('Close', 8, 80), row('Over', 12, 120), { project: 'Free', monthlyHours: 0, usedHours: 90, pct: 0 }] } };
  await page.route(`${API_URL}/api/budgets/overview`, (r) => r.fulfill(answer));
  await page.goto('/dashboard');
  const near = page.locator('section', { has: page.getByRole('heading', { name: 'Budgets close to their limit' }) });
  await expect(near.locator('strong')).toHaveText(['Over', 'Close']);
  await expect(near).toContainText('Over budget, 120%');
  answer = { status: 500, json: { error: 'No.' } };
  await page.reload();
  await expect(near.getByRole('alert')).toContainText('could not be loaded');
});

test('while the free server wakes up the dashboard says so; a busy server is not called asleep', async ({ page }) => {
  await signIn(page, TODAY);
  const notice = page.getByText('The server is waking up.');
  let held = Promise.withResolvers();
  await page.route(`${API_URL}/**`, async (route) => { await held.promise; await route.continue(); });
  await page.reload();
  await expect(main(page).getByText('Loading Today')).toBeAttached();
  await expect(notice).toHaveCount(0); // not for a normal wait
  await expect(notice).toBeVisible({ timeout: 8000 });
  expect(await unreadable(page)).toEqual([]);
  held.resolve();
  await expect(notice).toHaveCount(0);
  await expect(main(page).getByText('Loading Today')).toHaveCount(0);

  held = Promise.withResolvers();
  await page.getByRole('link', { name: 'Time budgets' }).first().click();
  await expect(main(page).locator('.ui-skeleton:visible')).toHaveCount(1);
  await page.waitForTimeout(4500);
  await expect(notice).toHaveCount(0);
  held.resolve();
});

test('the sign-in page and the page for a code wake the server', async ({ page }) => {
  for (const path of ['/login', '/apply']) {
    const awake = page.waitForResponse(`${API_URL}/api/awake`);
    await page.goto(path);
    expect((await awake).status()).toBe(204);
  }
});

test('server status is for the admin only', async ({ page, browser }) => {
  await signIn(page, PAGES);
  const settings = (one) => one.getByRole('navigation', { name: 'Main', exact: true }).getByRole('link', { name: 'Settings' });
  await settings(page).click();
  await page.getByRole('navigation', { name: 'Pages in Settings' }).getByRole('link', { name: 'Server status' }).click();
  await expect(page.getByRole('table', { name: 'Requests per part of the server' }).getByRole('row')).toHaveCount(7);

  const other = await (await browser.newContext()).newPage();
  await signIn(other, OTHER);
  await settings(other).click();
  await expect(other.getByRole('link', { name: 'Security' })).toBeVisible();
  await expect(other.getByRole('link', { name: 'Server status' })).toHaveCount(0);
  await other.goto('/dashboard/settings/server');
  await expect(other.getByRole('heading', { name: 'Only for the person who runs this server' })).toBeVisible();
  await expect(other.getByRole('table')).toHaveCount(0);
  await other.context().close();
});
