import { PATH_TAB_MAP } from '../src/dashboardTabs.js';
import { API, LAYOUT_TOKEN, LAYOUT_USER_ID, expect, resetUser, signIn, test as base } from './fixtures.js';

// minWidth: the least room a dashboard page may be given at that size.
const SCREENS = {
  laptop: { viewport: { width: 1366, height: 768 }, minWidth: 850 },
  'small laptop': { viewport: { width: 1280, height: 720 }, minWidth: 780 },
  tablet: { viewport: { width: 820, height: 1180 }, minWidth: 600, touch: true },
  phone: { viewport: { width: 390, height: 844 }, minWidth: 320, touch: true, mobile: true },
};

const day = offset => new Date(Date.now() + offset * 86_400_000).toISOString();
const draft = (n, status, title, type) => ({
  id: `layout-${n}`, draft_id: `8888888${n}-8888-4888-8888-888888888888`, user_id: LAYOUT_USER_ID,
  title, template_type: type, status, created_at: day(-3), activated_at: day(-1),
  expires_at: status === 'draft' ? null : day(5),
  config: { toggles: { fullName: true, collegeEmail: true }, settings: {} },
});
const TABLES = {
  form_drafts: [
    draft(1, 'draft', 'Summer internship application for final year students', 'student'),
    draft(2, 'active', 'Employee review 2026', 'employee'),
    draft(3, 'scheduled', 'Team retrospective', 'team'),
  ],
  candidates: ['Ada Lovelace', 'Bartholomew Featherstonehaugh-Cholmondeley'].map((name, i) => ({
    id: `7777777${i}-7777-4777-8777-777777777777`, user_id: LAYOUT_USER_ID, name,
    email: `${name.toLowerCase().replace(/\W/g, '.')}@example.invalid`, status: 'new', created_at: day(-i), updated_at: day(-i),
  })),
  meetings: [1, 2].map(i => ({
    id: `6666666${i}-6666-4666-8666-666666666666`, user_id: LAYOUT_USER_ID, title: `Quarterly planning review ${i}`,
    start_time: day(-i), end_time: day(-i), attendees: [], project: 'Internal Operations', confidence: 0.4,
  })),
};

const test = base.extend({
  open: async ({ browser }, use) => {
    const contexts = [];
    await use(async (name, { signedIn = true } = {}) => {
      const { viewport, touch, mobile } = SCREENS[name];
      const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: mobile, reducedMotion: 'reduce' });
      contexts.push(context);
      const page = await context.newPage();
      page.setDefaultTimeout(5_000);
      if (signedIn) await signIn(page, LAYOUT_USER_ID, LAYOUT_TOKEN);
      return page;
    });
    await Promise.all(contexts.map(context => context.close()));
  },
});

// Lists controls that something else sits on top of once scrolled to.
const covered = (page, rootSelector) => page.evaluate(selector => {
  const found = [];
  for (const el of document.querySelector(selector).querySelectorAll('button, a, input, select, textarea')) {
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || style.pointerEvents === 'none' || style.opacity === '0' || el.closest('.fortune-container')) continue;
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const box = el.getBoundingClientRect();
    if (box.width < 1 || box.height < 1) continue;
    const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    if (top && (el.contains(top) || top.closest('label')?.contains(el))) continue;
    found.push(`${el.tagName.toLowerCase()} "${(el.innerText || el.placeholder || el.title || '').trim().slice(0, 30)}" covered by ${top ? `${top.tagName.toLowerCase()}.${top.className}` : 'nothing, off screen'}`);
  }
  return found;
}, rootSelector);

// Lists what does not fit: controls and text that are cut off or past the edge of
// any box around them, and sideways scrolling of the page. Only a wide table or
// the spreadsheet may scroll sideways inside its own box.
const misfits = (page, rootSelector) => page.evaluate(selector => {
  const root = document.querySelector(selector);
  const found = [];
  const extra = Math.max(root.scrollWidth - root.clientWidth, document.documentElement.scrollWidth - innerWidth);
  if (extra > 1) found.push(`page scrolls sideways by ${extra}px`);
  for (const el of root.querySelectorAll('button, a, input, select, textarea, h1, h2, h3, h4, p, label')) {
    const box = el.getBoundingClientRect();
    if (box.width < 1 || box.height < 1 || getComputedStyle(el).visibility === 'hidden' || el.closest('.fortune-container, table')) continue;
    for (let parent = el.parentElement; parent; parent = parent.parentElement) {
      const { overflowX } = getComputedStyle(parent);
      const edges = parent.getBoundingClientRect();
      const over = Math.round(Math.max(box.right - edges.right, edges.left - box.left));
      if ((overflowX !== 'visible' || parent === root || parent.matches('[class*="modal"], .glass-panel')) && over > 2) {
        found.push(`${el.tagName.toLowerCase()} "${(el.innerText || el.placeholder || el.title || '').trim().slice(0, 30)}" cut off by ${over}px`);
        break;
      }
      if (parent === root) break;
    }
  }
  return found.slice(0, 5);
}, rootSelector);

