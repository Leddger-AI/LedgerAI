// Reports, recruiting and form numbers, exports, and answers from documents.
import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { API_URL, INSIGHTS, KNOWLEDGE, api, openForm, signIn, unreadable as measure, watchProblems } from './helpers.js';
import { dayKey, weekStart } from '../src/app/meetingTime.js';
import { datesOf, overTime, summaryOf } from '../src/insights/report.js';

const main = (page) => page.locator('main');
/** Measured when nothing moves: a message that fades in is pale for a moment. */
const unreadable = async (page) => {
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));
  return measure(page);
};
/** How far the page, or a table inside it, reaches past its right edge. */
const fits = (page) => page.evaluate(() => Math.max(...[...document.querySelectorAll('main.dashboard-viewport, .ui-table-wrap')].map((e) => e.scrollWidth - e.clientWidth)));
/** What a click saves: { name, text }. */
async function saved(page, click) {
  const [file] = await Promise.all([page.waitForEvent('download'), click()]);
  return { name: file.suggestedFilename(), body: await readFile(await file.path()) };
}
const noon = new Date();
const add = (page, title, daysAgo, minutes, people, more = {}) => {
  const start = new Date(noon.getFullYear(), noon.getMonth(), noon.getDate() - daysAgo, 0, 5);
  return api(page, '/meetings', {
    title, startTime: start.toISOString(), endTime: new Date(+start + minutes * 60_000).toISOString(), durationMinutes: minutes,
    attendees: Array.from({ length: people }, (_, i) => ({ name: `P${i}` })), ...more,
  });
};

test('the summary says what the meetings say', () => {
  const now = new Date(2026, 11, 16, 12); // a Wednesday
  const m = (month, day, hours, more) => ({ start_time: new Date(2026, month - 1, day, 9).toISOString(), hours, ...more });
  const list = [m(12, 1, 4, { project: 'Harbour' }), m(12, 8, 2, { split: [{ project: 'Harbour', pct: 50 }, { project: 'Beacon', pct: 50 }] }), m(12, 16, 1), m(12, 30, 3, { project: 'Beacon' }), m(11, 3, 5), m(11, 30, 90)];
  expect(summaryOf(list, 'month', '', now)).toEqual([
    '4 meetings with 10 h of working time, 3 h of it still planned.',
    'Held so far: 7 h, 2 h more than at the same point of the month before (5 h).', // not the 90 h of 30 November
    'Most of it went to Harbour: 5 h, 50%.',
    '1 h (10%) have no project.',
    'Tuesday was the busiest weekday, with 6 h.',
  ]);
  expect(summaryOf(list, 'last-month', '', now).slice(0, 2)).toEqual(['2 meetings with 95 h of working time.', 'In the month before there were none.']);
  expect(summaryOf(list, 'month', 'Beacon', now)[0]).toBe('2 meetings with 4 h of working time, 3 h of it still planned.');
  expect(summaryOf([], 'month', '', now)).toEqual([]);
  expect(datesOf('month', now)).toMatch(/1.*31/);
  // No hour is lost between the columns, and a month does not borrow days from the next.
  for (const period of ['week', 'month', '12-weeks', 'all']) {
    const inIt = period === 'all' ? list : period === 'week' ? list.slice(2, 3) : period === 'month' ? list.slice(0, 4) : list.filter((x) => new Date(x.start_time) >= weekStart(now, -11) && new Date(x.start_time) < weekStart(now, 1));
    const { items } = overTime(inIt, period, now);
    expect(items.reduce((sum, i) => sum + i.value, 0), period).toBe(inIt.reduce((sum, x) => sum + x.hours, 0));
  }
  expect(overTime([m(1, 1, 1), { start_time: '2019-05-05T10:00:00Z', hours: 1 }], 'all', now).unit).toBe('year');
});

