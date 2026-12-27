// Settings, sign-in and the legal pages: what is saved, what a connection says
// about itself, how the pages look, and leaving for good.
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { LEAVING, OTHER, OWNER, SETTINGS, addSender, api, mailbox, signIn, unreadable as measure, watchProblems } from './helpers.js';
import { GOOGLE_PORT, SMTP_PORT, SUPABASE_PORT, WEB_PORT } from './ports.mjs';

const SUPABASE = `http://127.0.0.1:${SUPABASE_PORT}`;
const main = (page) => page.locator('main');
const card = (page, title) => page.locator('.ui-card').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
/** Measured when nothing moves: a message that fades in is pale for a moment. */
const unreadable = async (page) => {
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));
  return measure(page);
};
const look = (page, choices) => page.evaluate((c) => localStorage.setItem('appearance', JSON.stringify(c)), choices);
const density = (page) => page.evaluate(() => document.documentElement.dataset.density);
const paper = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const google = (request, data) => request.post(`http://127.0.0.1:${GOOGLE_PORT}/__set`, { data });

test.describe('settings', () => {
  test.describe.configure({ mode: 'serial' });

  test('name, departments and AI settings save at once, and can be undone', async ({ page }) => {
    const problems = watchProblems(page);
    await signIn(page, SETTINGS);
    await page.goto('/dashboard/settings/profile');
    const name = page.getByLabel('Name', { exact: true });
    await name.fill('  Sam   Rivera ');
    await name.press('Enter');
    await expect(page.getByText('Your name is now Sam Rivera.')).toBeVisible();
    await expect(page.locator('.frame-side')).toContainText('Sam Rivera');
    await page.reload();
    await expect(name).toHaveValue('Sam Rivera');
    await expect(page.locator('.frame-side'), 'the menu knows it after a reload').toContainText('Sam Rivera');

    await page.goto('/dashboard/settings/departments');
    const add = async (text) => { await page.getByLabel('New department').fill(text); await page.keyboard.press('Enter'); };
    await add('Design');
    await expect(page.getByText('Design was added.')).toBeVisible();
    await add('design');
    await expect(page.getByText('design is already in the list.')).toBeVisible();
    await add('People operations');
    await expect(page.getByText('People operations was added.')).toBeVisible();
    await page.getByRole('button', { name: 'Remove Design' }).click();
    await expect(page.getByRole('heading', { name: '1 department' })).toBeVisible();
    const undo = (text) => page.locator('.ui-toast').filter({ hasText: text }).getByRole('button', { name: 'Undo' }).click();
    await undo('Design was removed.');
    await expect(page.getByText('Changed back.')).toBeVisible();
    const kept = async () => (await api(page, '/user/departments', undefined, 'get')).departments;
    expect(await kept()).toEqual(['Design', 'People operations']);
    // Undoing an older change keeps the newer one.
    await add('Legal');
    await expect(page.getByText('Legal was added.')).toBeVisible();
    await add('Finance');
    await expect(page.getByText('Finance was added.')).toBeVisible();
    await undo('Legal was added.');
    await expect.poll(kept).toEqual(['Design', 'People operations', 'Finance']);

    await page.goto('/dashboard/settings/ai');
    const level = page.getByLabel('Ask me when it is less sure than');
    await expect(level).toHaveValue('70');
    await level.selectOption('90');
    await expect(page.getByText('You are asked below 90%.')).toBeVisible();
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(level).toHaveValue('70');
    await expect(page.getByText('Changed back.')).toBeVisible();
    await level.selectOption('30');
    await expect(page.getByText('You are asked below 30%.')).toBeVisible();
    await page.reload();
    await expect(level).toHaveValue('30');
    // The number is what the server goes by.
    await api(page, '/projects', { name: 'Harbour', code: 'HAR' });
    const meeting = await api(page, '/meetings', { title: 'Harbour kickoff', startTime: new Date().toISOString(), endTime: new Date(Date.now() + 36e5).toISOString(), durationMinutes: 60, attendees: [{ name: 'A' }] });
    expect((meeting.meeting || meeting).requires_human_review).toBe(false);
    expect(problems).toEqual([]);
  });

  test('a change that is not saved goes back to what it was', async ({ page }) => {
    await signIn(page, SETTINGS);
    await page.goto('/dashboard/settings/departments');
    await page.route('**/api/user/departments', (route) => (route.request().method() === 'POST' ? route.fulfill({ status: 500, json: { error: 'Failed to save departments' } }) : route.continue()));
    await page.getByRole('button', { name: 'Remove Design' }).click();
    await expect(page.getByText('Failed to save departments')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove Design' })).toBeVisible();
  });

  test('a Gemini key is tested, kept in this browser and used', async ({ page, request }) => {
    await signIn(page, SETTINGS);
    await page.goto('/dashboard/settings/ai');
    const gemini = card(page, 'Google Gemini');
    await expect(gemini).toContainText('No key');
    await gemini.getByRole('button', { name: 'Test key' }).click();
    await expect(gemini.getByRole('alert')).toContainText('Paste a key first.');
    await google(request, { aiKeyStatus: 400 });
    await gemini.getByLabel('Your own key').fill('wrong-key');
    await gemini.getByRole('button', { name: 'Test key' }).click();
    await expect(gemini.getByRole('alert')).toContainText('Google does not accept this key.');
    await google(request, { aiKeyStatus: 200 });
    await gemini.getByLabel('Your own key').fill('right-key-1234');
    await gemini.getByRole('button', { name: 'Save key' }).click();
    await expect(gemini).toContainText('The key works.');
    await expect(gemini).toContainText('Key ending in 1234');
    await expect(gemini).not.toContainText('right-key');

    // Adding a meeting by hand sends it along.
    await page.goto('/dashboard/calendar');
    await page.getByRole('button', { name: 'Add meeting' }).first().click();
    await page.getByRole('dialog').getByLabel('Title').fill('Something new');
    const sent = page.waitForRequest((r) => r.url().endsWith('/api/meetings') && r.method() === 'POST');
    await page.getByRole('dialog').locator('button[type=submit]').click();
    expect((await sent).headers()['x-gemini-api-key']).toBe('right-key-1234');

    await page.goto('/dashboard/settings/ai');
    await gemini.getByRole('button', { name: 'Remove key' }).click();
    await expect(gemini).toContainText('No key');
    expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('right-key');
  });

  test('a sender is connected with Google or by hand, tested, and shows how the test went', async ({ page, request }) => {
    await signIn(page, SETTINGS);
    await google(request, { email: 'studio@example.invalid' });
    await page.goto('/dashboard/settings/email');
    await expect(main(page)).toContainText('Connect the address you send from');
    await page.getByRole('button', { name: 'Connect with Google' }).click();
    await expect(page.getByText(/is connected\. Send a test email next\./)).toBeVisible();
    expect(page.url(), 'the grant is not left in the address').not.toContain('sender_');
    const [{ email }] = (await api(page, '/email/accounts', undefined, 'get')).accounts;
    const row = (address) => page.locator('.set-row').filter({ hasText: address });
    await expect(row(email)).toContainText('Not tested');
    await page.getByRole('button', { name: `Send a test email from ${email}` }).click();
    await expect(row(email)).toContainText('Works');

    // One that the mail server refuses says so, and keeps saying so.
    await addSender(page, 'refused-sender@e2e.test');
    await page.reload();
    await page.getByRole('button', { name: 'Send a test email from refused-sender@e2e.test' }).click();
    await expect(row('refused-sender')).toContainText('Does not work');
    await page.reload();
    await expect(row('refused-sender')).toContainText('Does not work');

    // By hand, through the dialog that writing an email uses too.
    await page.getByRole('button', { name: 'Use an app password' }).click();
    const dialog = page.getByRole('dialog');
    const to = `studio-${Date.now()}@e2e.test`;
    await dialog.getByLabel('Email address').fill(to);
    await dialog.getByLabel('App password').fill('e2e');
    await dialog.getByText('Not a Gmail address').click();
    await dialog.getByLabel('Mail server').fill('127.0.0.1');
    await dialog.getByLabel('Port').fill(String(SMTP_PORT));
    await dialog.getByRole('button', { name: 'Add sender' }).click();
    await page.getByRole('button', { name: `Send a test email from ${to}` }).click();
    await expect(row(to)).toContainText('Works');
    expect((await mailbox(to)).map((m) => m.subject)).toEqual(['LedgerAI test email']);

    await page.getByRole('button', { name: `Change ${to}` }).click();
    await dialog.getByLabel('Label').fill('Events');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(row(to)).toContainText('Events');
    await expect(row(to), 'a new label does not undo the test').toContainText('Works');

    await page.getByRole('button', { name: `Make ${to} the default` }).click();
    await expect(row(to)).toContainText('Default');
    await page.getByRole('button', { name: 'Undo' }).last().click();
    await expect(row(email)).toContainText('Default');
    await page.getByRole('button', { name: 'Remove refused-sender@e2e.test' }).click();
    await dialog.getByRole('button', { name: 'Remove sender' }).click();
    await expect(row('refused-sender')).toHaveCount(0);
  });

  test('each connection shows its true state', async ({ page }) => {
    await signIn(page, SETTINGS);
    await page.goto('/dashboard/settings/integrations');
    await expect(main(page).locator('.ui-card')).toHaveCount(4);
    await expect(card(page, 'Google Meet')).toContainText('Not connected');
    await expect(card(page, 'Interview recorder')).toContainText('Not connected');
    await expect(card(page, 'Google Calendar')).toContainText('Not connected');
    await expect(card(page, 'Google Drive')).toContainText('Not connected');
    await expect(main(page)).not.toContainText(/Cloudinary/i);

    const on = { available: true, connected: true, email: 'me@example.invalid', connectedAt: new Date(), lastSavedAt: new Date(Date.now() - 5 * 60_000) };
    const states = [
      [{ json: on }, 'Connected', 'Connected as me@example.invalid. Last file saved 5 min ago.'],
      [{ json: { ...on, lastSavedAt: null } }, 'Connected', 'No file saved yet.'],
      [{ json: { ...on, needsReconnect: true } }, 'Needs attention', 'Google no longer accepts this connection.'],
      [{ json: { ...on, unchecked: true } }, 'Not checked', 'Google did not answer just now.'],
      [{ json: { available: false, connected: false } }, 'Not set up', 'not set up on this server'],
      [{ status: 500, json: { error: 'The server is busy.' } }, 'Not checked', 'The server is busy.'],
    ];
    for (const [answer, word, text] of states) {
      await page.unroute('**/api/google-drive/status');
      await page.route('**/api/google-drive/status', (route) => route.fulfill(answer));
      await page.reload();
      await expect(card(page, 'Google Drive').locator('.ui-badge')).toHaveText(word);
      await expect(card(page, 'Google Drive')).toContainText(text);
    }
    await page.route('**/api/google-calendar/status', (route) => route.fulfill({ json: { available: true, connected: true, lastError: 'Google Calendar needs to be connected again.', needsReconnect: true } }));
    await page.reload();
    await expect(card(page, 'Google Calendar').locator('.ui-badge')).toHaveText('Needs attention');
    await expect(card(page, 'Google Calendar').getByRole('button', { name: 'Reconnect' })).toBeVisible();
  });

  test('density and motion change at once and stay; there is one theme', async ({ page }) => {
    await signIn(page, SETTINGS);
    await page.goto('/dashboard/settings/appearance');
    const before = await paper(page);
    await page.emulateMedia({ colorScheme: 'dark' });
    expect(await paper(page), 'the same on a device that is set to dark').toBe(before);
    await expect(page.getByRole('radio')).toHaveCount(4);
    await expect(main(page)).not.toContainText(/theme|dark/i);
    const height = () => page.evaluate(() => {
      const probe = document.body.appendChild(Object.assign(document.createElement('button'), { className: 'ui-btn' }));
      const { height: h } = probe.getBoundingClientRect();
      probe.remove();
      return h;
    });
    const roomy = await height();
    await page.getByLabel('Compact').check();
    expect(await height()).toBeLessThan(roomy);
    expect(await height(), 'still large enough to hit').toBeGreaterThanOrEqual(24);

    // From the first paint, before any of our own files have run.
    await page.route(/assets\/.*\.js/, (route) => route.abort());
    await page.reload({ waitUntil: 'commit' });
    await expect.poll(() => density(page)).toBe('compact');
    await page.unroute(/assets\/.*\.js/);
    await page.goto('/dashboard/settings/appearance');
    await expect(page.getByLabel('Compact')).toBeChecked();

    await page.getByLabel('Less motion').check();
    const motion = await page.evaluate(() => {
      const probe = document.body.appendChild(document.createElement('div'));
      probe.style.cssText = 'transition: opacity 3s; animation: ui-spin 3s infinite';
      const { transitionDuration, animationDuration, animationIterationCount } = getComputedStyle(probe);
      probe.remove();
      return [parseFloat(transitionDuration) < 0.01, parseFloat(animationDuration) < 0.01, animationIterationCount];
    });
    expect(motion).toEqual([true, true, '1']);
  });

  test('what other people see keeps its look on a compact page', async ({ page }) => {
    await signIn(page, SETTINGS);
    await look(page, { density: 'compact' });
    const { draftId } = await api(page, '/drafts', { title: 'Roomy form', templateType: 'student', config: { toggles: { fullName: true } } });
    await api(page, `/drafts/${draftId}/activate`, { expiresAt: new Date(Date.now() + 86_400_000).toISOString() }, 'put');
    const room = (selector) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).getPropertyValue('--space-5').trim());
    await page.goto('/dashboard/forms/builder?start=employee');
    await expect(page.locator('.form-page').first()).toBeVisible();
    expect([await room('main'), await room('.form-page')]).toEqual(['16px', '24px']);
    await page.goto(`/form/roomy/${draftId}`);
    await expect(page.locator('.form-paper-title')).toBeVisible();
    expect(await room('.form-page')).toBe('24px');
  });
});

