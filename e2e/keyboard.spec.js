// The five things people come here for, without a mouse. At every stop on the
// way the focus must be visible and not covered (WCAG 2.4.7 and 2.4.11).
import { test, expect } from '@playwright/test';
import { KEYS, addSender, api, openForm, signIn, unreadable, watchProblems } from './helpers.js';

const unique = (name) => `${name} ${Date.now().toString(36)}`;
const press = (page, ...keys) => keys.reduce((before, key) => before.then(() => page.keyboard.press(key)), Promise.resolve());

/** What is wrong with the place the keyboard is on now, or null. */
const wrongWithFocus = () => {
  const at = document.activeElement;
  if (!at || at === document.body) return null;
  const { outlineStyle, outlineWidth, boxShadow, borderColor } = getComputedStyle(at);
  const name = `${at.tagName} ${at.className} "${(at.getAttribute('aria-label') || at.textContent || '').slice(0, 40)}"`;
  if (!(outlineStyle !== 'none' && parseFloat(outlineWidth) > 0) && boxShadow === 'none') return `not visible (${borderColor}): ${name}`;
  const box = at.getBoundingClientRect();
  const inside = (x, y) => { const top = document.elementFromPoint(x, y); return top && (at.contains(top) || top.contains(at)); };
  const points = [0.1, 0.5, 0.9].flatMap((x) => [0.1, 0.5, 0.9].map((y) => [box.x + box.width * x, box.y + box.height * y]));
  return points.some(([x, y]) => inside(x, y)) ? null : `covered: ${name}`;
};
/** Presses Tab until `target` has the keyboard, looking at every stop. */
async function tabTo(page, target, key = 'Tab') {
  await expect(target).toBeVisible();
  const wrong = [];
  for (let i = 0; i < 80; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) { expect(wrong).toEqual([]); return; }
    await page.keyboard.press(key);
    // A page that scrolls needs a frame before it is where it is going.
    await page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
    const problem = await page.evaluate(wrongWithFocus);
    if (problem) wrong.push(problem);
  }
  throw new Error(`The keyboard does not get to ${target}`);
}
const go = async (page, target) => { await tabTo(page, target); await page.keyboard.press('Enter'); };
const write = async (page, target, text) => { await tabTo(page, target); await page.keyboard.type(text); };

test('1. signing in, and finding a page', async ({ page }) => {
  const problems = watchProblems(page);
  await page.goto('/login');
  await write(page, page.getByLabel('Email'), KEYS.email);
  await write(page, page.getByLabel('Password', { exact: true }), KEYS.password);
  await go(page, page.getByRole('button', { name: 'Sign in', exact: true }));
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.locator('.opening')).toBeVisible();
  await press(page, 'Control+k'); // the pages behind the animation cannot be reached yet
  await expect(page.locator('.opening')).toHaveCount(0, { timeout: 25_000 });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await press(page, 'Control+k');
  await page.keyboard.type('budg');
  await expect(page.getByRole('option').first()).toContainText('budgets');
  await press(page, 'Enter');
  await expect(page).toHaveURL(/\/dashboard\/budgets$/);
  await expect(page.locator('main')).toBeFocused();
  expect(problems).toEqual([]);
});

