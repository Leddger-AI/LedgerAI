// One flow from message to sent. Nothing leaves without a review, and what the
// review shows is what the mail server gets.
import * as XLSX from 'xlsx';
import { test, expect } from '@playwright/test';
import { EMAIL, addSender, api, mailbox, signIn, unreadable, watchProblems } from './helpers.js';

const unique = (name) => `${name}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}@example.com`;
const button = (page, name) => page.getByRole('button', { name, exact: true });
const step = (page, name) => page.getByRole('navigation', { name: 'Steps' }).getByRole('button', { name });
const csv = (rows) => ({ name: 'People.csv', mimeType: 'text/csv', buffer: Buffer.from(rows.map((r) => r.join(',')).join('\n')) });
const upload = (page, file) => page.getByLabel('File with people').setInputFiles(file);
const reviewed = (page) => expect(page.getByRole('heading', { name: /exactly as/ })).toBeVisible();
const shown = async (page, to) => {
  const card = page.getByRole('article', { name: `Email to ${to}` });
  await expect(card.locator('iframe').contentFrame().locator('body')).not.toBeEmpty();
  expect(await card.locator('iframe').getAttribute('srcdoc'), 'no script reaches a shown email').not.toMatch(/<script|<[^>]+\son\w+=/i);
  return { subject: await card.locator('strong').innerText(), text: await card.locator('iframe').contentFrame().locator('body').innerText() };
};

async function sender(page) {
  await signIn(page, EMAIL);
  const { accounts } = await api(page, '/email/accounts', undefined, 'get');
  if (!accounts.length) await addSender(page);
}
/** A stored message, open at a step. */
async function message(page, { subject = 'Hello', body = '<p>Hello {{first_name}}</p>', at = 'people' } = {}) {
  const { draft } = await api(page, '/email/drafts', { subject, bodyHtml: body });
  await page.goto(`/dashboard/email?draft=${draft._id}&step=${at}`);
  return draft._id;
}
async function type(page, text) {
  await page.getByRole('tab', { name: 'Type or paste' }).click();
  await page.getByLabel('Email addresses').fill(text);
}
const mailings = async (page) => (await api(page, '/email/campaigns', undefined, 'get')).campaigns;

// Tests here share one account, so they run one after another.
test.describe.configure({ mode: 'default' });