const PAGES = ['', '/calendar', '/command-center', '/projects', '/teams', '/attribution', '/live-ticker', '/budgets', '/alerts', '/forms', '/forms/builder?start=employee', '/sourcing', '/meet', '/email', '/sent', '/schedule', '/roster-studio', '/files', '/analysis', '/template-analytics', '/reports', '/export', '/knowledge-base',
  ...['profile', 'departments', 'email', 'ai', 'integrations', 'appearance', 'security'].map((one) => `/settings/${one}`)];
for (const part of [0, 1, 2]) {
  test(`every page can be read, also when it is compact, part ${part + 1}`, async ({ page }) => {
    test.setTimeout(90_000);
    await signIn(page, OWNER);
    await look(page, { density: 'compact' });
    for (const path of PAGES.filter((_, i) => i % 3 === part)) {
      await page.goto(`/dashboard${path}`);
      await expect(main(page).getByRole('heading', { level: 1 }).first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      expect(await density(page)).toBe('compact');
      expect(await unreadable(page), path).toEqual([]);
    }
  });
}

test('settings, sign-in and legal pages fit a phone and can be read in both densities', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/login');
  const fits = () => page.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('main')].map((m) => m.scrollWidth - m.clientWidth)));
  const both = async (paths) => {
    for (const choice of ['comfortable', 'compact']) {
      await look(page, { density: choice });
      for (const path of paths) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
        await page.waitForLoadState('networkidle');
        expect(await density(page)).toBe(choice);
        expect(await fits(), path).toBeLessThanOrEqual(0);
        expect(await unreadable(page), `${path} ${choice}`).toEqual([]);
      }
    }
  };
  await both(['/login', '/login?new', '/login?reset', '/reset-password', '/privacy', '/terms']);
  await signIn(page, OTHER);
  await both(PAGES.filter((p) => p.startsWith('/settings')).map((p) => `/dashboard${p}`));
});

