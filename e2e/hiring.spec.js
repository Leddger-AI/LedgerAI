// Projects, team, sourcing and interviews with data in them.
import { test, expect } from '@playwright/test';
import { API_URL, HIRING, api, openForm, signIn, unreadable, watchProblems } from './helpers.js';

const main = (page) => page.locator('main');
const hour = (n) => new Date(Date.now() + n * 3_600_000).toISOString();
const meet = (page, title, minutes, attendees, aiProject) => api(page, '/meetings', {
  title, startTime: hour(-2), endTime: hour(-1), durationMinutes: minutes, attendees, aiProject, aiConfidence: 95, requiresHumanReview: false,
});
const steady = (page) => page.evaluate(async () => {
  for (let i = 0; i < 3; i += 1) await new Promise(requestAnimationFrame); // what is about to move has started
  await Promise.all(document.getAnimations().filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {})));
});
const fits = (page) => expect.poll(() => page.evaluate(() => {
  const inside = document.querySelector('main');
  return Math.max(document.documentElement.scrollWidth - window.innerWidth, inside.scrollWidth - inside.clientWidth);
}), { message: 'no sideways scroll' }).toBeLessThanOrEqual(1);
const unique = (name) => `${name} ${Date.now().toString(36)}`;

// One account, so these run one after the other.
test.describe.configure({ mode: 'default' });
test.beforeEach(async ({ page }) => { await signIn(page, HIRING); });

