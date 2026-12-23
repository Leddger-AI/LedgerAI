import { readFileSync } from 'node:fs';
import * as XLSX from 'xlsx';
import ports from './ports.cjs';
import { API, USER_ID, auth, expect, test } from './fixtures.js';

const DRAFT_ID = '22222222-2222-4222-8222-222222222222';
const draftRow = () => ({
  id: 'draft-row', draft_id: DRAFT_ID, user_id: USER_ID, title: 'Summer internship', template_type: 'student',
  status: 'draft', created_at: '2026-12-01T00:00:00Z',
  config: {
    toggles: { fullName: true },
    settings: { successMessage: 'Thank you for applying', styles: { fieldColor: '#111111' } },
  },
});

// These tests share one stand-in database, so they run one after another.
test.beforeEach(({ seed }) => seed({}));

async function saveSheet(request, name, cells) {
  const celldata = cells.map(([r, c, v]) => ({ r, c, v: { v, m: String(v) } }));
  const res = await request.post(`${API}/api/spreadsheets`, { headers: auth, data: { name, sheets: [{ name: 'People', id: '1', status: 1, celldata }] } });
  expect(res.ok()).toBe(true);
  return (await res.json()).spreadsheet._id;
}

async function clearSheets(request) {
  const { spreadsheets } = await (await request.get(`${API}/api/spreadsheets`, { headers: auth })).json();
  for (const sheet of spreadsheets) await request.delete(`${API}/api/spreadsheets/${sheet._id}`, { headers: auth });
}

test('the inbox does not show an invented count', async ({ page }) => {
  await page.goto('/dashboard/email-automation');
  await expect(page.locator('.secondary-nav-item').first()).toBeVisible();
  await expect(page.locator('.nav-count-badge')).toHaveCount(0);
});

test('a candidate status change survives a refresh', async ({ page, seed }) => {
  await seed({ candidates: [{
    id: '33333333-3333-4333-8333-333333333333', user_id: USER_ID, name: 'Ada', email: 'ada@example.invalid',
    status: 'new', created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z',
  }] });
  await page.goto('/dashboard/sourcing');
  await page.getByRole('button', { name: /Ada · ada@example.invalid/ }).click();
  await page.getByLabel('Status').selectOption('interview');
  await expect(page.getByRole('button', { name: /Ada .* interview/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /Ada .* interview/ })).toBeVisible();
});

test('an edited form survives a refresh', async ({ page, seed }) => {
  await seed({ form_drafts: [draftRow()] });
  await page.goto('/dashboard/templates/drafts');
  await page.getByRole('button', { name: /edit/i }).first().click();
  await page.getByText('Form Title').locator('xpath=..').getByRole('textbox').fill('Winter internship');
  await page.getByRole('button', { name: 'Update Draft' }).click();
  await expect(page.getByText('Draft updated.')).toBeVisible();
  await page.goto('/dashboard/templates/drafts');
  await expect(page.getByText('Winter internship')).toBeVisible();
});

test('Preview Studio keeps field edits when the colours change next', async ({ page, seed, supabaseState }) => {
  await seed({ form_drafts: [draftRow()] });
  await page.setViewportSize({ width: 1680, height: 1000 });
  await page.goto('/dashboard/templates/studio');
  const stored = async () => (await supabaseState()).tables.form_drafts[0].config;

  await page.getByRole('button', { name: 'Edit Full Name' }).first().click();
  await page.getByLabel('Your text').fill('Your legal name');
  await expect.poll(async () => JSON.stringify((await stored()).blocks)).toContain('Your legal name');

  await page.getByPlaceholder('#37352f').fill('#123456');
  await expect.poll(async () => JSON.stringify((await stored()).settings)).toContain('#123456');
  const config = await stored();
  expect(JSON.stringify(config.blocks)).toContain('Your legal name');
  expect(config.settings.successMessage).toBe('Thank you for applying');
});