// One account, and each test adds to it.
test.describe('numbers', () => {
  test.describe.configure({ mode: 'serial' });

  test('Reports, Time overview, Today and the export agree', async ({ page }) => {
    const problems = watchProblems(page);
    await signIn(page, INSIGHTS);
    await page.goto('/dashboard/reports');
    await expect(main(page)).toContainText('No meetings yet');

    for (const name of ['Harbour', 'Beacon']) await api(page, '/projects', { name, code: name.slice(0, 3) });
    await add(page, 'Planning', 0, 90, 3, { aiProject: 'Harbour', aiConfidence: 90, requiresHumanReview: false }); // 4.5 h
    await add(page, '=HYPERLINK("http://bad.test")', 0, 30, 2, { aiProject: 'Beacon', aiConfidence: 90, requiresHumanReview: false }); // 1 h
    await add(page, 'Long ago', 200, 60, 4); // 4 h
    for (let i = 0; i < 22; i += 1) await add(page, `Old ${i}`, 220, 15, 1); // 5.5 h

    await page.goto('/dashboard/reports?period=week');
    await expect(main(page).locator('[data-summary]')).toContainText('2 meetings with 5.5 h of working time.');
    await expect(main(page).locator('[data-summary]')).toContainText('Most of it went to Harbour: 4.5 h, 82%.');
    await expect(main(page).locator('.ui-bar').first()).toHaveText('Harbour4.5 h, 82%');
    await main(page).getByRole('button', { name: 'Show as table: By project' }).click();
    const table = main(page).getByRole('table', { name: 'By project' });
    await expect(table.getByRole('row').nth(1)).toHaveText('Harbour4.5 h, 82%');
    await main(page).getByRole('button', { name: 'Show as chart: By project' }).click();
    await expect(table).toHaveCount(0);

    await main(page).getByLabel('Period').selectOption('All meetings');
    await expect(page).toHaveURL(/period=all/);
    await expect(main(page).locator('.time-stats')).toContainText('Person-hours15 h');
    expect(await unreadable(page)).toEqual([]);

    // The file has every meeting, and a title from an invitation is no formula.
    const { body } = await saved(page, () => main(page).getByRole('button', { name: 'Save as CSV' }).click());
    const lines = body.toString().split('\r\n');
    expect(lines).toHaveLength(26);
    expect(body.toString()).toContain('"\'=HYPERLINK(""http://bad.test"")","Beacon","1"');

    await page.goto('/dashboard/command-center?period=all');
    await expect(main(page)).toContainText('25 meetings, 15 h');
    await page.goto('/dashboard');
    await expect(main(page).locator('.time-hero-number')).toHaveText('5.5 h');
    const { rows } = await api(page, '/export?scope=meetings&format=json', undefined, 'get');
    expect(rows.reduce((sum, r) => sum + r.PersonHours, 0)).toBe(15);
    expect(problems).toEqual([]);
  });

  test('a report on paper has all meetings and no menu', async ({ page }) => {
    await signIn(page, INSIGHTS);
    await page.goto('/dashboard/reports?period=all');
    const rows = main(page).getByRole('table', { name: 'Meetings in this report' }).getByRole('row');
    await expect(rows).toHaveCount(21);
    await page.emulateMedia({ media: 'print' });
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
    await expect(rows).toHaveCount(26);
    for (const hidden of ['Save as CSV', 'Print or save as PDF', 'Settings', 'Show 5 more']) await expect(page.getByRole('button', { name: hidden })).toHaveCount(0);
    await expect(main(page).locator('.print-only')).toContainText(/^All projects\. Made with LedgerAI on /);
    // The page is as tall as its content, so no sheet cuts it off.
    expect(await page.evaluate(() => { const m = document.querySelector('main'); return [getComputedStyle(m).overflowY, m.scrollHeight - m.clientHeight]; })).toEqual(['visible', 0]);
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await expect(rows).toHaveCount(21);
  });

  test('downloads are remembered, and can be made again', async ({ page }) => {
    const problems = watchProblems(page);
    await signIn(page, INSIGHTS);
    await page.goto('/dashboard/export');
    const rows = main(page).getByRole('row');
    await expect(rows).toHaveText([/^What/, /^MeetingsJSON25 records/]); // from the test before
    const download = main(page).getByRole('button', { name: 'Download', exact: true });
    const day = dayKey(new Date());

    const csv = await saved(page, () => download.click());
    expect(csv.name).toBe(`ledgerai-meetings-${day}.csv`);
    expect(csv.body.toString()).toContain('"\'=HYPERLINK(');
    await main(page).getByLabel('File type').selectOption('Excel');
    const xlsx = await saved(page, () => download.click());
    expect([xlsx.name, xlsx.body.subarray(0, 2).toString()]).toEqual([`ledgerai-meetings-${day}.xlsx`, 'PK']);
    await main(page).getByLabel('What').selectOption('Team');
    await main(page).getByLabel('File type').selectOption('PDF');
    const pdf = await saved(page, () => download.click());
    expect(pdf.body.subarray(0, 5).toString()).toBe('%PDF-');

    await page.reload(); // it is the account that remembers, not this page
    await expect(rows).toHaveText([/^What/, /^TeamPDFNo records, only the headings/, /^MeetingsExcel25 records/, /^MeetingsCSV25 records/, /^MeetingsJSON/]);
    const again = await saved(page, () => rows.nth(3).getByRole('button', { name: 'Download again: Meetings as CSV' }).click());
    expect(again.body.equals(csv.body)).toBe(true);
    await expect(rows).toHaveCount(6);
    expect(await unreadable(page)).toEqual([]);
    expect(problems).toEqual([]);

    await page.route(`${API_URL}/api/export?*`, (route) => route.fulfill({ status: 500, json: {} }));
    await rows.nth(1).getByRole('button', { name: /^Download again/ }).click();
    await expect(page.getByText('The file could not be downloaded. Try again.')).toBeVisible();
  });

  test('the funnel shows where candidates were lost', async ({ page }) => {
    const problems = watchProblems(page);
    await signIn(page, INSIGHTS);
    await page.goto('/dashboard/analysis');
    await expect(main(page).getByRole('heading', { name: 'No candidates yet' })).toBeVisible();

    const form = await openForm(page, 'Apply here');
    for (const n of ['One', 'Two', 'Three', 'Four']) await form.answer({ fullName: `Person ${n}`, collegeEmail: `${n.toLowerCase()}@e2e.test`, github: '' });
    const { candidates } = await api(page, '/candidates', undefined, 'get');
    const id = (name) => candidates.find((c) => c.name === `Person ${name}`).id;
    const move = async (name, ...steps) => { for (const status of steps) await api(page, `/candidates/${id(name)}`, { status }, 'patch'); };
    await move('One', 'screening', 'interview', 'offer', 'hired');
    await move('Two', 'screening', 'interview', 'rejected');
    await move('Three', 'screening');

    await page.goto('/dashboard/analysis');
    await expect(main(page).locator('.ui-bar')).toHaveText([
      'New4, 100%3 of 4 went on, 75% · 1 there now', 'Screening3, 75%2 of 3 went on, 67% · 1 there now', 'Interview2, 50%1 of 2 went on, 50% · 1 left here', 'Offer1, 25%1 of 1 went on, 100%', 'Hired1, 25%',
    ]);
    await expect(main(page)).toContainText('1 of 4 candidates were hired (25%). Most who left did so at Interview: 1 of 1.');
    await main(page).getByRole('button', { name: /^Show as table/ }).click();
    await expect(main(page).getByRole('row').nth(3)).toHaveText('Interview21 (50%)01');
    expect(await unreadable(page)).toEqual([]);
    expect(problems).toEqual([]);
  });

  test('form answers are counted, opened and downloaded', async ({ page }) => {
    const problems = watchProblems(page);
    await signIn(page, INSIGHTS);
    const { draftId } = await api(page, '/drafts', { title: 'Snack survey', templateType: 'unknown', config: { blocks: [
      { uuid: 'fld-who', type: 'text', payload: { label: 'Who are you?' } },
      { uuid: 'fld-stars', type: 'rating', payload: { label: 'How was it?', maxRating: 5 } },
      { uuid: 'fld-snack', type: 'radio', payload: { label: 'Best snack', options: ['Apple', 'Nuts'] } },
    ] } });
    await api(page, `/drafts/${draftId}/activate`, { expiresAt: new Date(Date.now() + 86_400_000).toISOString() }, 'put');
    for (const submittedData of [{ who: 'Ada', stars: 5, snack: 'Nuts' }, { who: 'Lin', stars: 4, snack: 'Nuts' }, { who: 'Noor', snack: 'Apple' }]) await api(page, `/forms/${draftId}/submit`, { submittedData });

    await page.goto('/dashboard/template-analytics');
    await expect(main(page)).toContainText(/7 answers in the last 30 days, most of them on .* \(7\)\./);
    expect(await unreadable(page)).toEqual([]);
    await main(page).getByLabel('Period').selectOption('Last 90 days');
    await expect(main(page).getByRole('heading', { name: 'Answers per week' })).toBeVisible();
    await expect(main(page)).toContainText('7 answers in the last 90 days');

    await main(page).getByRole('link', { name: 'Snack survey' }).click();
    await expect(main(page).getByRole('heading', { level: 1, name: 'Snack survey' })).toBeVisible();
    await expect(main(page)).toContainText('4.5 out of 5 on average, from 2 answers. The lowest is 4, the highest 5.');
    await expect(main(page)).toContainText('Chosen most: Nuts, 2 of 3.');
    await expect(main(page)).toContainText('Skipped most: How was it?, answered by 2 of 3.');
    expect(await unreadable(page)).toEqual([]);
    await main(page).getByRole('row').filter({ hasText: 'Noor' }).getByRole('button', { name: /^Open/ }).click();
    await expect(page.getByRole('dialog').locator('dl > div')).toHaveText(['Who are you?Noor', 'How was it?–', 'Best snackApple']);
    await page.keyboard.press('Escape');

    await main(page).getByRole('button', { name: 'Download' }).click();
    const { body } = await saved(page, () => page.getByRole('dialog').getByRole('button', { name: 'Download' }).click());
    expect(body.toString()).toContain('"Who are you?","How was it?","Best snack"');
    await page.goto('/dashboard/template-analytics?form=gone');
    expect(problems).toEqual([]); // from here on, 404 is what we want
    await expect(main(page).getByRole('heading', { name: 'This form does not exist' })).toBeVisible();
  });

  test('a report by email is set up, paused and deleted', async ({ page }) => {
    const problems = watchProblems(page);
    await signIn(page, INSIGHTS);
    await page.goto('/dashboard/template-analytics');
    await main(page).getByRole('button', { name: 'New report' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Set up' }).click();
    await expect(dialog).toContainText('Enter at least one address.');
    await dialog.getByLabel('To', { exact: true }).fill('me@e2e.test, nobody');
    await dialog.getByRole('button', { name: 'Set up' }).click();
    await expect(dialog).toContainText('nobody is not an email address.');
    await dialog.getByLabel('To', { exact: true }).fill('me@e2e.test');
    expect(await unreadable(page)).toEqual([]);
    await dialog.getByRole('button', { name: 'Set up' }).click();
    const row = main(page).getByRole('row').filter({ hasText: 'me@e2e.test' });
    await expect(row).toContainText('Every week, PDFNot yetActive');
    await row.getByRole('button', { name: 'Pause All forms' }).click();
    await expect(row).toContainText('Paused');
    await row.getByRole('button', { name: 'Delete All forms' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete report' }).click();
    await expect(main(page)).toContainText('None yet. A report sends');
    expect(problems).toEqual([]);
  });

  test('every page of numbers fits a phone', async ({ page }) => {
    await signIn(page, INSIGHTS);
    await page.setViewportSize({ width: 360, height: 780 });
    const { templates } = await api(page, '/analytics/templates', undefined, 'get');
    await api(page, '/analytics/reports', { name: 'All forms', recipientEmails: ['somebody.with.a.long.name@e2e.test'], frequency: 'monthly', scope: 'overview', format: 'pdf' });
    for (const path of ['analysis', 'template-analytics?days=90', `template-analytics?form=${templates.find((t) => t.title === 'Snack survey').draftId}`, 'reports?period=all', 'export']) {
      await page.goto(`/dashboard/${path}`);
      await page.waitForLoadState('networkidle');
      expect(await fits(page), path).toBeLessThanOrEqual(1);
      expect(await unreadable(page), path).toEqual([]);
    }
    // The last page is Export: its short names stay on one line.
    expect(await main(page).locator('.insights-words').getByText('Meetings').first().evaluate((e) => e.getClientRects().length)).toBe(1);
  });
});

test.describe('knowledge base', () => {
  test.describe.configure({ mode: 'serial' });
  const ask = async (page, question) => {
    await main(page).getByLabel('Your question').fill(question);
    await page.keyboard.press('Enter');
  };
  const HANDBOOK = `Welcome.\n\n${'This part is about something else. '.repeat(60)}\n\nEmployees get 28 days of holiday. Unused days expire in March.\n\n${'And this part too. '.repeat(100)}`;

  test('documents are added, asked, and opened at the quote', async ({ page }) => {
    const problems = watchProblems(page);
    await signIn(page, KNOWLEDGE);
    await page.goto('/dashboard/knowledge-base');
    await ask(page, 'How many holidays?');
    await expect(main(page)).toContainText('You have no documents yet');

    await main(page).locator('[data-files]').setInputFiles([
      { name: 'handbook.txt', mimeType: 'text/plain', buffer: Buffer.from(HANDBOOK) },
      { name: 'budget.md', mimeType: 'text/markdown', buffer: Buffer.from('The budget meeting is on Monday.') },
    ]);
    await expect(main(page).getByRole('heading', { name: 'Your documents (2)' })).toBeVisible();
    await ask(page, 'How many holidays do we get?');
    await expect(main(page).getByRole('heading', { name: 'Matching passages' })).toBeVisible();
    await expect(main(page)).toContainText('not a written answer');
    const source = main(page).locator('.kb-source').first();
    await expect(source).toContainText('handbook.txt');
    await expect(source.locator('blockquote')).toHaveText('Employees get 28 days of holiday.');
    await expect(source.locator('mark')).toHaveText(['holiday']);
    expect(await unreadable(page)).toEqual([]);

    await source.getByRole('button', { name: /^Show in the document/ }).click();
    const here = page.getByRole('dialog', { name: 'handbook.txt' }).locator('.kb-here');
    await expect(here).toBeInViewport();
    await expect(here).toBeFocused();
    expect(await unreadable(page)).toEqual([]);
    await page.keyboard.press('Escape');

    await ask(page, 'What is the capital of France?');
    await expect(main(page).getByRole('heading', { name: 'No answer found in your documents' })).toBeVisible();
    await expect(main(page).locator('.kb-source')).toHaveCount(0);
    expect(problems).toEqual([]);

    // Files that cannot be used say why; the others are still added.
    await main(page).locator('[data-files]').setInputFiles([
      { name: 'handbook.txt', mimeType: 'text/plain', buffer: Buffer.from('Another one') },
      { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('x') },
      { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('The door code is 4711.') },
    ]);
    await expect(main(page).getByRole('heading', { name: 'Your documents (3)' })).toBeVisible();
    await expect(main(page).getByRole('alert').getByRole('listitem')).toHaveText([/^handbook\.txt was not added\. You already have/, /^photo\.png was not added\. Unsupported file type/]);
  });

  test('with a Gemini key the answer is written, and still names its source', async ({ page }) => {
    const problems = watchProblems(page);
    await signIn(page, KNOWLEDGE);
    await page.evaluate(() => localStorage.setItem('GEMINI_API_KEY', 'e2e-key'));
    await page.goto('/dashboard/knowledge-base');
    await expect(main(page)).toContainText('Google Gemini writes the answer. It gets your question and the passages that match it');
    await ask(page, 'What is the door code?');
    await expect(main(page).locator('.kb-answer')).toHaveText('In short: The door code is 4711. 1');
    await main(page).getByRole('button', { name: 'Source 1' }).click();
    await expect(main(page).locator('.kb-source')).toBeFocused();
    await expect(main(page).locator('.kb-source')).toContainText('notes.txt');
    expect(await unreadable(page)).toEqual([]);

    await ask(page, 'Is there nothing about the door?');
    await expect(main(page).getByRole('heading', { name: 'No answer found in your documents' })).toBeVisible();
    await expect(main(page)).toContainText('These passages come closest');
    await ask(page, 'Is the door broken?');
    await expect(main(page)).toContainText('Google Gemini did not give an answer that names its sources');
    await expect(main(page).locator('.kb-source').first()).toContainText('The door code is 4711.');
    expect(problems).toEqual([]);
  });

  test('a Slack thread is added under Advanced, and a document deleted', async ({ page }) => {
    const problems = watchProblems(page);
    await signIn(page, KNOWLEDGE);
    await page.goto('/dashboard/knowledge-base');
    await expect(main(page).getByLabel('Messages')).toBeHidden();
    await main(page).getByText('Advanced: add a Slack thread').click();
    await main(page).getByLabel('Name').fill('Launch thread');
    await main(page).getByLabel('Messages').fill('hello');
    await main(page).getByRole('button', { name: 'Add thread' }).click();
    await expect(main(page)).toContainText('This is not valid JSON.');
    await main(page).getByLabel('Messages').fill('{"messages":[{"user":"U1","text":"We launch on Friday.","ts":"1718283600.1"}]}');
    await main(page).getByRole('button', { name: 'Add thread' }).click();
    const row = main(page).getByRole('row').filter({ hasText: 'Launch thread' });
    await expect(row).toContainText('Slack thread');
    await ask(page, 'When do we launch?');
    await expect(main(page).locator('.kb-source').first()).toContainText('We launch on Friday.');
    await page.setViewportSize({ width: 360, height: 780 });
    expect(await fits(page)).toBeLessThanOrEqual(1);
    await row.getByRole('button', { name: 'Delete Launch thread' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete document' }).click();
    await expect(row).toHaveCount(0);
    expect(problems).toEqual([]);
  });
});