test('from a first message to emails that match the review exactly', async ({ page }) => {
  const problems = watchProblems(page);
  await signIn(page, EMAIL);
  await page.goto('/dashboard/email');
  await expect(page.getByRole('heading', { level: 1, name: 'Emails' })).toBeVisible();
  await page.getByRole('link', { name: 'New email' }).first().click();
  const [ada, alan, sam] = ['ada', 'alan', 'sam'].map(unique);

  // Without a sender this is the first step.
  await button(page, 'Add a sender').click();
  const dialog = page.getByRole('dialog', { name: 'Add a sender' });
  await dialog.getByLabel('Email address').fill('hello@e2e.test');
  await dialog.getByLabel('App password').fill('e2e');
  await dialog.getByText('Not a Gmail address').click();
  await dialog.getByLabel('Mail server').fill('127.0.0.1');
  await dialog.getByLabel('Port').fill('5494');
  await button(dialog, 'Add sender').click();
  await expect(page.getByRole('radio', { name: /hello@e2e.test/ })).toBeChecked();
  await button(page, 'Next: Message').click();

  await page.getByLabel('Subject').pressSequentially('Your first day, ');
  await button(page, 'Insert First name').click();
  await page.getByRole('textbox', { name: 'Message' }).click();
  await page.keyboard.type('Hi ');
  await button(page, 'Insert First name').click();
  await page.keyboard.type(', you start on {{start_date}} & bring <b>:');
  await page.keyboard.press('Enter');
  await button(page, 'Bulleted list').click();
  await expect(button(page, 'Bulleted list')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.type('a pen');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await button(page, 'Bold').click();
  await page.keyboard.type('See you');
  await button(page, 'Bold').click();
  await page.keyboard.type(' at ');
  await button(page, 'Add a link').click();
  await page.getByLabel('Leads to').fill('example.com/office');
  await button(page, 'Add link').click();
  await expect(page.getByRole('textbox', { name: 'Message' }).getByRole('link')).toHaveAttribute('href', 'https://example.com/office');
  await expect(page.getByText('Your message is saved.')).toBeVisible();
  await expect(page).toHaveURL(/draft=[a-f0-9]{24}/);

  await button(page, 'Next: People').click();
  await upload(page, csv([['Full Name', 'Email', 'Start Date'], ['Ada Lovelace', ada, 'Monday'], ['Alan Turing', alan, 'Tuesday'], ['Sam', sam, '<script>alert(1)</script>']]));
  await expect(page.getByRole('tab', { name: 'Get the email (3)' })).toBeVisible();
  await button(page, 'Next: Review').click();
  await reviewed(page);
  expect(await mailings(page), 'nothing is sent by looking').toEqual([]);
  expect(await unreadable(page)).toEqual([]);
  const preview = { [ada]: await shown(page, ada), [alan]: await shown(page, alan), [sam]: await shown(page, sam) };
  expect(preview[sam].text, 'shown as text').toContain('you start on <script>alert(1)</script>');
  expect(preview[ada].subject).toBe('Your first day, Ada');
  expect(preview[ada].text).toContain('Hi Ada, you start on Monday & bring <b>:');

  await button(page, 'Send 3 emails').click();
  await expect(page).toHaveURL(/\/dashboard\/sent\?email=/);
  await expect(page.getByRole('main').getByRole('status').getByText('Sent', { exact: true })).toBeVisible({ timeout: 15_000 });

  for (const address of [ada, alan, sam]) {
    await expect.poll(async () => (await mailbox(address)).length).toBe(1);
    const [got] = await mailbox(address);
    const reader = await page.context().newPage();
    await reader.setContent(got.html);
    const text = await reader.locator('body').innerText();
    await reader.close();
    expect(got.subject).toBe(preview[address].subject);
    expect(text.split(/\s+/)).toEqual(preview[address].text.split(/\s+/));
    expect(got.html, 'breaks lines where it should').not.toContain('See&nbsp;you');
    expect(got.headers.from).toContain('hello@e2e.test');
    expect(got.headers['list-unsubscribe-post']).toBe('List-Unsubscribe=One-Click');
  }
  // The same email can still be read here, for each person.
  await button(page, `Show the email to ${alan}`).click();
  expect(await shown(page, alan)).toEqual(preview[alan]);
  await page.keyboard.press('Escape');

  await page.goto('/dashboard/email');
  await expect(page.getByRole('row', { name: /Your first day/ })).toContainText(new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
  // Playwright's own recorder tries to run a script in the emails, which their frame refuses.
  expect(problems.filter((p) => !p.includes("Blocked script execution in 'about:srcdoc'"))).toEqual([]);
});

test('people who said no, doubles and wrong addresses are listed as skipped, before and after sending', async ({ page }) => {
  await sender(page);
  const [ada, gone, out] = ['ada', 'gone', 'out'].map(unique);
  await api(page, '/email/suppressions', { email: gone, reason: 'unsubscribed' });
  await message(page);
  await upload(page, csv([['Name', 'Email'], ['Ada', ada], ['Gone', gone], ['Ada twice', ada], ['Nobody', ''], ['Wrong', 'not an address'], ['Out', out]]));
  await button(page, `Leave out ${out}`).click();
  await expect(page.getByRole('tab', { name: 'Get the email (1)' })).toBeVisible();
  await page.getByRole('tab', { name: 'Skipped (5)' }).click();
  for (const [who, why] of [[gone, 'Asked not to be emailed'], [ada, 'On the list twice'], ['Nobody', 'No address'], ['not an address', 'Not an email address'], [out, 'Left out by you']]) {
    await expect(page.getByRole('row', { name: new RegExp(who) })).toContainText(why);
  }
  await button(page, 'Next: Review').click();
  await expect(page.getByRole('heading', { name: 'Skipped: 5' })).toBeVisible();
  await expect(page.getByRole('table', { name: 'People who do not get this email' }).getByRole('row', { name: new RegExp(gone) })).toContainText('Unsubscribed');
  await button(page, 'Send 1 email').click();
  await expect.poll(async () => (await mailbox(ada)).length, { timeout: 15_000 }).toBe(1);
  await expect(page.getByRole('row', { name: new RegExp(gone) })).toContainText('Skipped', { timeout: 15_000 });
  expect(await mailbox(gone)).toEqual([]);
  expect(await mailbox(out)).toEqual([]);

  await page.goto('/dashboard/sent?show=stopped');
  await expect(page.getByRole('row', { name: new RegExp(gone) })).toContainText('Unsubscribed');
  await expect(button(page, `Remove ${gone}`), 'only the person can take this back').toHaveCount(0);
  await button(page, 'Add a person').click();
  await page.getByRole('dialog').getByLabel('Email address').fill(out);
  await button(page.getByRole('dialog'), 'Add person').click();
  await button(page, `Remove ${out}`).click();
  await button(page, 'Remove from the list').click();
  await expect(page.getByRole('row', { name: new RegExp(out) })).toHaveCount(0);
});

test('a message changed after the review is shown again, not sent', async ({ page }) => {
  await sender(page);
  const ada = unique('ada');
  const id = await message(page, { subject: 'Before' });
  await type(page, `Ada Lovelace <${ada}>`);
  await button(page, 'Next: Review').click();
  await reviewed(page);
  const count = (await mailings(page)).length;
  await api(page, `/email/drafts/${id}`, { subject: 'After' }, 'put'); // another tab
  await button(page, 'Send 1 email').click();
  await expect(page.getByRole('alert').getByText(/changed after your review/)).toBeVisible();
  await expect.poll(async () => (await shown(page, ada)).subject).toBe('After');
  expect((await mailings(page)).length).toBe(count);
  await button(page, 'Send 1 email').click();
  await expect.poll(async () => (await mailbox(ada)).map((m) => m.subject), { timeout: 15_000 }).toEqual(['After']);
});

test('details nothing fills stop the review, and empty ones are named', async ({ page }) => {
  await sender(page);
  const [ada, alan] = ['ada', 'alan'].map(unique);
  await message(page, { body: '<p>{{name}}, room {{room}}</p>' });
  await upload(page, csv([['Name', 'Email', 'Place'], ['Ada', ada, 'B12'], ['Alan', alan, '']]));
  await step(page, 'Review').click();
  await expect(page.getByText('Nothing fills Room.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Send \d/ })).toHaveCount(0);
  await button(page, 'Choose a column').click();
  await page.getByLabel('Room').selectOption('Place');
  await button(page, 'Next: Review').click();
  await expect(page.getByText(`Room is empty for 1 person, so their email has a gap there: ${alan}.`)).toBeVisible();
  expect((await shown(page, ada)).text).toContain('Ada, room B12');
});

test('a test goes to the sender alone', async ({ page }) => {
  await sender(page);
  const ada = unique('ada');
  await message(page, { subject: `Only a test ${ada}` });
  await type(page, `Ada <${ada}>`);
  await button(page, 'Next: Review').click();
  await button(page, 'Send a test to me').click();
  await expect(page.getByText('A test was sent to hello@e2e.test.')).toBeVisible();
  const mine = (await mailbox('hello@e2e.test')).filter((m) => m.subject.includes(ada));
  expect(mine).toHaveLength(1);
  expect(mine[0].html).toContain('Hello Ada');
  expect(await mailbox(ada)).toEqual([]);
});

test('scheduled emails can be moved, edited and cancelled', async ({ page }) => {
  await sender(page);
  const [ada, alan] = ['ada', 'alan'].map(unique);
  const subject = `Later ${ada}`;
  await message(page, { subject });
  await type(page, `Ada <${ada}>\nAlan <${alan}>`);
  await button(page, 'Next: Review').click();
  await page.getByLabel('When').selectOption('later');
  await page.getByLabel('Date and time').fill('2020-01-01T09:00');
  await button(page, 'Schedule 2 emails').click();
  await expect(page.getByRole('alert').getByText(/That time has passed/)).toBeVisible();
  const year = new Date().getFullYear() + 1;
  await page.getByLabel('Date and time').fill(`${year}-05-04T09:30`);
  await button(page, 'Schedule 2 emails').click();
  await expect(page).toHaveURL(/\/dashboard\/schedule$/);
  await expect(page.getByRole('heading', { name: /May 4/ })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: subject })).toContainText('2 people');

  // Somebody who unsubscribes meanwhile is no longer counted.
  await api(page, '/email/suppressions', { email: alan, reason: 'unsubscribed' });
  await button(page, `Change the time of ${subject}`).click();
  await page.getByRole('dialog').getByLabel('Date and time').fill(`${year}-05-06T10:00`);
  await button(page, 'Save').click();
  await expect(page.getByRole('heading', { name: /May 6/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: /May 6/ })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: subject })).toContainText('1 person');

  await button(page, `Edit ${subject}`).click();
  await button(page, 'Edit').click();
  await expect(page.getByLabel('Subject')).toHaveValue(subject);
  await expect(step(page, 'People')).toContainText('1 person');
  await page.getByLabel('Subject').fill(`${subject} changed`);
  await step(page, 'Review').click();
  expect(await shown(page, ada)).toMatchObject({ subject: `${subject} changed`, text: expect.stringContaining('Hello Ada') });
  await page.getByLabel('When').selectOption('later');
  await button(page, 'Schedule 1 email').click();
  await expect(page.getByRole('listitem').filter({ hasText: subject })).toHaveCount(1);
  await button(page, `Cancel ${subject} changed`).click();
  await button(page, 'Do not send').click();
  await expect(page.getByRole('listitem').filter({ hasText: subject })).toHaveCount(0);
  expect(await mailbox(ada)).toEqual([]);
});