test('a forgotten password: the same answer for everybody, and a link that leads to a new one', async ({ page, request }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Forgot your password?' }).click();
  await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
  const asked = [];
  page.on('request', (r) => { if (r.url().includes('/recover') && r.method() === 'POST') asked.push(decodeURIComponent(r.url())); });
  for (const email of ['nobody@e2e.test', LEAVING.email]) {
    await page.getByLabel('Email').fill(email);
    await page.getByRole('button', { name: 'Send the link' }).click();
    await expect(page.getByRole('status')).toHaveText(`If ${email} has an account, a link is on its way. Look in your spam folder too.`);
  }
  expect(asked).toHaveLength(2);
  expect(asked[0]).toContain(`redirect_to=http://127.0.0.1:${WEB_PORT}/dashboard`);

  const { hash } = await (await request.get(`${SUPABASE}/auth/v1/e2e/recovery-link?email=${LEAVING.email}`)).json();
  await page.goto(`/dashboard#${hash}`);
  await expect(page.getByRole('heading', { name: 'Choose a new password' })).toBeVisible();
  await expect(page.locator('.account')).toContainText(LEAVING.email);
  await page.getByLabel('New password').fill('too short');
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByRole('alert')).toHaveText('Use at least 12 characters.');
  await page.getByLabel('New password').fill('four words in a row');
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText('Your password was changed.')).toBeVisible();

  // An old link says what happened.
  await page.evaluate(() => localStorage.clear());
  await page.goto('/privacy');
  await page.goto('/dashboard#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
  await expect(page.getByRole('alert')).toHaveText('This link has expired or was used before. Ask for a new one.');
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/reset-password');
  await page.getByRole('link', { name: 'Ask for a new link' }).click();
  await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
});

