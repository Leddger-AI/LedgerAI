// Speed in the lab: the built site on a slow phone (1.6 Mbit/s, 150 ms away, a
// processor four times slower than this one), with the API next to it. This
// finds what got slower; only visitors' own devices show how fast it really is.
import { test, expect } from '@playwright/test';
import { SPEED, api, openForm, signIn } from './helpers.js';

const GOOD = { lcp: 2500, inp: 200, cls: 0.1 }; // https://web.dev/articles/vitals
const TRIES = 3; // other work on the machine makes a run slower, never faster

test.describe.configure({ mode: 'default', timeout: 90_000 });

const PAGES = {
  'the front page': { path: '/', use: async (page) => { await page.locator('.landing-lead').first().tap(); /* the first touch ends the measuring of the main content, as in real life */ const box = page.locator('#landing-answer'); await box.scrollIntoViewIfNeeded(); await box.tap(); await page.keyboard.type('Hello', { delay: 50 }); } },
  Today: { path: '/dashboard', signedIn: true, use: async (page) => { await page.getByRole('button', { name: 'More' }).tap(); await expect(page.getByRole('dialog')).toBeVisible(); await page.keyboard.press('Escape'); } },
  Sourcing: { path: '/dashboard/sourcing', signedIn: true, use: async (page) => { await page.getByLabel('Search candidates').tap(); await page.keyboard.type('person 1', { delay: 50 }); await page.getByRole('button', { name: 'Board' }).tap(); } },
  'a public form': { path: null, use: async (page) => { await page.getByLabel('Full Name').tap(); await page.keyboard.type('Ada', { delay: 50 }); await page.getByRole('button', { name: 'Send answers' }).tap(); await expect(page.getByRole('heading', { name: 'Your answers were sent' })).toBeVisible(); } },
};
let state;
let formPath;

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();
  await signIn(page, SPEED);
  // Runs again after a test that failed, so the project needs a new name each time.
  const code = `H${Date.now().toString(36).slice(-6)}`;
  const project = `Harbour ${code}`;
  await api(page, '/projects', { name: project, code, monthlyHours: 40 });
  await Promise.all(Array.from({ length: 30 }, (_, i) => {
    const start = new Date(Date.now() - i * 20 * 36e5);
    return api(page, '/meetings', { title: `Meeting ${i}`, startTime: start, endTime: new Date(+start + 36e5), durationMinutes: 60, attendees: [{ name: 'A' }, { name: 'B' }], aiProject: project, aiConfidence: 95, requiresHumanReview: false });
  }));
  const form = await openForm(page, 'Design internship');
  for (let i = 0; i < 12; i++) await form.answer({ fullName: `Person ${i}`, collegeEmail: `p${i}@college.test` });
  formPath = `/form/design-internship/${form.id}`;
  state = await page.context().storageState();
  await page.close();
});

async function measure(browser, { path, signedIn, use }) {
  const context = await browser.newContext({ viewport: { width: 412, height: 823 }, deviceScaleFactor: 1.75, isMobile: true, hasTouch: true, ...(signedIn && { storageState: state }) });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6 * 2 ** 20 / 8, uploadThroughput: 750 * 1024 / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.addInitScript(() => {
    sessionStorage.setItem('intro', 'seen'); // the logo has its own tests
    window.vitals = { lcp: 0, inp: 0, cls: 0 };
    const watch = (type, each, more) => new PerformanceObserver((list) => list.getEntries().forEach(each)).observe({ type, buffered: true, ...more });
    watch('largest-contentful-paint', (e) => { window.vitals.lcp = Math.round(e.startTime); });
    watch('layout-shift', (e) => { if (!e.hadRecentInput) window.vitals.cls += e.value; });
    watch('event', (e) => { if (e.interactionId) window.vitals.inp = Math.max(window.vitals.inp, e.duration); }, { durationThreshold: 16 });
  });
  await page.goto(path || formPath);
  await page.waitForLoadState('networkidle');
  await use(page);
  await page.waitForTimeout(300); // the last tap is reported a moment later
  const vitals = await page.evaluate(() => window.vitals);
  await context.close();
  return vitals;
}

for (const [name, what] of Object.entries(PAGES)) {
  test(`${name} is fast on a slow phone`, async ({ browser }) => {
    const runs = [];
    const good = (v) => v.lcp > 0 && v.inp > 0 && Object.entries(GOOD).every(([key, most]) => v[key] <= most);
    while (runs.length < TRIES && !runs.some(good)) runs.push(await measure(browser, what));
    test.info().annotations.push({ type: 'speed', description: JSON.stringify(runs) });
    if (process.env.SPEED) console.log(name, JSON.stringify(runs));
    expect(runs.some(good), `LCP, INP and shift within ${JSON.stringify(GOOD)}: ${JSON.stringify(runs)}`).toBe(true);
  });
}