test('sending again goes only to people who did not get it, and once', async ({ page }) => {
  await sender(page);
  const [ada, late] = ['ada', 'first-fails'].map(unique);
  await message(page);
  await type(page, `Ada <${ada}>\nLate <${late}>`);
  await button(page, 'Next: Review').click();
  await button(page, 'Send 2 emails').click();
  await expect(page.getByText('1 person did not get this email.')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('row', { name: new RegExp(late) })).toContainText('No such mailbox');
  const first = page.url();
  await button(page, 'Send again').click();
  await button(page.getByRole('dialog'), 'Send 1 email').click();
  await expect(page).not.toHaveURL(first);
  await expect(page.getByRole('row', { name: new RegExp(late) })).toContainText('Sent', { timeout: 15_000 });
  expect([(await mailbox(ada)).length, (await mailbox(late)).length]).toEqual([1, 1]);
  await page.goto(first);
  await expect(page.getByRole('link', { name: /Sent again/ })).toBeVisible();
  await expect(button(page, 'Send again')).toHaveCount(0);
});

test('a new email keeps its people and the cursor when it is saved for the first time', async ({ page }) => {
  await signIn(page, EMAIL);
  await page.goto('/dashboard/email');
  for (const name of ['First', 'Second']) { // the second one starts from a page that already made one
    await page.getByRole('link', { name: 'Emails', exact: true }).click();
    await page.getByRole('link', { name: 'New email' }).first().click();
    await expect(page).toHaveURL(/draft=new/);
    await step(page, 'People').click();
    await expect(step(page, 'People')).toContainText('Nobody yet');
    await upload(page, csv([['Name', 'Email'], ['Ada', 'ada@example.com'], ['Alan', 'alan@example.com']]));
    await expect(step(page, 'People')).toContainText('2 people');
    await step(page, 'Message').click();
    await page.getByLabel('Subject').pressSequentially(name);
    await expect(page).toHaveURL(/draft=[a-f0-9]{24}/);
    await page.keyboard.type(' email');
    await expect(page.getByLabel('Subject')).toHaveValue(`${name} email`);
    await expect(step(page, 'People')).toContainText('2 people');
  }
});

