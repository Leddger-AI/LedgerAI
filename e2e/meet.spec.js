// Interviews on Google Meet, as a recruiter uses them. Google is a stand-in.
import { test, expect } from '@playwright/test';
import { MEET, addSender, api, mailbox, openForm, signIn, unreadable, watchProblems } from './helpers.js';
import { GOOGLE_PORT } from './ports.mjs';

const main = (page) => page.locator('main');
const unique = (name) => `${name} ${Date.now().toString(36)}`;
const soon = () => new Date(Date.now() + 10 * 60_000).toISOString();
const google = (page, data) => page.request.post(`http://127.0.0.1:${GOOGLE_PORT}/__set`, { data });

// One account, and the later tests use the connection of the first.
test.describe.configure({ mode: 'serial' });
test.beforeEach(async ({ page }) => { await signIn(page, MEET); });

test('connecting once is enough to book a call in the own account, and the candidate gets its link', async ({ page }) => {
  const problems = watchProblems(page);
  const [name, address] = [unique('Noor'), `noor${Date.now()}@e2e.test`];
  await addSender(page);
  await page.goto('/dashboard/meet');
  await page.getByRole('button', { name: 'Book interview' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Or your own meeting link')).toBeVisible();
  await dialog.getByRole('button', { name: 'Connect Google Meet' }).click();
  // Google's page agrees at once and sends the person back to where they were.
  await expect(page).toHaveURL(/\/dashboard\/meet$/);
  await expect(page.getByText('Google Meet connected.')).toBeVisible();

  await page.getByRole('button', { name: 'Book interview' }).click();
  await expect(dialog.getByLabel('Video call')).toHaveValue('meet');
  await expect(dialog).toContainText('Made in calendar@example.invalid.');
  await dialog.getByLabel('Name', { exact: true }).fill(name);
  await dialog.getByLabel('Email (optional)').fill(address);
  await dialog.getByLabel('Role', { exact: true }).fill('Designer');
  await dialog.getByLabel('Length (minutes)').fill('90');
  await expect(dialog).toContainText('Google ends calls of three or more people after 60 minutes');
  await dialog.getByRole('switch', { name: 'I may record it' }).click();
  expect(await unreadable(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Book interview' }).click();
  await expect(page.getByText(`The invitation was sent to ${address}.`)).toBeVisible();

  const link = await main(page).getByRole('link', { name: `Join the interview with ${name}` }).getAttribute('href');
  expect(link).toMatch(/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
  const [invitation] = await mailbox(address);
  expect(invitation.headers['content-type']).toContain('multipart');
  await main(page).getByRole('button', { name: `Cancel the interview with ${name}` }).click();
  await expect(dialog.getByRole('switch', { name: 'Tell them by email' })).toBeChecked();
  await dialog.getByRole('button', { name: 'Cancel interview' }).click();
  await expect(page.getByText(`Cancelled. ${name} was told by email.`)).toBeVisible();
  await expect.poll(async () => (await mailbox(address)).map((m) => m.subject)).toEqual(['Interview Invitation: Designer', 'Interview cancelled: Designer']);
  expect(problems).toEqual([]);
});

test('beside the call: who is there, a rating, notes, their answers, and ending it for everybody', async ({ page, context }) => {
  const problems = watchProblems(page);
  const name = unique('Iris');
  const form = await openForm(page, unique('Internship'));
  await form.answer({ fullName: name, collegeEmail: `iris${Date.now()}@e2e.test`, github: 'https://github.com/iris' });
  const { candidates } = await api(page, '/candidates', undefined, 'get');
  const { interview } = await api(page, '/interviews', { candidateId: candidates.find((c) => c.name === name).id, candidateName: name, scheduledAt: soon() });
  await google(page, { calls: { [interview.meetSpace]: { people: [name, 'The recruiter'] } } });

  await page.goto('/dashboard/meet');
  await main(page).getByRole('link', { name: `Details of the interview with ${name}` }).click();
  const panel = page.getByRole('dialog', { name });
  await expect(panel.getByRole('listitem').filter({ hasText: 'The recruiter' })).toContainText('here now');
  await expect(panel).toContainText('https://github.com/iris');

  // The call opens in a window of its own, and LedgerAI stays where it is.
  await context.route('https://meet.google.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '<title>Call</title>' }));
  await page.evaluate(() => { for (const [key, value] of Object.entries({ availWidth: 1600, availHeight: 900 })) Object.defineProperty(window.screen, key, { value }); });
  const [call] = await Promise.all([page.waitForEvent('popup'), panel.getByRole('link', { name: 'Join the call' }).click()]);
  await expect(call).toHaveURL(interview.meetingUrl);
  await call.close();
  await expect(panel).toBeVisible();

  await panel.getByRole('radio', { name: '4' }).check();
  await panel.getByLabel('Notes').fill('Knows the material well.');
  await expect(panel.getByRole('status').filter({ hasText: 'saved while you write' })).toBeVisible();
  await expect.poll(async () => (await api(page, '/interviews', undefined, 'get')).interviews.find((i) => i._id === interview._id)).toMatchObject({ rating: 4, notes: 'Knows the material well.' });
  await panel.getByRole('button', { name: 'End call for everyone' }).click();
  await page.getByRole('dialog', { name: 'End the call for everyone?' }).getByRole('button', { name: 'End call' }).click();
  await expect(page.getByText('The call has ended.')).toBeVisible();
  await expect(panel.getByRole('button', { name: 'End call for everyone' })).toHaveCount(0);
  await page.reload(); // the open interview is in the address
  await expect(panel.getByRole('radio', { name: '4' })).toBeChecked();
  expect(await unreadable(page)).toEqual([]);
  await page.setViewportSize({ width: 375, height: 800 });
  expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  expect(problems).toEqual([]);
});

test('a transcript can be read, saved as text and deleted', async ({ page }) => {
  const name = unique('Sami');
  const { interview } = await api(page, '/interviews', { candidateName: name, role: 'Developer', scheduledAt: soon() });
  await api(page, `/interviews/${interview._id}/transcript`, {
    recordedAt: soon(), seconds: 95, fileName: 'Interview Sami.webm',
    lines: [{ at: 2, who: 'you', text: 'What did you build last?' }, { at: 64, who: 'them', text: 'A booking system.' }],
  });
  await page.goto(`/dashboard/meet?interview=${interview._id}`);
  const panel = page.getByRole('dialog', { name });
  await expect(panel.getByRole('list', { name: 'Transcript' }).getByRole('listitem')).toHaveText(['You · 0:02What did you build last?', `${name} · 1:04A booking system.`]);
  expect(await unreadable(page)).toEqual([]);
  const file = page.waitForEvent('download');
  await panel.getByRole('button', { name: 'Save as text' }).click();
  const text = await (await (await file).createReadStream()).setEncoding('utf8').toArray().then((parts) => parts.join(''));
  expect(text).toContain(`1:04  ${name}: A booking system.`);
  await panel.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('dialog', { name: 'Delete this transcript?' }).getByRole('button', { name: 'Delete transcript' }).click();
  await expect(panel.getByRole('list', { name: 'Transcript' })).toHaveCount(0);
  await expect(panel.getByRole('link', { name: 'Set up the recorder in Settings' })).toBeVisible();
});

test('a form confirms answers by email once that is switched on', async ({ page }) => {
  const address = `mia${Date.now()}@e2e.test`;
  const title = unique('Summer school');
  await page.goto('/dashboard/forms/builder?start=student');
  await page.getByLabel('Form title').fill(title);
  await page.getByRole('switch', { name: 'Email a confirmation to everyone who answers' }).click();
  await expect(page.getByText('All changes are saved.')).toBeVisible();
  const { drafts } = await api(page, '/drafts', undefined, 'get');
  const draft = drafts.find((d) => d.title === title);
  expect(draft.config.confirmAnswers).toBe(true);
  await api(page, `/drafts/${draft.draftId}/activate`, { expiresAt: new Date(Date.now() + 86_400_000).toISOString() }, 'put');
  await api(page, `/forms/${draft.draftId}/submit`, { submittedData: { fullName: 'Mia', collegeEmail: address } });
  await expect.poll(async () => (await mailbox(address)).map((m) => m.subject)).toEqual([`We have your answers: ${title}`]);
});

test('Google Meet can be disconnected in Settings', async ({ page }) => {
  await page.goto('/dashboard/settings/integrations');
  const card = main(page).locator('.ui-card').filter({ has: page.getByRole('heading', { name: 'Google Meet' }) });
  await expect(card).toContainText('calendar@example.invalid');
  await card.getByRole('button', { name: 'Disconnect' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Disconnect' }).click();
  await expect(card.getByRole('button', { name: 'Connect Google Meet' })).toBeVisible();
});
