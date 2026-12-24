// The features people would actually use, driven through the UI against the
// real API, and checked again after a reload so "it saved" means it saved.
import { test, expect } from '@playwright/test';
import { signIn, API_URL, OWNER, OTHER } from './helpers.js';

const unique = (name) => `${name} ${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const main = (page) => page.locator('main.dashboard-viewport');

test('a wrong password is refused with a clear message', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(OWNER.email);
  await page.getByLabel('Password').fill('not-the-password');
  await page.getByRole('button', { name: 'Sign In with Email' }).click();
  await expect(page.getByRole('alert')).toContainText('Invalid login credentials');
  await expect(page).toHaveURL(/\/login$/);
});

test('project, time budget, meeting and alert are connected', async ({ page }) => {
  const project = unique('Apollo');
  const meeting = unique('Planning');
  await signIn(page);

  await page.goto('/dashboard/projects');
  await page.getByRole('button', { name: 'New project' }).first().click();
  await page.getByLabel('Name', { exact: true }).fill(project);
  await page.getByLabel('Code', { exact: true }).fill(project.slice(-8));
  await page.getByLabel(/Monthly time budget \(hours, optional\)/).fill('2');
  await page.locator('form button[type=submit]').click();
  await expect(main(page)).toContainText(project);

  // 1 hour x 2 people = 2 person-hours = 100% of the budget
  await page.goto('/dashboard/calendar');
  await page.getByRole('button', { name: 'Add meeting' }).click();
  await page.getByLabel('Title').fill(meeting);
  await page.getByLabel('Length (minutes)').fill('60');
  await page.getByLabel('Attendees').fill('2');
  await page.locator('form select').selectOption({ label: project });
  await page.locator('form button[type=submit]').click();
  await expect(main(page)).toContainText(meeting);
  await page.reload();
  await expect(main(page).getByText(meeting).first()).toBeVisible();

  await page.goto('/dashboard/budgets');
  const row = main(page).locator('tr, li, .home-card').filter({ hasText: project }).last();
  await expect(row).toContainText('100%');

  // The alert leads to the budget; resolving it can be taken back.
  await page.goto('/dashboard/alerts');
  const alert = main(page).locator('.time-inbox > li').filter({ hasText: project });
  await expect(alert.getByRole('link', { name: /^Open budgets/ })).toHaveAttribute('href', '/dashboard/budgets');
  await alert.getByRole('button', { name: /^Mark resolved/ }).click();
  await expect(alert).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(alert).toHaveCount(1);
  await page.reload();
  await expect(alert).toHaveCount(1);
  await alert.getByRole('button', { name: /^Mark resolved/ }).click();
  await expect(alert).toHaveCount(0);
  await page.reload();
  await expect(main(page).getByRole('button', { name: new RegExp(`^Open again: .*${project}`) })).toBeVisible();
});

test('a published form collects a candidate from a signed-out visitor', async ({ page, browser }) => {
  const title = unique('Internship');
  const applicant = unique('Asha');
  await signIn(page);

  await page.goto('/dashboard/templates/student');
  await page.locator('#tb-form-title').fill(title);
  await page.getByRole('button', { name: /save/i }).first().click();

  await page.goto('/dashboard/templates/drafts');
  await main(page).getByText(title).first().click();
  const activated = page.waitForResponse((r) => r.url().endsWith('/activate') && r.request().method() === 'PUT');
  await main(page).getByRole('button', { name: 'Activate & Generate Link' }).click();
  const activation = await (await activated).json();
  expect(activation.error).toBeUndefined();
  const id = activation.draft.draftId;

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/form/${encodeURIComponent(title)}/${id}`);
  await expect(visitor.getByRole('heading', { name: title })).toBeVisible();
  for (const input of await visitor.locator('form input:not([type=radio]):not([type=checkbox]), form textarea').all()) {
    const [type, label] = [await input.getAttribute('type'), await input.evaluate((e) => e.labels?.[0]?.textContent || '')];
    if (/full name/i.test(label)) await input.fill(applicant);
    else if (type === 'email') await input.fill(`${applicant.split(' ')[1]}@college.edu`);
    else if (type === 'url') await input.fill('https://example.com/asha');
    else if (type === 'date') await input.fill('2026-12-01');
    else await input.fill('Sample answer');
  }
  for (const select of await visitor.locator('form select').all()) await select.selectOption({ index: 1 });
  await visitor.getByRole('button', { name: 'Submit form' }).click();
  await expect(visitor.getByText('Application received')).toBeVisible();

  await page.goto('/dashboard/sourcing');
  await main(page).getByRole('link', { name: applicant }).click();
  const panel = page.getByRole('dialog', { name: applicant });
  await expect(panel).toContainText('Sample answer');

  // An interview is booked beside the candidate, and shows on Interviews.
  await panel.getByRole('button', { name: 'Book interview' }).click();
  await panel.locator('form.hire-form button[type=submit]').click();
  await expect(panel.getByText(/no invitation was sent: no email account is connected/)).toBeVisible();
  await expect(panel.getByLabel('Status')).toHaveValue('interview');
  await page.reload(); // the open candidate is in the address
  await expect(panel.getByLabel('Status')).toHaveValue('interview');
  await expect(panel.getByRole('link', { name: `Join the interview with ${applicant}` })).toHaveAttribute('href', /^https:\/\/meet\.jit\.si\/leddger-asha-/);
  await page.goto('/dashboard/meet');
  await main(page).getByRole('link', { name: applicant, exact: true }).click();
  await expect(panel).toBeVisible();
});

