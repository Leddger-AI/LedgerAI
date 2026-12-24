// The time pages: calendar, attribution queue, live timer, budgets.
import { test, expect } from '@playwright/test';
import { API_URL, TIME, api, signIn, unreadable, watchProblems } from './helpers.js';
import { dragRange, hoursToShow, layoutDay } from '../src/app/calendarLayout.js';
import { dayKey, weekStart } from '../src/app/meetingTime.js';

const main = (page) => page.locator('main');
const monday = weekStart(new Date());
const at = (days, hour, minute = 0) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + days, hour, minute);
const wednesday = dayKey(at(2, 0));

const add = (page, title, start, minutes, people, more = {}) => api(page, '/meetings', {
  title, startTime: start.toISOString(), endTime: new Date(+start + minutes * 60_000).toISOString(), durationMinutes: minutes,
  attendees: Array.from({ length: people }, (_, i) => ({ name: `P${i}` })), ...more,
});
const toReview = { aiProject: 'Harbour', aiConfidence: 45, requiresHumanReview: true };
const saved = async (page, title) => (await api(page, '/meetings', undefined, 'get')).meetings.find((m) => m.title === title);

// One account, emptied before each test, so these run one after the other.
test.describe.configure({ mode: 'default' });
test.beforeEach(async ({ page }) => {
  await signIn(page, TIME);
  for (const { id } of (await api(page, '/meetings', undefined, 'get')).meetings) await api(page, `/meetings/${id}`, undefined, 'delete');
  for (const b of (await api(page, '/budgets', undefined, 'get')).budgets) await api(page, `/budgets/${b._id}`, undefined, 'delete');
  const { projects } = await api(page, '/projects', undefined, 'get');
  for (const name of ['Harbour', 'Beacon']) if (!projects.some((p) => p.name === name)) await api(page, '/projects', { name, code: name.slice(0, 3) });
});

test('meetings at the same time sit side by side, and night meetings are shown', () => {
  const day = new Date(2026, 11, 23);
  const m = (h, min, minutes) => ({ start_time: new Date(2026, 11, 23, h, min).toISOString(), minutes });
  const places = (list) => layoutDay(list, day).map(({ from, to, column, columns }) => [from, to, column, columns]);
  expect(places([m(9, 0, 60), m(9, 30, 60), m(10, 0, 30), m(12, 0, 5)])).toEqual([[540, 600, 0, 2], [570, 630, 1, 2], [600, 630, 0, 2], [720, 745, 0, 1]]);
  // From the evening before, into the next morning, and one that is not on this day.
  expect(places([m(-1, 0, 120), m(23, 50, 60), m(24, 0, 60)])).toEqual([[0, 60, 0, 1], [1415, 1440, 0, 1]]);
  expect(hoursToShow([layoutDay([m(9, 0, 60)], day)])).toEqual([8, 18]);
  expect(hoursToShow([layoutDay([m(6, 30, 60), m(20, 15, 30)], day)])).toEqual([6, 21]);
  expect(dragRange(541, 542)).toEqual({ from: 540, minutes: 30 });
  expect(dragRange(700, 608)).toEqual({ from: 600, minutes: 105 }); // upwards works too
  expect(dragRange(1439, 1439)).toEqual({ from: 1425, minutes: 15 });
});