test('2. time: emptying the attribution queue is celebrated once', async ({ page }) => {
  const problems = watchProblems(page);
  await signIn(page, KEYS);
  const { projects } = await api(page, '/projects', undefined, 'get');
  if (!projects.length) await api(page, '/projects', { name: 'Harbour', code: 'HAR' });
  for (const { id } of (await api(page, '/meetings', undefined, 'get')).meetings) await api(page, `/meetings/${id}`, undefined, 'delete');
  for (const [i, title] of ['Weekly', 'Weekly', 'Kick-off'].entries()) {
    const start = new Date(Date.now() - (i + 1) * 86_400_000);
    await api(page, '/meetings', {
      title, startTime: start, endTime: new Date(+start + 36e5), durationMinutes: 60, attendees: [{ name: 'A' }, { name: 'B' }],
      aiProject: 'Harbour', aiConfidence: 45, requiresHumanReview: true,
    });
  }
  await page.goto('/dashboard/attribution');
  const accept = page.getByRole('button', { name: /^Accept Harbour for / });
  await expect(accept).toHaveCount(3);
  const names = await accept.evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')));
  expect(new Set(names).size, `two meetings with one title can be told apart: ${names}`).toBe(3);

  await tabTo(page, accept.first());
  // The row goes, and the others move up to its place instead of jumping.
  const moving = page.evaluate(() => new Promise((done) => {
    const look = () => { const n = document.getAnimations().filter((a) => a.effect.target?.dataset?.row).length; if (n) done(n); else requestAnimationFrame(look); };
    look();
  }));
  await press(page, 'a');
  expect(await moving).toBe(2);
  await expect(accept).toHaveCount(2);
  await press(page, 'a', 'a');
  const done = page.getByRole('heading', { name: 'The queue is empty' });
  await expect(done).toBeFocused(); // so it is read out
  await expect(page.locator('main')).toContainText('You settled 3 meetings: 6 h now count for the right project.');
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  expect(await unreadable(page)).toEqual([]);
  // Z at once after a decision, before the server has answered.
  await page.route('**/attribution', async (route) => { await new Promise((r) => { setTimeout(r, 300); }); await route.continue(); });
  await press(page, 'z');
  await expect(accept).toBeFocused();
  const last = await accept.getAttribute('aria-label');
  await press(page, 'a', 'z');
  await expect(accept).toBeFocused();
  await expect(accept, 'the last decision, not the one before').toHaveAttribute('aria-label', last);
  await press(page, 'a');
  await expect(done).toBeFocused();
  await go(page, page.getByRole('link', { name: 'See the time per project' }));
  await expect(page).toHaveURL(/command-center/);

  // Only for the person who did the work, only then.
  await page.goto('/dashboard/attribution');
  await expect(page.getByRole('heading', { name: 'Nothing to review' })).toBeVisible();
  await expect(done).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('3. forms: making one, publishing it, and answering it', async ({ page, browser }) => {
  const problems = watchProblems(page);
  await signIn(page, KEYS);
  await page.goto('/dashboard/forms/builder?start=student');
  const title = unique('Internship');
  await tabTo(page, page.getByLabel('Form title'));
  await press(page, 'Control+a');
  await page.keyboard.type(title);
  await expect(page.getByText('All changes are saved.')).toBeVisible();
  await tabTo(page, page.getByRole('button', { name: 'Publish', exact: true }), 'Shift+Tab');
  await press(page, 'Enter');
  const dialog = page.getByRole('dialog');
  await go(page, dialog.getByRole('button', { name: 'Publish' }));
  await expect(dialog.getByRole('heading', { name: 'Your form is live' })).toBeVisible();
  const link = await dialog.getByRole('link', { name: 'Open the form' }).getAttribute('href');
  await press(page, 'Escape');
  await expect(dialog).toHaveCount(0);

  const visitor = await (await browser.newContext({ viewport: { width: 375, height: 740 } })).newPage();
  await visitor.goto(link);
  const send = visitor.getByRole('button', { name: 'Send answers' });
  await go(visitor, send);
  const summary = visitor.getByRole('alert', { name: '2 answers need another look' });
  await expect(summary).toBeFocused(); // read out first, and each line leads to its question
  await go(visitor, summary.getByRole('link').first());
  await expect(visitor.getByLabel('Full Name')).toBeFocused();
  await visitor.keyboard.type('Asha Rao');
  await write(visitor, visitor.getByLabel('College Email'), 'asha@college.test');
  await go(visitor, send);
  await expect(visitor.getByRole('heading', { level: 1, name: 'Your answers were sent' })).toBeFocused();
  await visitor.context().close();
  expect(problems).toEqual([]);
});

test('4. hiring: moving a candidate and writing a note', async ({ page }) => {
  const problems = watchProblems(page);
  await signIn(page, KEYS);
  const name = unique('Noor');
  const form = await openForm(page, unique('Design'));
  await form.answer({ fullName: name, collegeEmail: `n${Date.now()}@college.test` });
  await page.goto('/dashboard/sourcing');
  const card = page.getByRole('link', { name: new RegExp(name) });
  await go(page, card);
  const panel = page.getByRole('dialog', { name });
  await tabTo(page, panel.getByLabel('Status'));
  await page.keyboard.type('Interview');
  await expect(page.getByText(`${name}: Interview`)).toBeVisible();
  await write(page, panel.getByLabel('New note'), 'Strong portfolio');
  await go(page, panel.getByRole('button', { name: 'Save note' }));
  await expect(panel.getByText('Strong portfolio')).toBeVisible();
  await press(page, 'Escape');
  await expect(panel).toHaveCount(0);
  await expect(card, 'back where it was opened').toBeFocused();
  await expect(page.getByRole('region', { name: 'Interview', exact: true })).toContainText(name);
  expect(problems).toEqual([]);
});

test('5. email: from a new message to its review, without sending it', async ({ page }) => {
  const problems = watchProblems(page);
  await signIn(page, KEYS);
  await addSender(page, `${Date.now()}@e2e.test`);
  await page.goto('/dashboard/email?draft=new');
  await write(page, page.getByLabel('Subject'), 'Your first day');
  await write(page, page.getByRole('textbox', { name: 'Message' }), 'Welcome!');
  for (let i = 0; i < 25; i++) await press(page, 'Enter', 'x'); // so long that its preview scrolls
  await expect(page.getByText('Your message is saved.')).toBeVisible();
  await go(page, page.getByRole('button', { name: 'Next: People' }));
  await tabTo(page, page.getByRole('tab', { selected: true }).first());
  for (let i = 0; i < 4 && !await page.getByLabel('Email addresses').isVisible(); i++) await press(page, 'ArrowRight');
  await write(page, page.getByLabel('Email addresses'), 'ada@example.test');
  await go(page, page.getByRole('button', { name: 'Next: Review' }));
  await tabTo(page, page.getByRole('button', { name: 'Send 1 email' }));
  // The recorder of the test run wants to run in the preview too. Nothing may.
  expect(problems.filter((p) => !p.includes("Blocked script execution in 'about:srcdoc'"))).toEqual([]);
});

test('with less motion nothing moves, and everything is in its last place', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signIn(page, KEYS);
  const moving = () => page.evaluate(() => document.getAnimations().filter((a) => a.effect.getTiming().duration > 1).length);
  const held = Promise.withResolvers();
  await page.route('**/api/projects', async (route) => { await held.promise; await route.continue(); });
  await page.goto('/dashboard/projects');
  await expect(page.locator('.ui-skeleton:visible')).toHaveCount(1);
  expect(await moving()).toBe(0);
  held.resolve();
  await page.getByRole('button', { name: 'New project' }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await moving()).toBe(0);
  await expect(page.getByRole('dialog')).toHaveCSS('opacity', '1');
});