test('a list made in Roster Studio becomes the people of an email, and stays chosen', async ({ page }) => {
  await sender(page);
  const [ada, alan] = ['ada', 'alan'].map(unique);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet([{ Contact: 'Ada Lovelace', Mail: ada }, { Contact: 'Alan Turing', Mail: alan }]), 'People');
  await page.goto('/dashboard/roster-studio');
  await page.getByLabel('Excel or CSV file').setInputFiles({ name: `${ada}.xlsx`, mimeType: 'application/octet-stream', buffer: XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) });
  await expect(page.getByText('Not saved yet')).toBeVisible();
  await button(page, 'Email these people').click();
  await expect(page.getByLabel('File name')).toHaveValue(ada);
  await button(page.getByRole('dialog'), 'Save').click();
  await expect(step(page, 'People')).toContainText('2 people');
  await page.getByLabel('Subject').fill('From a sheet');
  await expect(page).toHaveURL(/draft=[a-f0-9]{24}/);
  await page.reload();
  await step(page, 'People').click();
  await expect(page.getByRole('row', { name: new RegExp(alan) })).toBeVisible();
});

test('on a server that cannot use app passwords, the page asks for what works', async ({ page }) => {
  await sender(page);
  await page.route('**/api/email/accounts', async (route) => {
    const response = await route.fetch();
    const { accounts } = await response.json();
    await route.fulfill({ response, json: { accounts: accounts.map((a) => ({ ...a, canSend: false })), appPasswords: false } });
  });
  await page.goto('/dashboard/email?draft=new');
  await expect(page.getByText('Uses an app password, which this server cannot send with.').first()).toBeVisible();
  await button(page, 'Add a sender').click();
  await expect(page.getByLabel('App password', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Refresh token')).toBeVisible();
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  expect(await unreadable(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await step(page, 'Review').click();
  await expect(page.getByText(/This server cannot send from/)).toBeVisible();
});

test('a long or broken list is explained', async ({ page }) => {
  await sender(page);
  await message(page);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet([{ Email: 'ada@example.com' }]), 'People');
  const excel = (buffer) => ({ name: 'list.xlsx', mimeType: 'application/octet-stream', buffer });
  await upload(page, excel(Buffer.from('PK\u0003\u0004 not a workbook')));
  await expect(page.getByRole('alert')).toContainText('Could not use "list.xlsx"');
  await upload(page, csv([['Name', 'Phone'], ['Ada', '12']]));
  await expect(page.getByRole('alert')).toContainText('None of its columns holds email addresses');
  await upload(page, excel(XLSX.write(book, { type: 'buffer', bookType: 'xlsx' })));
  await expect(page.getByRole('tab', { name: 'Get the email (1)' })).toBeVisible();
  await button(page, 'Choose another list').click();
  await upload(page, csv([['Email'], ...Array.from({ length: 501 }, (_, i) => [`p${i}@example.com`])]));
  await expect(page.getByRole('alert')).toContainText('One mailing can go to 500 people. This list has 501');
  await button(page, 'Show all 501').click();
  await expect(page.getByRole('row')).toHaveCount(502);
  await step(page, 'Review').click();
  await expect(page.getByRole('button', { name: /^Send \d/ })).toHaveCount(0);
});

test('messages can be duplicated and deleted, and a deleted one is explained', async ({ page }) => {
  await sender(page);
  const subject = unique('Copy me');
  const id = await message(page, { subject });
  await page.goto('/dashboard/email');
  await button(page, `Duplicate ${subject}`).click();
  await expect(page.getByRole('textbox', { name: 'Subject' })).toHaveValue(subject);
  expect(page.url()).not.toContain(id);
  await page.goto('/dashboard/email');
  for (const left of [1, 0]) {
    await button(page, `Delete ${subject}`).first().click();
    await button(page, 'Delete message').click();
    await expect(page.getByRole('link', { name: subject })).toHaveCount(left);
  }
  await page.goto(`/dashboard/email?draft=${id}`);
  await expect(page.getByRole('heading', { level: 1, name: 'This email does not exist' })).toBeVisible();
});

test('every step fits a small phone and can be read, and old addresses still work', async ({ page }) => {
  await sender(page);
  await page.setViewportSize({ width: 360, height: 740 });
  const fits = (what) => expect.poll(() => page.evaluate(() => { const m = document.querySelector('main.dashboard-viewport'); return m.scrollWidth - m.clientWidth; }), what).toBeLessThanOrEqual(1);
  await message(page, { subject: 'A'.repeat(120), at: 'message' });
  for (const name of ['Sender', 'Message', 'People', 'Review']) {
    await step(page, name).click();
    if (name === 'People') await type(page, `${'long'.repeat(12)}@example.com, ${'Name'.repeat(20)}`);
    if (name === 'Review') await reviewed(page);
    await fits(name);
    expect(await unreadable(page), name).toEqual([]);
  }
  for (const [old, now] of [['email-automation', /\/email$/], ['templates/email-body', /\/email\?draft=new$/], ['bulk-campaign', /draft=new&step=people$/]]) {
    await page.goto(`/dashboard/${old}`);
    await expect(page).toHaveURL(now);
  }
});