test('the services LedgerAI works with are shown with their own logos', async ({ page }) => {
  const logos = (scope) => expect.poll(() => scope.locator('.ui-brand').evaluateAll((all) => all.map((img) => (img.complete && img.naturalWidth && img.offsetWidth ? new URL(img.src).pathname.slice(8, -4) : `missing ${img.src}`))));
  await page.goto('/');
  await page.locator('.landing-end').scrollIntoViewIfNeeded();
  await logos(page).toEqual(['github', 'google', 'github']);
  await page.goto('/login');
  await logos(page).toEqual(['google', 'github']);
  await signIn(page, OTHER);
  await page.goto('/dashboard/settings/integrations');
  for (const [title, name] of [['Google Calendar', 'google-calendar'], ['Google Meet', 'google-meet'], ['Google Drive', 'google-drive']]) await logos(card(page, title).locator('h2')).toEqual([name]);
  await page.goto('/dashboard/settings/security');
  await logos(main(page)).toEqual(['google', 'github']);
  await page.goto('/dashboard/settings/ai');
  await logos(main(page)).toEqual(['gemini']);
});

test('signing in and up says what is wrong and what to do', async ({ page }) => {
  await page.goto('/login');
  const alert = page.getByRole('alert');
  const send = (name) => page.getByRole('button', { name, exact: true }).click();
  await send('Sign in');
  await expect(alert).toHaveText('Enter your email address.');
  await expect(alert).toBeFocused();
  await page.getByLabel('Email').fill('unconfirmed@e2e.test');
  await page.getByLabel('Password', { exact: true }).fill('unconfirmed-pass');
  await page.getByRole('button', { name: 'Show what is typed' }).click();
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text');
  await send('Sign in');
  await expect(alert).toContainText('Confirm your email address first');
  await send('Send the email again');
  await expect(page.getByRole('status')).toHaveText('We sent the email to unconfirmed@e2e.test again.');

  await send('Create an account');
  await page.getByLabel('Email').fill('someone@e2e.test');
  await page.getByLabel('Password', { exact: true }).fill('short');
  await send('Create account');
  await expect(alert).toHaveText('Use at least 12 characters for the password.');
  await page.getByLabel('Password', { exact: true }).fill('four words in a row');
  await send('Create account');
  await expect(page.getByRole('status')).toContainText('We sent an email to someone@e2e.test.');

  await page.route('**/auth/v1/token**', (route) => route.abort());
  await page.getByLabel('Password', { exact: true }).fill('four words in a row');
  await send('Sign in');
  await expect(alert).toContainText('could not be reached', { timeout: 15_000 });
});

