// A signed-in account with sample data, opened at any screen size.
import { API, ACCOUNTS, resetUser, signIn, test as base } from './fixtures.js';

// minWidth: the least room a dashboard page may be given at that size.
export const SCREENS = {
  laptop: { viewport: { width: 1366, height: 768 }, minWidth: 850 },
  'small laptop': { viewport: { width: 1280, height: 720 }, minWidth: 780 },
  tablet: { viewport: { width: 820, height: 1180 }, minWidth: 600, touch: true },
  phone: { viewport: { width: 390, height: 844 }, minWidth: 320, touch: true, mobile: true },
};

export const day = offset => new Date(Date.now() + offset * 86_400_000).toISOString();
export const authFor = account => ({ Authorization: `Bearer ${ACCOUNTS[account].token}` });
const formId = (account, n) => `${ACCOUNTS[account].id.slice(0, 7)}${n}-8888-4888-8888-888888888888`;
export const activeFormPath = account => `/form/employee-review/${formId(account, 2)}`;

function sampleTables(name) {
  const owner = ACCOUNTS[name].id;
  const draft = (n, status, title, type) => ({
    id: `${owner}-${n}`, draft_id: formId(name, n), user_id: owner,
    title, template_type: type, status, created_at: day(-3), activated_at: day(-1),
    expires_at: status === 'draft' ? null : day(5),
    config: { toggles: { fullName: true, collegeEmail: true }, settings: {} },
  });
  const tables = {
    form_drafts: [
      draft(1, 'draft', 'Summer internship application for final year students', 'student'),
      draft(2, 'active', 'Employee review 2026', 'employee'),
      draft(3, 'scheduled', 'Team retrospective', 'team'),
    ],
    candidates: ['Ada Lovelace', 'Bartholomew Featherstonehaugh-Cholmondeley'].map((person, i) => ({
      id: `${owner.slice(0, 7)}${i}-7777-4777-8777-777777777777`, user_id: owner, name: person,
      email: `${person.toLowerCase().replace(/\W/g, '.')}@example.invalid`, status: 'new', created_at: day(-i), updated_at: day(-i),
    })),
    projects: [
      ['Website relaunch', { code: 'WEB-1', lead: 'Marcus Vance', keywords: ['homepage', 'checkout'], description: 'New public site and shop' }],
      ['Hiring', {}],
      ['Old intranet', { status: 'archived' }],
    ].map(([title, more], i) => ({ id: `${owner.slice(0, 7)}${i}-5555-4555-8555-555555555555`, user_id: owner, name: title, keywords: [], status: 'active', ...more })),
    team_members: [
      ['Marcus Vance', { email: 'marcus.vance@example.invalid', role: 'Director', dept: 'Product', hourly_rate: 120 }],
      ['Priya Raman', { email: 'priya.raman@example.invalid', dept: 'Product', hourly_rate: null }],
    ].map(([person, more], i) => ({ id: `${owner.slice(0, 7)}${i}-4444-4444-8444-444444444444`, user_id: owner, name: person, ...more })),
    meetings: [
      ['Homepage review', 0, { ai_project: 'Website relaunch', ai_confidence: 90, tagged_by: 'keyword' }],
      ['Quarterly planning review', 0, { ai_project: null, ai_confidence: 0, requires_human_review: true }],
      ['Interviews: product designer', -1, { ai_project: 'Hiring', ai_confidence: 100, tagged_by: 'person', calendar_event_id: 'event-1', source: 'google_calendar' }],
      ['Checkout workshop', 2, { ai_project: 'Website relaunch', ai_confidence: 90, tagged_by: 'keyword' }],
    ].map(([title, offset, more], i) => ({
      id: `${owner.slice(0, 7)}${i}-6666-4666-8666-666666666666`, user_id: owner, title,
      start_time: day(offset), end_time: day(offset + 1 / 24), duration_minutes: 60, cost: 195, requires_human_review: false, excluded: false, source: 'manual',
      attendees: [{ name: 'Marcus Vance', email: 'marcus.vance@example.invalid' }, { name: 'Bartholomew Featherstonehaugh', email: 'bartholomew.featherstonehaugh@example.invalid' }],
      rate_details: { minutes: 60, hourlyTotal: 195, people: [{ name: 'Marcus Vance', rate: 120, from: 'member' }, { name: 'Bartholomew Featherstonehaugh', rate: 75, from: 'default' }] },
      ...more,
    })),
    alerts: [
      ['Hiring has reached its monthly cap', { type: 'danger', dedupe_key: 'budget:sample', resolved: false }],
      ['Expensive meeting: Checkout workshop', { type: 'warning', dedupe_key: 'expensive:sample', resolved: true, resolved_at: day(-1) }],
    ].map(([title, more], i) => ({ id: `${owner.slice(0, 7)}${i}-3333-4333-8333-333333333333`, user_id: owner, title, description: '$195 of $150 is spent this month.', created_at: day(-2), ...more })),
  };
  return tables;
}