test('a project opens with its meetings and budget, and keeps both when renamed', async ({ page }) => {
  const problems = watchProblems(page);
  const [name, other, renamed] = ['Harbour', 'Beacon', 'Marina'].map(unique);
  await api(page, '/projects', { name, code: name.slice(-8), monthlyHours: 4 });
  await api(page, '/projects', { name: other, code: `B${other.slice(-7)}` });
  await meet(page, 'Kick-off', 60, [{ name: 'A' }, { name: 'B' }, { name: 'C' }], name);
  await meet(page, 'Pricing', 60, [{ name: 'A' }, { name: 'B' }], name);

  await page.goto('/dashboard/projects');
  const row = main(page).getByRole('row').filter({ hasText: name });
  await expect(row).toContainText('5 h of 4 h');
  await expect(row).toContainText('Over by 1 h, 125%');
  expect(await unreadable(page)).toEqual([]);
  await page.setViewportSize({ width: 375, height: 800 });
  await fits(page);
  await row.getByRole('link', { name }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(main(page).getByRole('row')).toHaveCount(3);
  await fits(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  expect(await unreadable(page)).toEqual([]);
  await expect(page.getByRole('button', { name: 'Delete' }), 'its hours would be lost').toHaveCount(0);

  await page.getByRole('button', { name: 'Edit project' }).click();
  await page.getByLabel('Name', { exact: true }).fill(other);
  await page.getByRole('button', { name: 'Save project' }).click();
  await expect(page.getByRole('alert')).toContainText('You already have a project called');
  await page.getByLabel('Name', { exact: true }).fill(renamed);
  problems.length = 0; // the refusal above is one
  await page.getByRole('button', { name: 'Save project' }).click();
  await expect(page.getByRole('heading', { level: 1, name: renamed })).toBeVisible();
  await expect(main(page).getByText('Over by 1 h, 125%')).toBeVisible();

  // A meeting moves to the other project, and comes back.
  await page.getByRole('button', { name: 'Change project of Pricing' }).click();
  await page.getByLabel('Project', { exact: true }).selectOption(other);
  await page.getByRole('button', { name: 'Save project' }).click();
  await expect(main(page).getByText('Close, 75%').or(main(page).getByText('75%', { exact: true }))).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(main(page).getByText('Over by 1 h, 125%')).toBeVisible();

  // Archived: off the list and not offered for new meetings.
  await page.getByRole('button', { name: 'Edit project' }).click();
  await page.getByLabel('Status').selectOption('Archived');
  await page.getByRole('button', { name: 'Save project' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('link', { name: 'All projects' }).click();
  await expect(row.or(main(page).getByRole('row').filter({ hasText: renamed }))).toHaveCount(0);
  await page.getByRole('button', { name: /^Show archived projects/ }).click();
  await expect(main(page).getByRole('row').filter({ hasText: renamed })).toContainText('Archived');
  await page.goto('/dashboard/calendar');
  await page.getByRole('button', { name: 'Add meeting' }).click();
  await expect(page.getByRole('dialog').getByRole('option', { name: other })).toHaveCount(1);
  await expect(page.getByRole('dialog').getByRole('option', { name: renamed })).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('team hours are the meetings a person attended, and nothing is guessed', async ({ page }) => {
  const problems = watchProblems(page);
  const [ada, noor] = ['Ada', 'Noor'].map(unique);
  const email = `ada${Date.now()}@example.com`;
  await api(page, '/team-members', { name: noor, hours: 7 });
  await page.goto('/dashboard/teams');
  await page.getByRole('button', { name: 'Add member' }).click();
  await page.getByLabel('Name', { exact: true }).fill(ada);
  await page.getByLabel('Email (optional)').fill(email);
  await page.getByRole('button', { name: 'Save member' }).click();
  const row = (name) => main(page).getByRole('row').filter({ hasText: name });
  await expect(row(ada)).toBeVisible();

  // Added by hand in the calendar, with the member ticked; only a head count for the rest.
  await page.goto('/dashboard/calendar');
  await page.getByRole('button', { name: 'Add meeting' }).click();
  await page.getByLabel('Title').fill('Portfolio review');
  const start = new Date(Date.now() - 5 * 60_000);
  const two = (n) => String(n).padStart(2, '0');
  await page.getByLabel('Date', { exact: true }).fill(`${start.getFullYear()}-${two(start.getMonth() + 1)}-${two(start.getDate())}`);
  await page.getByLabel('Start time').fill(`${two(start.getHours())}:${two(start.getMinutes())}`);
  await page.getByLabel('Length (minutes)').fill('90');
  await page.getByLabel('Attendees').fill('3');
  await page.getByLabel(ada).check();
  await expect(page.getByLabel(noor), 'no email, so ticking would do nothing').toHaveCount(0);
  await page.getByRole('button', { name: 'Save meeting' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await meet(page, 'Only names', 60, [{ name: ada }, { name: noor }]);

  await page.goto('/dashboard/teams');
  await row(ada).getByRole('button', { name: /^1.5 h, show the meetings/ }).click();
  const panel = page.getByRole('dialog');
  await expect(panel.getByRole('listitem')).toHaveText([/Portfolio review.*1 h 30 min/]);
  await steady(page);
  expect(await unreadable(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(row(noor)).toContainText('7 h'); // typed, in its own column
  await expect(row(noor).getByRole('button', { name: /^Add an email/ })).toBeVisible();
  await expect(main(page)).toContainText(/Counted from \d+ of \d+ past meetings/);
  await page.setViewportSize({ width: 375, height: 800 });
  await fits(page);
  expect(problems).toEqual([]);
});

test('candidates move by mouse and by keyboard, and a refused move goes back', async ({ page }) => {
  const problems = watchProblems(page);
  const [asha, ben] = ['Asha', 'Ben'].map(unique);
  const form = await openForm(page, 'Design internship');
  await form.answer({ fullName: asha, collegeEmail: `a${Date.now()}@college.edu`, github: 'https://github.com/asha' });
  await form.answer({ fullName: ben, collegeEmail: `b${Date.now()}@college.edu` });

  await page.goto('/dashboard/sourcing');
  const column = (name) => main(page).getByRole('region', { name, exact: true });
  const card = (name) => main(page).getByRole('link', { name });
  await expect(column('New')).toContainText(asha);
  await card(asha).dragTo(column('Screening'));
  await expect(column('Screening')).toContainText(asha);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(column('New')).toContainText(asha);

  // With keys only, and the message can be used while the panel is open.
  await card(asha).focus();
  await page.keyboard.press('Enter');
  const panel = page.getByRole('dialog', { name: asha });
  await expect(panel).toContainText('GitHub URL');
  await panel.getByLabel('Status').selectOption('offer');
  await panel.getByRole('button', { name: 'Undo' }).click();
  await expect(panel.getByLabel('Status')).toHaveValue('new');
  await panel.getByLabel('Status').selectOption('screening');

  // Notes: saved, kept, and a deleted one can come back.
  await panel.getByLabel('New note').fill('Strong portfolio');
  await panel.getByRole('button', { name: 'Save note' }).click();
  await expect(panel.getByRole('listitem').filter({ hasText: 'Strong portfolio' })).toBeVisible();
  await panel.getByRole('button', { name: /^Delete the note/ }).click();
  await expect(panel.getByRole('listitem').filter({ hasText: 'Strong portfolio' })).toHaveCount(0);
  await panel.getByRole('button', { name: 'Undo' }).last().click();
  await expect(panel.getByRole('listitem').filter({ hasText: 'Strong portfolio' })).toBeVisible();
  await steady(page);
  expect(await unreadable(page), 'candidate').toEqual([]);
  await panel.getByRole('button', { name: 'Close' }).click();
  await expect(page).toHaveURL(/sourcing$/);
  await expect(column('Screening')).toContainText(asha);
  await steady(page);
  expect(await unreadable(page), 'board').toEqual([]);
  expect(problems).toEqual([]);

  // The server says no: the card goes back, and the page says so.
  await page.route(`${API_URL}/api/candidates/*`, (r) => (r.request().method() === 'PATCH' ? r.fulfill({ status: 500, json: { error: 'Failed to update candidate' } }) : r.continue()));
  await card(ben).dragTo(column('Hired'));
  await expect(page.getByText('Failed to update candidate')).toBeVisible();
  await expect(column('New')).toContainText(ben);
  await expect(column('Hired')).not.toContainText(ben);

  await page.getByLabel('Search candidates').fill(ben);
  await expect(card(asha)).toHaveCount(0);
  await expect(card(ben)).toBeVisible();
  await page.setViewportSize({ width: 375, height: 800 });
  await fits(page);
  await page.getByRole('button', { name: 'List' }).click();
  await expect(main(page).getByRole('row')).toHaveCount(2);
  await fits(page);
});

test('answers of a team form can be read, and only open forms offer a link', async ({ page }) => {
  const title = unique('Team charter');
  const form = await openForm(page, title, 'team', { teamTitle: true, teamLead: true, department: true, teamObjective: true });
  await form.answer({ teamTitle: 'Harbour crew', teamLead: 'Lin', department: 'Design', teamObjective: 'Ship it' });
  await api(page, '/drafts', { title: `${title} draft`, templateType: 'team', config: {} });
  await page.goto('/dashboard/sourcing');
  await page.getByRole('tab', { name: /^Other answers/ }).click();
  await page.getByRole('button', { name: `Open the answers to ${title}` }).click();
  await expect(page.getByRole('dialog')).toContainText('Harbour crew');
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: /^Forms/ }).click();
  await expect(main(page).getByRole('row').filter({ hasText: title }).filter({ hasNotText: 'draft' })).toContainText('Open');
  await expect(page.getByRole('button', { name: `Copy the link of ${title}`, exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: `Copy the link of ${title} draft` })).toHaveCount(0);
});

test('interviews: book, calendar file, outcome and undo', async ({ page }) => {
  const problems = watchProblems(page);
  const name = unique('Lin');
  await page.goto('/dashboard/meet');
  await page.getByRole('button', { name: 'Book interview' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name', { exact: true }).fill(name);
  await dialog.getByLabel('Role', { exact: true }).fill('Designer');
  await dialog.getByLabel('Date', { exact: true }).fill('2020-01-01');
  await dialog.getByRole('button', { name: 'Book interview' }).click();
  await expect(dialog.getByRole('alert')).toContainText('This time has passed');
  const next = await page.evaluate(() => { const d = new Date(Date.now() + 2 * 86_400_000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  await dialog.getByLabel('Date', { exact: true }).fill(next);
  await dialog.getByLabel('Start time').fill('14:30');
  expect(await unreadable(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Book interview' }).click();
  const row = main(page).getByRole('listitem').filter({ hasText: name });
  await expect(row).toContainText('no invitation sent');

  // The file holds the time that was chosen on this screen.
  const download = page.waitForEvent('download');
  await row.getByRole('button', { name: /^Calendar file/ }).click();
  const text = await (await (await download).createReadStream()).setEncoding('utf8').toArray().then((parts) => parts.join(''));
  const utc = await page.evaluate((day) => new Date(`${day}T14:30`).toISOString().replace(/[-:]|\.000/g, ''), next);
  expect(text).toContain(`DTSTART:${utc}`);

  await row.getByRole('button', { name: /^Cancel/ }).click();
  await expect(row).toContainText('Cancelled');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(row.getByRole('link', { name: /^Join/ })).toBeVisible();

  // One that is over asks for its outcome.
  const past = unique('Mika');
  await api(page, '/interviews', { candidateName: past, scheduledAt: hour(-3) });
  await page.reload();
  const over = main(page).getByRole('listitem').filter({ hasText: past });
  await expect(main(page).getByRole('heading', { name: /^Did these take place/ })).toBeVisible();
  await over.getByRole('button', { name: /^Took place/ }).click();
  await expect(over).toContainText('Took place');
  await steady(page);
  expect(await unreadable(page)).toEqual([]);
  await page.setViewportSize({ width: 375, height: 800 });
  await fits(page);
  expect(problems).toEqual([]);
});