test.beforeAll(async ({ request }) => {
  await resetUser(request, LAYOUT_USER_ID, TABLES);
  const headers = { Authorization: `Bearer ${LAYOUT_TOKEN}` };
  const { drafts } = await (await request.get(`${API}/api/email/drafts`, { headers })).json();
  if (!drafts.length) {
    await request.post(`${API}/api/email/drafts`, { headers, data: {
      subject: 'An invitation to interview for the summer internship programme', bodyHtml: '<p>Hello {{name}}</p>', variables: [{ id: 'name', label: '{{name}}' }],
    } });
  }
  const { spreadsheets } = await (await request.get(`${API}/api/spreadsheets`, { headers })).json();
  if (!spreadsheets.length) {
    await request.post(`${API}/api/spreadsheets`, { headers, data: { name: 'Spring campus drive candidates', sheets: [] } });
  }
});

for (const [name, { minWidth }] of Object.entries(SCREENS)) {
  test(`every dashboard page fits a ${name}`, async ({ open }) => {
    test.setTimeout(60_000);
    const page = await open(name);
    await page.goto('/dashboard');
    const main = page.locator('.dashboard-viewport');
    await expect(main).toBeVisible({ timeout: 15_000 });
    const problems = {};
    for (const path of Object.keys(PATH_TAB_MAP)) {
      // Move inside the running app: much faster than reloading for each page.
      await page.evaluate(to => { history.pushState({}, '', to); dispatchEvent(new PopStateEvent('popstate')); }, path);
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(150);
      const found = await misfits(page, '.dashboard-viewport');
      found.push(...await covered(page, '.dashboard-viewport'));
      const width = await main.evaluate(el => {
        const { paddingLeft, paddingRight } = getComputedStyle(el);
        return el.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
      });
      if (width < minWidth) found.unshift(`only ${width}px wide`);
      if (found.length) problems[path] = found;
    }
    expect(problems).toEqual({});
  });
}

test('public pages and the candidate form fit every screen', async ({ open }) => {
  for (const name of Object.keys(SCREENS)) {
    const page = await open(name, { signedIn: false });
    for (const path of ['/', '/login', '/privacy', '/terms', '/form/employee-review/88888882-8888-4888-8888-888888888888']) {
      await page.goto(path);
      if (path.startsWith('/form')) await expect(page.getByRole('heading', { name: 'Employee review 2026' })).toBeVisible();
      await page.waitForTimeout(150);
      expect.soft(await misfits(page, 'body'), `${path} on ${name}`).toEqual([]);
    }
  }
});

test('phone menu opens over the page, moves between sections and closes', async ({ open }) => {
  const page = await open('phone');
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Open menu' }).tap();
  await page.getByRole('button', { name: 'Inbox' }).tap();
  await expect(page).toHaveURL(/\/dashboard$/); // choosing a section only shows its pages
  await page.getByRole('button', { name: 'Files' }).tap();
  await expect(page).toHaveURL(/\/dashboard\/files$/);
  await expect(page.getByRole('button', { name: 'Roster Studio' })).toBeHidden();
  await expect(page.getByRole('banner')).toContainText('Files');

  await page.getByRole('button', { name: 'Open menu' }).tap();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Roster Studio' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Open menu' })).toBeFocused();
});

test('laptop menu can be folded away and brought back', async ({ open }) => {
  const page = await open('laptop');
  await page.goto('/dashboard/files');
  const item = page.getByRole('button', { name: 'Roster Studio' });
  await expect(item).toBeVisible();
  await page.getByRole('button', { name: 'Fold menu' }).click();
  await expect(item).toBeHidden();
  await page.getByRole('button', { name: 'Inbox' }).click();
  await page.getByRole('button', { name: 'Keep menu open' }).click();
  await expect(item).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard\/files$/);
});

test('a form can be edited on a phone', async ({ open }) => {
  const page = await open('phone');
  await page.goto('/dashboard/templates/student');
  await page.getByRole('tab', { name: 'Fields' }).tap();
  await page.getByRole('button', { name: 'Phone', exact: true }).tap();
  await page.getByRole('tab', { name: /Canvas/ }).tap();
  await page.locator('.device-frame').getByText('Phone', { exact: true }).first().tap();
  await page.getByRole('tab', { name: 'Edit field' }).tap();
  await page.getByLabel('Your text').fill('Mobile number');
  await page.getByRole('tab', { name: /Canvas/ }).tap();
  await expect(page.locator('.device-frame').getByText('Mobile number')).toBeVisible();
});

test('an email can be written on a phone', async ({ open }) => {
  const page = await open('phone');
  await page.goto('/dashboard/email-automation');
  await page.getByRole('button', { name: /New template/i }).tap();
  await expect(page.getByRole('button', { name: /Save & continue/ })).toBeVisible();
  expect(await misfits(page, '.dashboard-viewport')).toEqual([]);
});