test('Export & Delete downloads the chosen file, then deletes only that file', async ({ page, request }) => {
  await clearSheets(request);
  await saveSheet(request, 'FileA', [[0, 0, 'Name'], [1, 0, 'Grace Hopper'], [1, 1, 42]]);
  await saveSheet(request, 'FileB', [[0, 0, 'Other']]);
  await page.goto('/dashboard/roster-studio');
  await page.getByRole('button', { name: 'Load from Cloud' }).click();
  const row = page.getByText('FileA', { exact: true }).locator('xpath=../..');
  await row.getByTitle('Export & Delete').click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export & Delete' }).last().click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('FileA.xlsx');
  const book = XLSX.read(readFileSync(await file.path()));
  expect(book.SheetNames).toEqual(['People']);
  expect(XLSX.utils.sheet_to_json(book.Sheets.People, { header: 1, blankrows: false })).toEqual([['Name'], ['Grace Hopper', 42]]);

  await expect(page.getByText('Exported and deleted "FileA".')).toBeVisible();
  const { spreadsheets } = await (await request.get(`${API}/api/spreadsheets`, { headers: auth })).json();
  expect(spreadsheets.map(sheet => sheet.name)).toEqual(['FileB']);
});

test('Export & Delete keeps the file when it cannot be read', async ({ page, request }) => {
  await clearSheets(request);
  const id = await saveSheet(request, 'Precious', [[0, 0, 'data']]);
  await page.route(`${API}/api/spreadsheets/${id}`, route => (
    route.request().method() === 'GET' ? route.fulfill({ status: 500, json: { error: 'Database unavailable' } }) : route.fallback()
  ));
  await page.goto('/dashboard/roster-studio');
  await page.getByRole('button', { name: 'Load from Cloud' }).click();
  await page.getByTitle('Export & Delete').click();
  await page.getByRole('button', { name: 'Export & Delete' }).last().click();
  await expect(page.locator('.roster-toast.error')).toContainText('not deleted');
  const { spreadsheets } = await (await request.get(`${API}/api/spreadsheets`, { headers: auth })).json();
  expect(spreadsheets.map(sheet => sheet.name)).toEqual(['Precious']);
});

test('a 5,000-cell sheet can be opened and saved from the page', async ({ page, request }) => {
  await clearSheets(request);
  const cells = Array.from({ length: 5000 }, (_, i) => [Math.floor(i / 10), i % 10, `value ${i}`]);
  const id = await saveSheet(request, 'Big', cells);
  await page.goto(`/dashboard/roster-studio?fileId=${id}`);
  await expect(page.getByText('Loaded "Big" from cloud.')).toBeVisible();
  await page.getByRole('button', { name: 'Save to Cloud' }).click();
  await page.getByPlaceholder('Enter file name...').fill('Big copy');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.roster-toast.success')).toContainText('Big copy');
  const { spreadsheets } = await (await request.get(`${API}/api/spreadsheets`, { headers: auth })).json();
  const copy = spreadsheets.find(sheet => sheet.name === 'Big copy');
  const { spreadsheet } = await (await request.get(`${API}/api/spreadsheets/${copy._id}`, { headers: auth })).json();
  expect(JSON.stringify(spreadsheet.sheets)).toContain('value 4999');
});

test('Integrations: status loads, connecting links this account, disconnecting unlinks it', async ({ page, supabaseState }) => {
  const status = page.waitForResponse(res => res.url().endsWith('/api/cloudinary/status') && res.request().method() === 'GET');
  await page.goto('/dashboard/settings/integrations');
  expect((await status).status()).toBe(200);

  await page.getByRole('button', { name: 'Connect GitHub' }).click();
  await expect.poll(async () => (await supabaseState()).requests.join('\n')).toContain('/user/identities/authorize?provider=github');
  await page.waitForURL('**/provider-page');
  expect((await supabaseState()).requests.filter(r => r.startsWith('GET /auth/v1/authorize'))).toEqual([]);

  await page.goto('/dashboard/settings/integrations');
  await page.getByRole('button', { name: 'Disconnect GitHub' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Disconnect', exact: true }).click();
  await expect(page.getByText('GitHub disconnected successfully.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Connect GitHub' })).toBeVisible();
  expect((await supabaseState()).identities.map(identity => identity.provider)).toEqual(['google']);
});

test('Integrations: the only sign-in method cannot be removed', async ({ page, supabaseState }) => {
  await page.goto('/dashboard/settings/integrations');
  await expect(page.getByRole('button', { name: 'Disconnect Google', exact: true })).toBeDisabled();
  expect((await supabaseState()).identities).toHaveLength(1);
});

test('a Live Ticker meeting counts toward this month\'s budget', async ({ page, supabaseState }) => {
  await page.goto('/dashboard/live-ticker');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByText('00:00:02 elapsed')).toBeVisible();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText(/Saved/)).toBeVisible();
  const [meeting] = (await supabaseState()).tables.meetings;
  expect(new Date(meeting.end_time) - new Date(meeting.start_time)).toBeGreaterThanOrEqual(1000);
  expect(Math.abs(Date.now() - new Date(meeting.end_time))).toBeLessThan(30_000);
  await page.goto('/dashboard/budgets');
  await expect(page.getByText('Unassigned')).toBeVisible();
  await expect(page.getByText(/spent, no cap/)).toBeVisible();
});

