// The Forms list, the builder, and the form a visitor fills in.
import { test, expect } from '@playwright/test';
import { API_URL, FORMS, api, signIn, unreadable, watchProblems } from './helpers.js';

test.describe.configure({ mode: 'default' }); // one account
const main = (page) => page.locator('main.dashboard-viewport');
const unique = (name) => `${name} ${Date.now().toString(36)}`;
const inHours = (n) => new Date(Date.now() + n * 3_600_000).toISOString();
const stored = async (page, id) => (await api(page, '/drafts', undefined, 'get')).drafts.find((d) => d.draftId === id);
const create = async (page, title, templateType, config) => (await api(page, '/drafts', { title, templateType, config })).draftId;
const publish = (page, id) => api(page, `/drafts/${id}/activate`, { expiresAt: inHours(24) }, 'put');
const visit = async (browser, url, size = { width: 360, height: 740 }) => {
  const visitor = await (await browser.newContext({ viewport: size, hasTouch: true })).newPage();
  await visitor.goto(url);
  return visitor;
};
const fits = (page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no sideways scroll').toBeLessThanOrEqual(0);
const send = (visitor) => visitor.getByRole('button', { name: 'Send answers' }).click();
const arrived = (visitor) => expect(visitor.getByRole('heading', { level: 1, name: 'Your answers were sent' })).toBeFocused();

const ANSWERS = {
  student: { 'Full Name': 'Asha Rao', 'College Email': 'asha@college.test' },
  employee: { 'Full Name': 'Ben Okafor', 'Company Email': 'ben@company.test' },
  team: { 'Team Name': 'Harbour', 'Team Lead': 'Lin', Department: 'Design', 'Team Objective / Charter': 'Ship it' },
};
for (const [kind, answers] of Object.entries(ANSWERS)) {
  test(`${kind}: from the template to an answer sent on a small phone`, async ({ page, browser }) => {
    const problems = watchProblems(page);
    const title = unique(`New ${kind} form`);
    await signIn(page, FORMS);
    await page.goto('/dashboard/forms');
    await page.getByRole('link', { name: 'New form' }).click();
    await main(page).getByRole('link', { name: new RegExp(`^${kind}`, 'i') }).click();
    await page.getByLabel('Form title').fill(title);
    await page.getByRole('button', { name: 'Publish', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Publish' }).click();
    await expect(dialog.getByRole('heading', { name: 'Your form is live' })).toBeVisible();
    const link = await dialog.getByRole('link', { name: 'Open the form' }).getAttribute('href');

    const visitor = await visit(browser, link);
    const visitorProblems = watchProblems(visitor);
    await expect(visitor).toHaveTitle(title);
    expect(await unreadable(visitor)).toEqual([]);
    for (const [label, value] of Object.entries(answers)) await visitor.getByLabel(label).fill(value);
    const button = await visitor.getByRole('button', { name: 'Send answers' }).boundingBox();
    expect(button.height).toBeGreaterThanOrEqual(48);
    expect(button.width).toBeGreaterThanOrEqual(320);
    const small = await visitor.locator('form :is(input:not([type=radio]), textarea, select, .form-option)').evaluateAll((all) => all.filter((el) => el.offsetHeight < 44 || parseFloat(getComputedStyle(el).fontSize) < 16).length);
    expect(small, 'every control can be hit with a finger, and does not make an iPhone zoom').toBe(0);
    await fits(visitor);
    await send(visitor);
    await arrived(visitor);
    expect(await unreadable(visitor)).toEqual([]);

    await page.goto('/dashboard/forms?show=live');
    const row = main(page).getByRole('row').filter({ hasText: title });
    await row.getByRole('link', { name: `1 answer to ${title}` }).click();
    await expect(page).toHaveURL(/template-analytics\?form=/);
    await expect(main(page)).toContainText(Object.values(answers)[0]);
    expect(problems).toEqual([]);
    expect(visitorProblems).toEqual([]);
  });
}

// One of every shape that was ever stored, as the old pages wrote it.
const OLD = {
  'switches only': ['student', { toggles: { fullName: true, collegeEmail: true, techSkills: true, resume: true, github: false }, emailFormat: '@[branch].college.test', theme: { accent: '#0E9384', font: 'Georgia', radius: 0, spacing: 12 } }, ['Full Name', 'College Email', 'Technical Skill Progress']],
  'a list of fields': ['employee', { fields: [{ id: 'jobTitle', label: 'Your role' }, { id: 'own', type: 'dropdown', label: 'Office', options: ['Oslo', { label: 'Pune', value: 'pune' }] }, { id: 'leadership', type: 'rating', maxRating: 3 }] }, ['Your role', 'Office', 'Leadership']],
  blocks: ['student', {
    toggles: { fullName: true }, emailFormat: '@x', fields: [{ id: 'stale', type: 'text', label: 'Stale' }],
    blocks: [
      { uuid: 'fld-fullName', type: 'text', groupUuid: 'sec-basic', groupType: 'basic', payload: { label: 'Name please', isRequired: true, laterKey: 1 }, style: { labelPosition: 'left', width: 'third', color: 'red' }, more: true },
      { uuid: 'b-2', type: 'checkbox', groupUuid: 'g', payload: { label: 'I agree', options: [{ label: 'A', value: 'a' }] } },
      { uuid: 'b-3', type: 'file', groupUuid: 'g', payload: { label: 'Certificate' } },
      { uuid: 'b-4', type: 'text', groupUuid: 'g', payload: { label: 'Secret' }, style: { hidden: true } },
    ],
    settings: { styles: { colors: { accent: 'var(--teal)', background: '#102020', text: '#f4f4f4' }, customCSS: '.form-label { letter-spacing: 2px; }' }, layout: { columns: 1 } },
  }, ['Name please', 'I agree']],
  'team settings': ['team', { toggles: { teamTitle: true, teamLead: true, department: true }, titlePrefix: 'Team ', deptInputMode: 'dropdown', selectedDepartments: ['Design', 'Support'], autoAssignLead: true, minMembers: 2 }, ['Team Name', 'Team Lead', 'Department']],
};
for (const [shape, [templateType, config, labels]] of Object.entries(OLD)) {
  test(`a form saved earlier as ${shape} opens, publishes and works without being changed`, async ({ page, browser }) => {
    await signIn(page, FORMS);
    const id = await create(page, unique('Older'), templateType, config);
    const written = [];
    page.on('request', (r) => { if (['PATCH', 'POST'].includes(r.method()) && r.url().includes('/drafts')) written.push(r.url()); });
    await page.goto(`/dashboard/templates/studio?draft=${id}`); // the address in old bookmarks
    for (const label of labels) await expect(page.getByRole('button', { name: `Edit ${label}`, exact: true })).toBeVisible();
    expect(await unreadable(page)).toEqual([]);
    for (const tab of ['Design', 'Preview', 'Questions']) await page.getByRole('tab', { name: tab }).click();
    await page.getByRole('button', { name: 'Publish', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Publish' }).click();
    await expect(page.getByRole('heading', { name: 'Your form is live' })).toBeVisible();
    expect(written).toEqual([]);
    expect((await stored(page, id)).config).toEqual(config);

    const visitor = await visit(browser, `/form/anything/${id}`);
    for (const label of labels) await expect(visitor.getByText(label, { exact: true }).or(visitor.getByText(`${label} *`, { exact: true })).first()).toBeVisible();
    await expect(visitor.getByText(/Stale|Secret|Certificate|Resume/)).toHaveCount(0);
    expect(await unreadable(visitor)).toEqual([]);
    if (shape === 'switches only') {
      await expect(visitor.locator('.form-page')).toHaveCSS('border-top-color', 'rgb(14, 147, 132)');
      await expect(visitor.locator('.form-page')).toHaveCSS('font-family', /Georgia/);
    }
    if (shape === 'a list of fields') { await visitor.getByLabel('Office').selectOption('pune'); await expect(visitor.getByRole('radio')).toHaveCount(3); }
    if (shape === 'blocks') {
      await expect(visitor.locator('.form-label').first()).toHaveCSS('letter-spacing', '2px');
      await visitor.getByLabel('Name please').fill('Mika');
      await visitor.getByLabel('I agree').check();
    }
    if (shape === 'team settings') {
      await expect(visitor.getByLabel('Team Name')).toHaveValue('Team ');
      await expect(visitor.getByLabel('Team Lead')).toHaveValue('Auto-assigned');
      await visitor.getByLabel('Department').selectOption('Support');
    }
    await send(visitor);
    await arrived(visitor);
  });
}

test('editing an older form changes only what was edited', async ({ page }) => {
  await signIn(page, FORMS);
  const [, config] = OLD.blocks;
  const id = await create(page, 'Before', 'student', config);
  await page.goto(`/dashboard/forms/builder?draft=${id}`);
  await page.getByLabel('Form title').fill('After');
  await expect.poll(async () => (await stored(page, id)).title).toBe('After');
  expect((await stored(page, id)).config).toEqual(config);

  await page.getByRole('button', { name: 'Edit I agree' }).click();
  await page.getByLabel('Question', { exact: true }).fill('I accept');
  await expect.poll(async () => (await stored(page, id)).config.blocks[1].payload.label).toBe('I accept');
  const now = (await stored(page, id)).config;
  expect(now.blocks[0]).toEqual(config.blocks[0]);
  expect(now.settings).toEqual(config.settings);
  expect(now.toggles).toEqual(config.toggles);

  // Choices of a team form that were settings become choices of the question.
  const team = await create(page, 'Teams', 'team', OLD['team settings'][1]);
  await page.goto(`/dashboard/forms/builder?draft=${team}`);
  await page.getByRole('button', { name: 'Edit Department' }).click();
  await page.getByLabel('Choices, one per line').fill('Design\n\nLegal\nDesign');
  await expect.poll(async () => (await stored(page, team)).config.blocks?.[2].payload.options).toEqual([{ label: 'Design', value: 'Design' }, { label: 'Legal', value: 'Legal' }]);
  await publish(page, team);
  await api(page, `/forms/${team}/submit`, { submittedData: { teamTitle: 'A', teamLead: 'B', department: 'Legal' } });
});

test('building: add, move, hide, undo, and publish only what makes sense', async ({ page }) => {
  const problems = watchProblems(page);
  await signIn(page, FORMS);
  await page.goto('/dashboard/templates/student');
  await expect(page).toHaveURL(/builder\?start=student$/);
  await page.goto('/dashboard/forms/builder?start=unknown');
  await expect(main(page)).toContainText('Not saved yet');
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('The form has no questions yet.');
  await page.getByRole('button', { name: 'OK' }).click();

  const types = page.getByRole('group', { name: 'Add a question' });
  const names = () => page.getByRole('list', { name: 'Questions' }).getByRole('button', { name: /^Edit / }).evaluateAll((all) => all.map((b) => b.getAttribute('aria-label').slice(5)));
  for (const [type, label] of [['Short answer', 'One'], ['Choose one', 'Two'], ['Rating', 'Three']]) {
    await types.getByRole('button', { name: type }).click();
    await expect(page.getByLabel('Question', { exact: true })).toBeFocused();
    await page.keyboard.type(label);
  }
  expect(await names()).toEqual(['One', 'Two', 'Three']);
  expect(await unreadable(page)).toEqual([]);

  // Without a mouse, and with one.
  await page.getByRole('button', { name: 'Move Three up' }).click();
  await expect(page.getByText('Moved to place 2 of 3.')).toBeAttached();
  expect(await names()).toEqual(['One', 'Three', 'Two']);
  await page.getByRole('button', { name: 'Edit Three' }).click(); // closes it
  const grips = page.getByTitle('Drag to move');
  await grips.first().scrollIntoViewIfNeeded();
  const [from, to] = [await grips.nth(0).boundingBox(), await grips.nth(2).boundingBox()];
  await page.mouse.move(from.x + 10, from.y + 10);
  await page.mouse.down();
  await page.mouse.move(from.x + 10, from.y + 40, { steps: 4 });
  await page.mouse.move(to.x + 10, to.y + 30, { steps: 8 });
  await page.mouse.up();
  await expect.poll(names).toEqual(['Three', 'Two', 'One']);
  await page.waitForTimeout(100); // the click that ends a drag is ignored for a moment

  await page.getByRole('button', { name: 'Edit Two' }).click();
  await page.getByRole('button', { name: 'Delete Two' }).click();
  await expect.poll(names).toEqual(['Three', 'One']);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(names).toEqual(['Three', 'Two', 'One']);
  await page.getByRole('button', { name: 'Edit One' }).click();
  await page.getByRole('button', { name: 'Hide One' }).click();
  await page.getByRole('tab', { name: 'Preview' }).click();
  await expect(page.locator('.form-paper').getByText('Three')).toBeVisible();
  await expect(page.locator('.form-paper').getByText('One')).toHaveCount(0);
  await expect(main(page)).toContainText('All changes are saved.');
  await expect(page).toHaveURL(/draft=/);
  await page.reload();
  await expect.poll(names).toEqual(['Three', 'Two', 'One']);
  expect(problems).toEqual([]);
});

test('every edit is kept, one that is not saved is named, and the first one makes one form', async ({ page }) => {
  await signIn(page, FORMS);
  const title = unique('Saved once');
  let posts = 0;
  await page.route(`${API_URL}/api/drafts`, async (route) => {
    if (route.request().method() === 'POST') { posts += 1; await new Promise((r) => { setTimeout(r, 900); }); }
    await route.continue();
  });
  await page.goto('/dashboard/forms/builder?start=team');
  const created = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/api/drafts'));
  await page.getByLabel('Form title').fill('First');
  await created; // typed on while the form is being made
  await page.getByLabel('Form title').fill(title);
  await expect(page).toHaveURL(/draft=/);
  await expect(page.getByLabel('Form title')).toHaveValue(title);
  const id = new URL(page.url()).searchParams.get('draft');
  await expect.poll(async () => (await stored(page, id)).title).toBe(title);
  expect(posts).toBe(1);

  await page.getByRole('tab', { name: 'Design' }).click();
  const accent = async () => (await stored(page, id)).config.settings?.styles.colors.accent;
  let slow = true;
  await page.route(`${API_URL}/api/drafts/${id}`, async (route) => {
    if (route.request().method() === 'PATCH' && slow) { slow = false; await new Promise((r) => { setTimeout(r, 1200); }); }
    await route.continue();
  });
  const first = page.waitForRequest((r) => r.url().endsWith(id) && r.method() === 'PATCH');
  await page.getByLabel('Other main colour').fill('#111111');
  await first;
  await page.getByLabel('Other main colour').fill('#123456');
  await expect.poll(accent).toBe('#123456');

  await page.route(`${API_URL}/api/drafts/${id}`, (route) => route.fulfill({ status: 500, json: { error: 'Database unavailable' } }));
  await page.getByLabel('Other main colour').fill('#222222');
  await expect(page.getByText('Changes not saved: Database unavailable')).toBeVisible();
  await page.unroute(`${API_URL}/api/drafts/${id}`);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect.poll(accent).toBe('#222222');
  await expect(page.getByText('Changes not saved')).toHaveCount(0);

  await page.getByLabel('Text', { exact: true }).fill('#dddddd');
  await expect(page.getByText(/hard to read/)).toBeVisible();
  // Leaving at once still saves.
  await page.getByRole('navigation', { name: 'Main', exact: true }).getByRole('link', { name: 'Forms', exact: true }).click();
  await expect.poll(async () => (await stored(page, id)).config.settings.styles.colors.text).toBe('#dddddd');
});

test('a visitor sees what to correct, and never loses an answer', async ({ page, browser }) => {
  await signIn(page, FORMS);
  const id = await create(page, unique('Careful'), 'student', { blocks: [
    { uuid: 'fld-fullName', type: 'text', payload: { label: 'Full Name', isRequired: true } },
    { uuid: 'fld-collegeEmail', type: 'compoundEmail', payload: { label: 'Email', isRequired: true } },
    { uuid: 'site', type: 'url', payload: { label: 'Website' } },
    { uuid: 'pick', type: 'radio', payload: { label: 'Track', isRequired: true, options: [{ label: 'Design', value: 'd' }, { label: 'Code', value: 'c' }] } },
    { uuid: 'why', type: 'textarea', payload: { label: 'Why you', minLength: 10 } },
    { uuid: 'ok', type: 'checkbox', payload: { label: 'I am over 16', isRequired: true } },
  ] });
  await publish(page, id);
  const visitor = await visit(browser, `/form/careful/${id}`);
  await visitor.getByLabel('Email').fill('asha');
  await visitor.getByLabel('Website').fill('asha');
  await visitor.getByLabel('Why you').fill('short');
  await send(visitor);
  const summary = visitor.getByRole('alert').filter({ hasText: '6 answers need another look' });
  await expect(summary).toBeFocused();
  await expect(visitor.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true');
  await expect(visitor.getByLabel('Email')).toHaveAccessibleDescription(/like name@example.com/);
  expect(await unreadable(visitor)).toEqual([]);
  await fits(visitor);
  await summary.getByRole('link', { name: 'Track' }).click();
  await expect(visitor.getByRole('radio', { name: 'Design' })).toBeFocused();

  await visitor.getByLabel('Full Name').fill('Asha Rao');
  await visitor.getByLabel('Email').fill('asha@example.com');
  await expect(visitor.getByText(/Enter an email address/)).toHaveCount(1); // only in the list at the top
  await visitor.getByRole('radio', { name: 'Code' }).check();
  await visitor.getByLabel('Why you').fill('I like careful work');
  await visitor.reload();
  await expect(visitor.getByText('Your earlier answers are still here.')).toBeVisible();
  await expect(visitor.getByLabel('Full Name')).toHaveValue('Asha Rao');
  await expect(visitor.getByRole('radio', { name: 'Code' })).toBeChecked();

  await visitor.getByLabel('Website').fill('asha.example.com');
  await visitor.getByLabel('I am over 16').check();
  await visitor.context().setOffline(true);
  await send(visitor);
  await expect(visitor.getByText(/not sent: there is no connection/)).toBeVisible();
  await visitor.context().setOffline(false);
  const sent = [];
  visitor.on('request', (r) => { if (r.url().endsWith('/submit') && r.method() === 'POST') sent.push(r.postDataJSON().submittedData); });
  await visitor.getByRole('button', { name: 'Send answers' }).dblclick();
  await arrived(visitor);
  expect(sent).toEqual([{ fullName: 'Asha Rao', collegeEmail: 'asha@example.com', site: 'https://asha.example.com', pick: 'c', why: 'I like careful work', ok: true }]);
  await visitor.getByText('See what you sent').click();
  await expect(visitor.getByText('Code', { exact: true })).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByLabel('Full Name')).toHaveValue('');
});

test('the list: old addresses, counts, and a form from draft to ended', async ({ page, browser }) => {
  const problems = watchProblems(page);
  await signIn(page, FORMS);
  for (const [old, now] of [['drafts', /show=draft$/], ['active', /show=live$/], ['scheduled', /show=scheduled$/], ['studio', /builder$/], ['team', /start=team$/], ['employee', /start=employee$/]]) {
    await page.goto(`/dashboard/templates/${old}`);
    await expect(page).toHaveURL(now);
  }
  const title = unique('Life of a form');
  const id = await create(page, title, 'employee', { toggles: { fullName: true, department: true } });
  await page.goto('/dashboard/forms?show=draft');
  const row = main(page).getByRole('row').filter({ hasText: title });
  await expect(row.getByRole('button', { name: `Copy the link of ${title}` })).toHaveCount(0);
  await row.getByRole('button', { name: `Publish ${title}` }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Opens').selectOption('later');
  const at = (hours) => page.evaluate((h) => { const d = new Date(Date.now() + h * 3_600_000); return new Date(d - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); }, hours);
  await dialog.getByLabel('Opening time').fill(await at(5));
  await dialog.getByLabel('Closing time').fill(await at(4));
  await dialog.getByRole('button', { name: 'Schedule' }).click();
  await expect(dialog.getByRole('alert')).toContainText('has to close after it opens');
  await dialog.getByLabel('Closing time').fill(await at(9));
  expect(await unreadable(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Schedule' }).click();
  await expect(dialog.getByRole('heading', { name: 'Your form is scheduled' })).toBeVisible();
  expect(new Date((await stored(page, id)).goesLiveAt) - Date.now(), 'the time chosen on this screen').toBeGreaterThan(4.9 * 3_600_000);
  await page.keyboard.press('Escape');
  await expect(row).toHaveCount(0); // it is no draft any more

  const visitor = await visit(browser, `/form/x/${id}`);
  await expect(visitor.getByRole('heading', { name: 'This form is not open yet' })).toBeVisible();
  expect(await unreadable(visitor)).toEqual([]);

  await page.getByRole('tab', { name: /^Scheduled/ }).click();
  await row.getByRole('link', { name: title }).click();
  await page.getByRole('button', { name: 'Cancel schedule' }).click();
  await expect(page.getByLabel('Form title')).toHaveValue(title);
  await publish(page, id);
  await api(page, `/forms/${id}/submit`, { submittedData: { fullName: 'A' } });
  await api(page, `/forms/${id}/submit`, { submittedData: { fullName: 'B' } });
  await page.goto('/dashboard/forms?show=live');
  await expect(row.getByRole('link', { name: `2 answers to ${title}` })).toHaveText('2');
  await row.getByRole('link', { name: title, exact: true }).click();
  await expect(page.getByLabel('Form title')).toHaveCount(0); // published forms are not edited
  await page.getByRole('button', { name: 'Close now' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close form' }).click();
  await expect(page.getByRole('button', { name: 'Publish again' })).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole('heading', { name: 'This form is closed' })).toBeVisible();
  await publish(page, id); // opened again, for people who saw it closed as well
  await visitor.reload();
  await expect(visitor.getByRole('heading', { name: title })).toBeVisible();
  await api(page, `/drafts/${id}/end`, {}, 'put');
  await page.getByRole('button', { name: 'Duplicate', exact: true }).click();
  await expect(page.getByLabel('Form title')).toHaveValue(`${title} (copy)`);

  await page.goto('/dashboard/forms?show=ended');
  await row.getByRole('button', { name: `Delete ${title}` }).click();
  await expect(page.getByRole('dialog')).toContainText('It has 2 answers.');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete form' }).click();
  await expect(row).toHaveCount(0);
  await page.goto(`/dashboard/forms/builder?draft=${id}`);
  await expect(page.getByRole('heading', { name: 'This form does not exist' })).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole('heading', { name: 'This form does not exist' })).toBeVisible();
  expect(problems).toEqual([]);

  await page.route(`${API_URL}/api/drafts/answers`, (r) => r.fulfill({ status: 500, json: {} }));
  await page.goto('/dashboard/forms');
  await expect(page.getByTitle('The answers could not be counted').first()).toBeVisible(); // not a made-up 0
});