test('a meeting goes from the calendar to a project without the mouse', async ({ page }) => {
  const problems = watchProblems(page);
  await add(page, 'Quarterly planning with everyone', at(2, 10), 60, 4, toReview);
  await page.goto(`/dashboard/calendar?day=${wednesday}`);
  const meeting = main(page).getByRole('button', { name: /^Quarterly planning/ });
  await expect(meeting).toHaveAccessibleName(/to review$/);
  expect(await unreadable(page)).toEqual([]);
  // Tab from the top of the page until the meeting is reached.
  await main(page).focus();
  for (let i = 0; i < 30 && !await meeting.evaluate((e) => e === document.activeElement); i++) await page.keyboard.press('Tab');
  await expect(meeting).toBeFocused();
  await page.keyboard.press('Enter');
  const panel = page.getByRole('dialog');
  await expect(panel.getByLabel('Project')).toBeFocused();
  await panel.evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished))); // it slides in
  expect(await unreadable(page)).toEqual([]);
  await page.keyboard.type('Beacon');
  await page.keyboard.press('Tab');
  await expect(panel.getByRole('button', { name: 'Save project' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(panel).toHaveCount(0);
  await expect(meeting).toHaveAccessibleName(/Beacon$/);
  await expect(page.getByText('Quarterly planning with everyone: Beacon')).toBeVisible();
  expect(await saved(page, 'Quarterly planning with everyone')).toMatchObject({ ai_project: 'Beacon', requires_human_review: false });
  expect(problems).toEqual([]);
});

test('the queue works by keyboard alone, and decisions can be undone', async ({ page }) => {
  const problems = watchProblems(page);
  await add(page, 'Third', at(0, 9), 60, 2, toReview);
  await add(page, 'Second', at(1, 9), 60, 2, { ...toReview, aiProject: 'Unattributed', aiConfidence: 0 });
  await add(page, 'First', at(2, 9), 60, 2, toReview);
  await page.goto('/dashboard/attribution');
  const rows = main(page).locator('.time-queue > li');
  await expect(rows).toHaveText([/^First/, /^Second/, /^Third/]);
  expect(await unreadable(page)).toEqual([]);

  // Accept, and the next meeting is ready.
  await expect(rows.nth(1).getByRole('button', { name: /^Choose/ })).toBeEnabled();
  await rows.nth(0).getByRole('button').first().focus();
  await page.keyboard.press('a');
  await expect(rows).toHaveText([/^Second/, /^Third/]);
  await expect(rows.nth(0).getByRole('button', { name: /^Choose/ })).toBeFocused();
  await expect(page.getByText('First: Harbour')).toBeVisible();
  await page.keyboard.press('a'); // it has no suggestion, so there is nothing to accept
  await expect(rows).toHaveCount(2);

  // Undo brings it back with the keyboard on it, and it stays after a reload.
  await page.keyboard.press('z');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0).getByRole('button', { name: /^Accept/ })).toBeFocused();
  await expect.poll(async () => (await saved(page, 'First')).requires_human_review).toBe(true);

  // Change: the letters typed into the list of projects are not shortcuts.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('c');
  await expect(rows.nth(1).getByLabel('Project', { exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(rows.nth(1).getByRole('button', { name: /^Choose/ })).toBeFocused();
  await page.keyboard.press('c');
  await page.keyboard.type('Beacon');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(rows).toHaveText([/^First/, /^Third/]);
  await expect.poll(async () => (await saved(page, 'Second')).ai_project).toBe('Beacon');

  // Split: 2 person-hours, a quarter of them for the first project.
  await expect(rows.nth(1).getByRole('button', { name: /^Accept/ })).toBeFocused();
  await page.keyboard.press('s');
  const form = rows.nth(1).locator('form');
  await form.getByLabel('First project').selectOption('Beacon');
  await form.getByLabel('Its share (%)').fill('25');
  await expect(form.getByText('Choose two different projects.')).toBeVisible();
  await form.getByRole('button', { name: 'Save split' }).click();
  await expect(rows).toHaveCount(2);
  await form.getByLabel(/^Second project \(75%\)/).selectOption('Harbour');
  await form.getByRole('button', { name: 'Save split' }).click();
  await expect(rows).toHaveCount(1);
  await expect(page.getByText('Third: Beacon 25%, Harbour 75%')).toBeVisible();

  // Every page gives each project its share: 2 h of Second and 0.5 h of Third.
  await page.goto('/dashboard/command-center?period=all&project=Beacon');
  await expect(main(page)).toContainText('2 meetings, 2.5 h');
  await page.goto('/dashboard/projects');
  await expect(main(page).locator('article').filter({ hasText: 'Beacon' })).toContainText('2.5 h in 2 meetings overall');
  await page.goto('/dashboard/reports');
  await main(page).locator('select').filter({ hasText: 'All Time' }).selectOption('All Time');
  await expect(main(page)).toContainText('Beacon 25%, Harbour 75%');

  // The last one: focus goes to the title, and Z still works from there.
  await page.goto('/dashboard/attribution');
  await rows.nth(0).getByRole('button', { name: /^Accept/ }).click();
  await expect(main(page).getByRole('heading', { name: 'Nothing to review' })).toBeVisible();
  await expect(main(page).getByRole('heading', { level: 1 })).toBeFocused();
  await expect(page.getByText('First: Harbour')).toBeVisible();
  await page.keyboard.press('z');
  await expect(rows).toHaveCount(1);
  expect(problems).toEqual([]);
});

test('a decision the server refuses is shown as it was', async ({ page }) => {
  await add(page, 'Standup', at(1, 9), 30, 2, toReview);
  await page.goto('/dashboard/attribution');
  await page.route(`${API_URL}/api/meetings/*/attribution`, (route) => route.fulfill({ status: 500, json: {} }));
  await main(page).getByRole('button', { name: /^Accept/ }).click();
  await expect(page.getByText('The project could not be saved.')).toBeVisible();
  await expect(main(page).locator('.time-queue > li')).toHaveCount(1);
});

test('dragging in the week creates a meeting; month and phone show it', async ({ page }) => {
  await page.goto(`/dashboard/calendar?day=${wednesday}`);
  const column = main(page).locator('.cal-column').nth(2);
  await column.scrollIntoViewIfNeeded();
  const box = await column.boundingBox();
  const y = (hour) => box.y + (hour - 8) * 56 + 1;
  await page.mouse.move(box.x + 30, y(13));
  await page.mouse.down();
  await page.mouse.move(box.x + 30, y(14.25), { steps: 4 });
  await expect(main(page).locator('.cal-new')).toHaveText('01:00 PM, 1 h 30 min');
  await page.mouse.up();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Title')).toBeFocused();
  await expect(dialog.getByLabel('Date')).toHaveValue(wednesday);
  await expect(dialog.getByLabel('Start time')).toHaveValue('13:00');
  await expect(dialog.getByLabel('Length (minutes)')).toHaveValue('90');
  await dialog.getByLabel('Title').fill('Workshop on the new harbour website');
  await dialog.getByRole('button', { name: 'Save meeting' }).click();
  await expect(dialog).toHaveCount(0);
  const event = main(page).getByRole('button', { name: /^Workshop on the new harbour website, Wednesday/ });
  await expect(event).toBeVisible();
  expect(new Date((await saved(page, 'Workshop on the new harbour website')).start_time)).toEqual(at(2, 13));
  // The whole title can be read, not a few letters.
  expect(await event.evaluate((e) => { const t = e.querySelector('strong'); return t.scrollHeight <= t.clientHeight + 1 && t.scrollWidth <= t.clientWidth + 1; })).toBe(true);

  await main(page).getByRole('button', { name: 'Month', exact: true }).click();
  await expect(main(page).locator('.cal-cell.selected')).toHaveAttribute('aria-label', /1 meeting$/);
  await page.reload(); // the view is in the address
  await expect(main(page).locator('.cal-chip')).toHaveText('Workshop on the new harbour website');
  expect(await unreadable(page)).toEqual([]);

  await page.setViewportSize({ width: 375, height: 800 });
  await main(page).getByRole('button', { name: 'Week', exact: true }).click();
  await main(page).getByRole('button', { name: /^Workshop/ }).click();
  await dialog.getByRole('button', { name: 'Delete meeting' }).click();
  await expect(dialog.getByRole('button', { name: 'Keep' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(main(page).getByRole('button', { name: /^Workshop/ })).toHaveCount(0);
  expect(await saved(page, 'Workshop on the new harbour website')).toBeUndefined();
});

test('the timer continues after a reload and on other pages, and saves what the clock says', async ({ page }) => {
  await page.clock.install();
  await page.goto('/dashboard/live-ticker');
  const timer = main(page).getByRole('timer');
  await expect(timer).toHaveText('00:00:00');
  await main(page).getByLabel('Title').fill('Design review');
  await main(page).getByLabel('People').fill('3');
  await main(page).getByRole('button', { name: 'Start' }).click();
  await page.clock.fastForward(20 * 60_000);
  await expect(timer).toHaveText(/^00:20:0\d$/);
  await expect(main(page)).toContainText('1 h of team time');

  await page.reload();
  await expect(timer).toHaveText(/^00:20:\d\d$/);
  await expect(main(page).getByLabel('Title')).toHaveValue('Design review');
  await page.goto('/dashboard/budgets');
  await page.clock.fastForward(10 * 60_000);
  await page.goto('/dashboard/live-ticker');
  await expect(timer).toHaveText(/^00:30:\d\d$/);
  expect(await unreadable(page)).toEqual([]);

  // A break is not counted, and a paused clock is still paused after a reload.
  await main(page).getByRole('button', { name: 'Pause' }).click();
  await page.clock.fastForward(15 * 60_000);
  await page.reload();
  await expect(timer).toHaveText(/^00:30:\d\d$/);
  await main(page).getByRole('button', { name: 'Discard' }).click();
  await expect(timer).toHaveText('00:00:00');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(timer).toHaveText(/^00:30:\d\d$/);

  // A failed save keeps the time.
  await page.route(`${API_URL}/api/meetings`, (route) => (route.request().method() === 'POST' ? route.fulfill({ status: 500, json: {} }) : route.continue()));
  await main(page).getByRole('button', { name: 'Stop and save' }).click();
  await expect(page.getByText('The timer is paused and kept.')).toBeVisible();
  await expect(timer).toHaveText(/^00:30:\d\d$/);
  await page.unroute(`${API_URL}/api/meetings`);
  await main(page).getByRole('button', { name: 'Stop and save' }).click();
  await expect(timer).toHaveText('00:00:00');
  const meeting = await saved(page, 'Design review');
  expect(meeting).toMatchObject({ personHours: 1.5, requires_human_review: true });
  expect([30, 31]).toContain(meeting.duration_minutes);
});

test('budgets closest to their limit come first', async ({ page }) => {
  const now = new Date().toISOString();
  const month = { startTime: now, endTime: now, requiresHumanReview: false, aiConfidence: 100 };
  await add(page, 'A', new Date(), 60, 9, { ...month, aiProject: 'Harbour' });
  await add(page, 'B', new Date(), 60, 11, { ...month, aiProject: 'Beacon' });
  await add(page, 'C', new Date(), 60, 1, { ...month, aiProject: 'Atlas' });
  for (const [project, monthlyHours] of [['Atlas', 10], ['Harbour', 10], ['Beacon', 10]]) await api(page, '/budgets', { project, monthlyHours });
  await page.goto('/dashboard/budgets');
  const rows = main(page).locator('.time-budget');
  await expect(rows).toHaveText([/Beacon.*Over by 1 h, 110%/, /Harbour.*Close, 90%/, /Atlas.*10%/]);
  expect(await unreadable(page)).toEqual([]);
  // The marks are where 80% and 100% of the bar are, and 90% ends between them.
  const bar = await rows.nth(1).locator('.time-limit').evaluate((e) => {
    const width = e.clientWidth;
    return [getComputedStyle(e, '::before').left, `${e.firstChild.getBoundingClientRect().width}px`, getComputedStyle(e, '::after').left].map((x) => Math.round((parseFloat(x) / width) * 125));
  });
  expect(bar).toEqual([80, 90, 100]);

  await rows.nth(1).getByRole('button', { name: /^Change/ }).click();
  await page.getByRole('dialog').getByLabel('Person-hours per month').fill('9');
  await page.getByRole('button', { name: 'Save budget' }).click();
  await expect(rows.nth(1)).toContainText('Used up, 100%');
  await rows.nth(1).getByRole('button', { name: /^Delete/ }).click();
  await expect(rows).toHaveCount(2);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(rows.nth(1)).toContainText('Used up, 100%');
});