// Rates, caps and the calendar connection are kept outside the stand-in database.
async function clearMeetingCosts(request) {
  const get = async path => (await request.get(`${API}/api/${path}`, { headers: auth })).json();
  for (const { _id } of (await get('rates')).rates) await request.delete(`${API}/api/rates/${_id}`, { headers: auth });
  for (const { _id } of (await get('budgets')).budgets) await request.delete(`${API}/api/budgets/${_id}`, { headers: auth });
  await request.delete(`${API}/api/google-calendar`, { headers: auth });
}

test.describe('meeting cost', () => {
  const timezoneId = 'Asia/Kolkata';
  test.use({ timezoneId });
  const localDay = time => new Date(time).toLocaleDateString('en-CA', { timeZone: timezoneId });
  const longDay = time => new Date(time).toLocaleDateString('en-US', { timeZone: timezoneId, month: 'long', day: 'numeric' });

  test('a connected calendar shows the right meetings on the right days, with one cost on every screen', async ({ page, request }) => {
    test.setTimeout(60_000);
    await clearMeetingCosts(request);
    const google = data => request.post(`http://127.0.0.1:${ports.GOOGLE_PORT}/__set`, { data });
    // Already over, and in this month even when the test runs just after midnight on the 1st.
    const started = Math.max(Date.now() - 2 * 3_600_000, Date.parse(`${localDay(Date.now()).slice(0, 7)}-01T00:00:00+05:30`));
    // One in the morning here is still the day before in UTC.
    const planned = Date.parse(`${localDay(Date.now() + 86_400_000)}T01:00:00+05:30`);
    const event = (id, summary, start, minutes, people) => ({
      id, summary, status: 'confirmed', eventType: 'default',
      start: { dateTime: new Date(start).toISOString() }, end: { dateTime: new Date(start + minutes * 60_000).toISOString() },
      attendees: people.map(email => ({ email, responseStatus: 'accepted' })),
    });
    const [ada, grace, guest] = ['ada', 'grace', 'guest'].map(name => `${name}@example.invalid`);
    await google({ reset: true, events: [event('a', 'Homepage kickoff', started, 45, [ada, grace, guest]), event('b', 'Night handover', planned, 30, [ada, grace])] });

    // Rates: Ada has her own, Grace her department's, the guest the default of $75.
    await page.goto('/dashboard/teams');
    const addMember = async (name, email, dept, rate) => {
      await page.getByRole('button', { name: 'Add team member' }).click();
      const form = page.getByRole('dialog');
      await form.getByLabel('Name').fill(name);
      await form.getByLabel(/^Email/).fill(email);
      await form.getByLabel('Department').fill(dept);
      await form.getByLabel(/^Rate per hour/).fill(rate);
      await form.getByRole('button', { name: 'Save' }).click();
      await expect(form).toBeHidden();
    };
    await addMember('Ada', ada, 'Engineering', '120.50');
    await addMember('Grace', grace, 'Engineering', '');
    await page.getByLabel('Department', { exact: true }).fill('Engineering');
    await page.getByLabel('Department rate per hour').fill('90');
    await page.getByRole('button', { name: 'Save rate' }).click();
    await expect(page.getByText('$90/h (department)')).toBeVisible();

    await page.goto('/dashboard/projects');
    await page.getByRole('button', { name: 'New project' }).click();
    const form = page.getByRole('dialog');
    await form.getByLabel('Name').fill('Website relaunch');
    await form.getByLabel(/^Keywords/).fill('homepage, checkout');
    await form.getByLabel(/^Monthly cap/).fill('250');
    await form.getByRole('button', { name: 'Save project' }).click();
    await expect(page.getByRole('heading', { name: 'Website relaunch' })).toBeVisible();

    await page.goto('/dashboard/calendar');
    await page.getByRole('button', { name: 'Connect Google Calendar' }).click();
    await expect(page.getByText('Google Calendar connected. 2 meetings imported.')).toBeVisible();
    expect(page.url()).not.toContain('calendar_');
    await page.goto('/dashboard/calendar');
    const selected = page.getByRole('region', { name: 'Selected day' });
    const openDay = async time => {
      const cell = page.getByRole('button', { name: new RegExp(`^${longDay(time)}, 1 meeting,`) });
      await page.getByRole('button', { name: 'Today' }).click();
      if (localDay(time) > localDay(Date.now()) && !await cell.count()) await page.getByRole('button', { name: 'Next month' }).click();
      await cell.click();
    };
    await openDay(planned);
    await expect(selected.getByRole('listitem')).toHaveCount(1);
    await expect(selected).toContainText('Night handover');
    await expect(selected).toContainText('$105.25'); // 0.5 h x (120.50 + 90)
    await openDay(started);
    await expect(selected.getByRole('heading', { name: 'Homepage kickoff' })).toBeVisible();

    // By hand: 0.75 h x (120.50 + 90 + 75) = 214.125
    const cost = '$214.13';
    await expect(selected).toContainText(cost);
    await selected.getByText('How this cost was worked out').click();
    await expect(selected.getByText('45m × $285.50/h in total = $214.13')).toBeVisible();
    for (const path of ['projects', 'budgets', 'reports', '', 'command-center']) {
      await page.goto(`/dashboard/${path}`);
      await expect(page.locator('.dashboard-viewport').getByText(cost).first(), path || 'home').toBeVisible();
    }
    await page.goto('/dashboard/alerts');
    await expect(page.getByRole('region', { name: 'Active alerts' })).toContainText('Website relaunch');

    // A raise does not rewrite what the past meeting cost.
    await page.goto('/dashboard/teams');
    await page.getByRole('button', { name: 'Edit Ada' }).click();
    await page.getByRole('dialog').getByLabel(/^Rate per hour/).fill('200');
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('$200/h')).toBeVisible();
    await google({ events: [{ id: 'b', status: 'cancelled', start: {}, end: {} }] });
    await page.goto('/dashboard/calendar');
    await openDay(planned);
    await expect(selected).toContainText('$145'); // 0.5 h x (200 + 90)
    await page.getByRole('button', { name: 'Update now' }).click();
    await expect(page.getByText('Calendar updated: 1 removed.')).toBeVisible();
    await expect(selected).toContainText('No meetings on this day.');
    await openDay(started);
    await expect(selected).toContainText(cost);
  });

  test('a meeting logged by hand waits in the queue until it has a project', async ({ page, request, supabaseState }) => {
    await clearMeetingCosts(request);
    await page.goto('/dashboard/projects');
    await page.getByRole('button', { name: 'New project' }).click();
    await page.getByRole('dialog').getByLabel('Name').fill('Hiring');
    await page.getByRole('button', { name: 'Save project' }).click();
    await expect(page.getByRole('heading', { name: 'Hiring' })).toBeVisible();
    await page.goto('/dashboard/calendar');
    for (let i = 0; i < 2; i++) {
      await page.getByRole('button', { name: 'Log a meeting' }).click();
      const form = page.getByRole('dialog');
      await form.getByLabel('Title', { exact: true }).fill('Panel chat');
      await form.getByLabel('Start').fill('00:00');
      await form.getByLabel('Minutes').fill('40');
      await form.getByLabel('People').fill('3');
      await form.getByRole('button', { name: 'Save meeting' }).click();
      await expect(form).toBeHidden();
    }
    await expect(page.getByRole('region', { name: 'Selected day' })).toContainText('$300 in total'); // 2 x (40/60 h x 3 x 75)
    await page.goto('/dashboard/attribution');
    await page.getByLabel('Project for Panel chat').first().selectOption('Hiring');
    await page.getByRole('button', { name: 'Save the project for Panel chat' }).first().click();
    await expect(page.getByText('Saved, also for 1 more with the same title.')).toBeVisible();
    await expect(page.getByText('Nothing to review.')).toBeVisible();
    expect((await supabaseState()).tables.meetings.map(meeting => meeting.ai_project)).toEqual(['Hiring', 'Hiring']);
  });

  test('cost settings are saved to the account', async ({ page, request }) => {
    await clearMeetingCosts(request);
    await page.goto('/dashboard/settings/ai');
    await expect(page.getByRole('switch', { name: 'Ask AI about the rest' })).toBeDisabled(); // no key on this server
    await page.getByLabel('Default hourly rate per person ($)').fill('82.5');
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.getByText('Settings saved.')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Default hourly rate per person ($)')).toHaveValue('82.5');
    await page.goto('/dashboard/live-ticker');
    await expect(page.getByText('Default $82.50/h')).toBeAttached();
    await clearMeetingCosts(request);
  });
});