test('the legal pages say when they changed, and make none of the old claims', async ({ page }) => {
  for (const path of ['/privacy', '/terms']) {
    await page.goto(path);
    await expect(page.locator('time')).toHaveText(/^\d+ \w+ 20\d\d$/);
    await expect(page.locator('body')).not.toContainText(/military|local encryption|AI-powered secure/i);
    for (const link of await page.locator('.legal-nav a').all()) {
      await expect(page.locator(await link.getAttribute('href'))).toHaveCount(1);
    }
  }
  await page.goto('/privacy');
  for (const text of ['Limited Use', 'Google Gemini', 'every 15 minutes', 'Supabase and MongoDB', 'Cloudinary']) await expect(page.locator('.legal')).toContainText(text);
});

// A code by email needs a real mailbox, so the test puts a code it knows where the server keeps them.
async function knownCode(page, request, user) {
  process.env.ENCRYPTION_KEY = 'ab'.repeat(32);
  const { hmacHash } = createRequire(import.meta.url)('../server/utils/crypto.js');
  await page.route('**/api/user/send-otp', async (route) => {
    const { action } = route.request().postDataJSON();
    await request.post(`${SUPABASE}/rest/v1/otp_challenges?on_conflict=user_id,action`, {
      headers: { Prefer: 'resolution=merge-duplicates' },
      data: { user_id: user, action, otp_hash: hmacHash('246810'), attempts: 0, locked_until: null, expires_at: new Date(Date.now() + 300_000).toISOString() },
    });
    await route.fulfill({ json: { success: true } });
  });
}