export const sampleTest = account => base.extend({
  open: async ({ browser }, use) => {
    const contexts = [];
    await use(async (screen, { signedIn = true } = {}) => {
      const { viewport, touch, mobile } = SCREENS[screen];
      const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: mobile, reducedMotion: 'reduce' });
      contexts.push(context);
      const page = await context.newPage();
      page.setDefaultTimeout(5_000);
      if (signedIn) await signIn(page, ACCOUNTS[account].id, ACCOUNTS[account].token);
      return page;
    });
    await Promise.all(contexts.map(context => context.close()));
  },
});

export async function loadSample(request, account) {
  await resetUser(request, ACCOUNTS[account].id, sampleTables(account));
  const headers = authFor(account);
  const { drafts } = await (await request.get(`${API}/api/email/drafts`, { headers })).json();
  if (!drafts.length) {
    await request.post(`${API}/api/email/drafts`, { headers, data: {
      subject: 'An invitation to interview for the summer internship programme', bodyHtml: '<p>Hello {{name}}</p>', variables: [{ id: 'name', label: '{{name}}' }],
    } });
  }
  await request.post(`${API}/api/budgets`, { headers, data: { project: 'Hiring', monthlyCap: 150 } });
  await request.post(`${API}/api/rates`, { headers, data: { dept: 'Product', hourlyRate: 95 } });
  const { spreadsheets } = await (await request.get(`${API}/api/spreadsheets`, { headers })).json();
  if (!spreadsheets.length) {
    await request.post(`${API}/api/spreadsheets`, { headers, data: { name: 'Spring campus drive candidates', sheets: [] } });
  }
}

// Opens each dashboard page inside the running app: much faster than reloading.
export async function visitEach(page, paths, check) {
  await page.goto('/dashboard');
  await page.locator('.dashboard-viewport').waitFor({ timeout: 15_000 });
  for (const path of paths) {
    await page.evaluate(to => { history.pushState({}, '', to); dispatchEvent(new PopStateEvent('popstate')); }, path);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(150);
    await check(path);
  }
}

// Every dialog: page, buttons that open it, a button inside it.
export const DIALOGS = [
  ['/dashboard/roster-studio', ['Save to Cloud'], 'Save'],
  ['/dashboard/roster-studio', ['Load from Cloud'], 'Load'],
  ['/dashboard/roster-studio', ['Load from Cloud', 'Export & Delete'], 'Export & Delete'],
  ['/dashboard/email-automation', ['Setup Email'], /^Save/],
  ['/dashboard/email-automation', ['Send Campaign'], 'Cancel'],
  ['/dashboard/projects', ['New project'], 'Save project'],
  ['/dashboard/teams', ['Add team member'], 'Save'],
  ['/dashboard/calendar', ['Log a meeting'], 'Save meeting'],
  ['/dashboard/templates/drafts', ['Delete draft'], 'Cancel'],
  ['/dashboard/settings/email', ['Add Email Account'], /^(Save|Add)/],
  ['/dashboard/templates/email-body', ['Roster Studio'], 'Close'],
];