test('an Excel file can be imported for a campaign, and a broken one is explained', async ({ page }) => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet([
    { Email: 'ada@example.invalid', 'Start Date': 'Monday' }, { Email: 'not an address', 'Start Date': '' },
  ]), 'People');
  await page.goto('/dashboard/templates/email-body');
  const upload = page.locator('input[type=file][accept*=xls]').first();
  await upload.setInputFiles({ name: 'people.xlsx', mimeType: 'application/octet-stream', buffer: XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) });
  await expect(page.getByText(/1 valid/).first()).toBeVisible();
  await upload.setInputFiles({ name: 'broken.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('PK\u0003\u0004 not a workbook') });
  await expect(page.getByText(/Could not read "broken.xlsx"/)).toBeVisible();
});

test('a refused account link explains why', async ({ page }) => {
  await page.goto('/dashboard?error=server_error&error_code=identity_already_exists&error_description=Identity+is+already+linked+to+another+user');
  await expect(page.getByText('Identity is already linked to another user')).toBeVisible();
});

for (const timezoneId of ['Asia/Kolkata', 'America/Los_Angeles']) {
  test.describe(`in ${timezoneId}`, () => {
    test.use({ timezoneId });
    test('a form is scheduled for the day that was picked, with only the keyboard', async ({ page, seed, supabaseState }) => {
      await seed({ form_drafts: [draftRow()] });
      await page.goto('/dashboard/templates/drafts');
      await page.getByRole('button', { name: 'Summer internship' }).press('Enter');
      await page.locator('.drafts-sidebar-panel').getByRole('button', { name: 'Schedule', exact: true }).press('Enter');
      const year = new Date().getFullYear() + 1;
      for (const [i, day] of [[0, 14], [1, 20]]) {
        const calendar = page.locator('.custom-calendar-widget').nth(i);
        const date = calendar.getByRole('button', { name: `June ${day}, ${year}` });
        for (let month = 0; month < 18 && !await date.count(); month++) await calendar.getByRole('button', { name: 'Next month' }).press('Enter');
        await date.press('Enter');
        await expect(date).toHaveAttribute('aria-pressed', 'true');
      }
      await page.getByRole('button', { name: 'Schedule Activation' }).press('Enter');
      await expect(page.getByText('Goes live at:')).toBeVisible();
      const [saved] = (await supabaseState()).tables.form_drafts;
      const localDate = value => new Date(value).toLocaleDateString('en-CA', { timeZone: timezoneId });
      expect([localDate(saved.goes_live_at), localDate(saved.expires_at)]).toEqual([`${year}-06-14`, `${year}-06-20`]);
    });
  });
}