test('download a copy, delete the data, then the account', async ({ page, request }) => {
  test.setTimeout(60_000);
  const user = { email: 'goodbye@e2e.test', password: 'goodbye-pass' };
  await signIn(page, user);
  const userId = await page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.endsWith('-auth-token')))).user.id);
  await knownCode(page, request, userId);
  await api(page, '/projects', { name: 'Last project', code: 'LAST' });
  await addSender(page, 'goodbye-sender@e2e.test');
  await page.evaluate(() => localStorage.setItem('GEMINI_API_KEY', 'mine'));
  await page.goto('/dashboard/settings/security');

  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download a copy' }).click()]);
  const copy = JSON.parse(await readFile(await file.path(), 'utf8'));
  expect(copy.data.projects.map((p) => p.name)).toEqual(['Last project']);
  expect(copy.data.emailAccounts).toHaveLength(1);
  expect(JSON.stringify(copy)).not.toContain('appPassword');

  const dialog = page.getByRole('dialog');
  const steps = async (open, title) => {
    await page.getByRole('button', { name: open }).click();
    await expect(dialog.getByRole('heading', { name: title })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await dialog.getByRole('button', { name: 'Continue' }).click();
    await dialog.getByLabel(`Type ${user.email}`).fill('somebody@else.test');
    await dialog.getByRole('button', { name: 'Send me a code' }).click();
    await expect(dialog.getByRole('alert')).toContainText(user.email);
    await dialog.getByLabel(`Type ${user.email}`).fill(user.email);
    await dialog.getByRole('button', { name: 'Send me a code' }).click();
    await expect(dialog.getByRole('button', { name: /^Send another code in \d+ s$/ })).toBeDisabled();
  };
  await steps('Delete my data…', 'Delete my data');
  await dialog.getByLabel('Code from the email').fill('111111');
  await dialog.getByRole('button', { name: 'Delete my data' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Invalid or expired');
  expect((await api(page, '/projects', undefined, 'get')).projects).toHaveLength(1);
  expect(await unreadable(page)).toEqual([]);
  await dialog.getByLabel('Code from the email').fill('246810');
  await dialog.getByRole('button', { name: 'Delete my data' }).click();
  await expect(dialog).toContainText('Your account is still here');
  await dialog.getByRole('button', { name: 'Go to Today' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  expect((await api(page, '/projects', undefined, 'get')).projects).toEqual([]);
  expect((await api(page, '/email/accounts', undefined, 'get')).accounts).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem('GEMINI_API_KEY'))).toBeNull();

  await page.goto('/dashboard/settings/security');
  await steps('Delete my account…', 'Delete my account');
  await dialog.getByLabel('Code from the email').fill('246810');
  await dialog.getByRole('button', { name: 'Delete my account' }).click();
  await expect(dialog).toContainText('Your account was deleted');
  await dialog.getByRole('button', { name: 'Close' }).last().click();
  await expect(page).toHaveURL(/:\d+\/$/);
  await page.goto('/login');
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill(user.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('not right');
});