test('an encrypted application reaches the recruiter and only they can read it', async ({ page, browser }) => {
  const idea = unique('Solar tracker');
  await signIn(page);
  await page.goto('/recruiter');
  await page.getByRole('button', { name: /submissions/i }).first().click();
  const created = page.waitForResponse((r) => r.url().endsWith('/api/recruiter/codes') && r.request().method() === 'POST');
  await page.getByRole('button', { name: /generate/i }).first().click();
  const { code } = (await (await created).json()).code;

  const candidate = await (await browser.newContext()).newPage();
  await signIn(candidate, OTHER);
  await candidate.goto('/candidate-flow');
  await candidate.getByLabel('Recruiter code').fill('REC-AAAAAAAAAA');
  await candidate.getByRole('button', { name: /verify/i }).click();
  await expect(candidate.getByRole('alert')).toBeVisible();
  await candidate.getByLabel('Recruiter code').fill(code);
  await candidate.getByRole('button', { name: /verify/i }).click();
  await candidate.getByLabel('Project Idea').fill(idea);
  await candidate.getByLabel('Working Procedure').fill('Build, measure, repeat');
  await candidate.getByLabel(/Years of Experience/).fill('2');
  await expect(candidate.getByRole('button', { name: 'Connect GitHub' })).toHaveCount(0);
  const sent = candidate.waitForRequest((r) => r.url().endsWith('/submissions') && r.method() === 'POST');
  await candidate.locator('form button[type=submit]').click();
  expect((await sent).postData(), 'plain text never leaves the browser').not.toContain(idea);
  await expect(candidate.locator('form')).toHaveCount(0);

  await page.getByRole('button', { name: /refresh/i }).first().click();
  await page.getByRole('button', { name: /decrypt/i }).first().click();
  await expect(page.locator('body')).toContainText(idea);
});

test('team members can be added and removed', async ({ page }) => {
  const name = unique('Ravi');
  await signIn(page);
  await page.goto('/dashboard/teams');
  await page.getByRole('button', { name: 'Add member' }).first().click();
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.locator('form button[type=submit]').click();
  await expect(main(page)).toContainText(name);
  await page.reload();
  await expect(main(page)).toContainText(name);
  await page.getByRole('button', { name: `Remove ${name}` }).click();
  await expect(main(page)).not.toContainText(name);
});

test('one account can never read or change another account\'s data', async ({ page, request }) => {
  const title = unique('Private');
  const tokenFor = async (user) => {
    await signIn(page, user);
    const token = await page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.startsWith('sb-') && k.endsWith('-auth-token'));
      return JSON.parse(localStorage.getItem(key)).access_token;
    });
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    return { Authorization: `Bearer ${token}` };
  };
  const owner = await tokenFor(OWNER);
  const other = await tokenFor(OTHER);

  const draft = await (await request.post(`${API_URL}/api/drafts`, { headers: owner, data: { title, config: {}, templateType: 'student' } })).json();
  const { meeting } = await (await request.post(`${API_URL}/api/meetings`, {
    headers: owner, data: { title, startTime: new Date().toISOString(), durationMinutes: 30, attendees: [], aiProject: 'Private' },
  })).json();
  expect(draft.draftId && meeting.id).toBeTruthy();

  for (const path of ['/api/drafts', '/api/meetings', '/api/candidates', '/api/submissions', '/api/projects', '/api/export?scope=meetings&format=json']) {
    const res = await request.get(`${API_URL}${path}`, { headers: other });
    expect(res.status(), path).toBe(200);
    expect(await res.text(), path).not.toContain(title);
  }
  await request.delete(`${API_URL}/api/meetings/${meeting.id}`, { headers: other });
  await request.delete(`${API_URL}/api/drafts/${draft.draftId}`, { headers: other });
  expect(await (await request.get(`${API_URL}/api/meetings`, { headers: owner })).text()).toContain(title);
  expect(await (await request.get(`${API_URL}/api/drafts`, { headers: owner })).text()).toContain(title);

  for (const path of ['/api/drafts', '/api/meetings', '/api/user/export', '/api/email/campaigns']) {
    expect((await request.get(`${API_URL}${path}`)).status(), `${path} without sign-in`).toBe(401);
  }
});