// Each dialog: the page, what opens it, and a button inside that must be reachable.
const DIALOGS = [
  ['/dashboard/roster-studio', ['Save to Cloud'], 'Save'],
  ['/dashboard/roster-studio', ['Load from Cloud'], 'Load'],
  ['/dashboard/roster-studio', ['Load from Cloud', 'Export & Delete'], 'Export & Delete'],
  ['/dashboard/email-automation', ['Setup Email'], /^Save/],
  ['/dashboard/email-automation', ['Send Campaign'], 'Cancel'],
  ['/dashboard/projects', ['New Project Code'], /^(Create|Save|Add)/],
  ['/dashboard/teams', ['Add Team Member'], /^(Create|Save|Add|Register)/],
  ['/dashboard/calendar', ['Attributes Scheduler'], 'Log Inbound Meeting'],
  ['/dashboard/templates/drafts', ['Delete draft'], 'Cancel'],
  ['/dashboard/settings/email', ['Add Email Account'], /^(Save|Add)/],
  ['/dashboard/templates/email-body', ['Roster Studio'], 'Close'],
];

test('dialogs fit a phone, can be reached and can be read', async ({ open }) => {
  const page = await open('phone');
  for (const [path, openers, action] of DIALOGS) {
    await test.step(`${path}: ${openers.at(-1)}`, async () => {
      await page.goto(path);
      const main = page.locator('.dashboard-viewport');
      for (const name of openers) await main.getByRole('button', { name, exact: true }).first().tap();
      const button = page.getByRole('button', { name: action, exact: true }).last();
      await button.tap({ trial: true }); // on screen and not covered
      expect(await misfits(page, 'body')).toEqual([]);
      // Text must stand out from its background: catches black on black.
      const contrast = await button.evaluate(el => {
        const luminance = color => {
          const [r, g, b] = color.match(/[\d.]+/g).map(v => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        let panel = el.parentElement;
        while (panel && /, 0\)$|transparent/.test(getComputedStyle(panel).backgroundColor)) panel = panel.parentElement;
        const heading = panel.querySelector('h2, h3, .delete-modal-title') || panel;
        const [a, b] = [getComputedStyle(heading).color, getComputedStyle(panel).backgroundColor].map(luminance);
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      });
      expect(contrast).toBeGreaterThan(4.5);
    });
  }
});

// Last, because it adds an email account and so changes the pages above.
// Scheduled far ahead, so the test never tries to send a real email.
test('a campaign can be scheduled on a phone', async ({ open, request }) => {
  const headers = { Authorization: `Bearer ${LAYOUT_TOKEN}` };
  const account = await request.post(`${API}/api/email/accounts`, { headers, data: {
    email: 'sender@example.invalid', authMethod: 'app_password', appPassword: 'not-a-real-password',
  } });
  expect(account.ok()).toBe(true);

  const page = await open('phone');
  await page.goto('/dashboard/email-automation');
  await page.getByRole('button', { name: 'Send Campaign' }).first().tap();
  await page.getByRole('button', { name: 'Add Manually' }).tap();
  await page.getByPlaceholder('email@example.com').fill('ada@example.invalid');
  await page.getByPlaceholder('Name', { exact: true }).fill('Ada Lovelace');
  await expect(page.getByRole('button', { name: 'Send to 1 recipient' })).toBeEnabled();
  await page.getByRole('button', { name: 'Send to 1 recipient' }).tap({ trial: true });
  expect(await misfits(page, 'body')).toEqual([]);
  expect(await covered(page, '.ea-send-modal')).toEqual([]);

  // A file adds the column matching rows, and replaces the typed recipient.
  await page.locator('.ea-send-modal input[type="file"]').setInputFiles({
    name: 'people.csv', mimeType: 'text/csv', buffer: Buffer.from('Email,Name,Expected graduation date\nada@example.invalid,Ada Lovelace,June 2027\ngrace@example.invalid,Grace Hopper,May 2027\n'),
  });
  await expect(page.getByRole('button', { name: 'Send to 2 recipients' })).toBeEnabled();
  await expect(page.getByText('Variable Mapping')).toBeVisible();
  expect(await misfits(page, 'body')).toEqual([]);
  expect(await covered(page, '.ea-send-modal')).toEqual([]);

  await page.getByRole('button', { name: 'Schedule', exact: true }).tap();
  await page.locator('input[type="datetime-local"]').fill(`${day(300).slice(0, 10)}T10:00`);
  await page.getByRole('button', { name: 'Confirm Schedule' }).tap();
  await expect(page.getByText(/Campaign scheduled for/)).toBeVisible();

  const { campaigns } = await (await request.get(`${API}/api/email/scheduled`, { headers })).json();
  expect(campaigns).toHaveLength(1);
});
