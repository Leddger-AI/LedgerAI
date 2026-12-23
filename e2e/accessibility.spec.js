import { createRequire } from 'node:module';
import { PATH_TAB_MAP } from '../src/dashboardTabs.js';
import { expect } from './fixtures.js';
import { DIALOGS, activeFormPath, loadSample, sampleTest, visitEach } from './sample.js';

const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const test = sampleTest('accessibility');
test.describe.configure({ timeout: 60_000 });
test.beforeAll(({ request }) => loadSample(request, 'accessibility'));

// WCAG 2.1 A and AA with axe-core: contrast, names, labels, roles.
// The spreadsheet is another project's component and draws on a canvas.
async function axe(page, root) {
  if (!await page.evaluate(() => !!window.axe)) await page.addScriptTag({ path: AXE });
  return page.evaluate(async selector => {
    const { violations } = await window.axe.run(
      { include: [selector], exclude: [['.fortune-container']] },
      { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'], resultTypes: ['violations'] },
    );
    return violations.flatMap(({ id, nodes }) => nodes.map(({ target, any }) => {
      const { contrastRatio, fgColor, bgColor } = any[0]?.data || {};
      return `${id}: ${target.join(' ')}${contrastRatio ? ` ${contrastRatio}:1 ${fgColor} on ${bgColor}` : ''}`;
    }));
  }, root);
}

// Things that react to a click but cannot be reached with the Tab key.
const mouseOnly = (page, root) => page.evaluate(selector => {
  const found = [];
  const focusable = 'button, a[href], input, select, textarea, summary, [tabindex="0"], [contenteditable="true"]';
  for (const el of document.querySelector(selector).querySelectorAll('*')) {
    const props = el[Object.keys(el).find(key => key.startsWith('__reactProps$'))];
    if (!props?.onClick || el.matches(focusable) || el.closest('.fortune-container, .recharts-wrapper') || el.matches('label, dialog, .menu-backdrop')) continue;
    if (!el.getClientRects().length) continue;
    found.push(`${el.tagName.toLowerCase()}.${el.getAttribute('class')} "${el.textContent.trim().slice(0, 30)}"`);
  }
  return found;
}, root);

// Controls that look the same with and without keyboard focus.
const noFocusStyle = (page, root) => page.evaluate(selector => {
  const found = [];
  const box = el => el.closest('.button-card') || el.parentElement;
  const look = el => { const s = getComputedStyle(el); return [s.outlineStyle === 'none' ? '' : s.outlineWidth + s.outlineColor, s.boxShadow, s.borderColor].join('|'); };
  const style = document.head.appendChild(document.createElement('style'));
  style.textContent = '* { transition: none !important; }';
  document.activeElement.blur();
  for (const el of document.querySelector(selector).querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea, [tabindex="0"], [contenteditable="true"]')) {
    if (!el.getClientRects().length || el.disabled || el.closest('.fortune-container, [inert]')) continue;
    const parent = box(el);
    const before = look(el) + look(parent);
    el.focus({ focusVisible: true, preventScroll: true });
    if (document.activeElement === el && look(el) + look(parent) === before) found.push(`${el.tagName.toLowerCase()}.${el.className} "${(el.textContent || el.placeholder || '').trim().slice(0, 30)}"`);
    el.blur();
  }
  style.remove();
  return found;
}, root);

// Controls where a tap 21px from the middle misses. Tests the real target, so
// a label, or padding added around a small icon, counts.
const smallTargets = (page, root) => page.evaluate(selector => {
  const found = [];
  const exceptions = '.fortune-container, .ag-root-wrapper, .small-target, .ov-bar, .ov-dotcell, .ov-legend, .ov-ring-i, p';
  for (const el of document.querySelector(selector).querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea, [role="button"]')) {
    if (el.closest(exceptions) || el.disabled || !el.getClientRects().length) continue;
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const box = (el.closest('label') || el).getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const hits = (dx, dy) => {
      const hit = document.elementFromPoint(x + dx, y + dy);
      return !hit || el.contains(hit) || !!hit.closest('label')?.contains(el);
    };
    const wide = hits(-21, 0) && hits(21, 0) || box.left < 21;
    const tall = hits(0, -21) && hits(0, 21);
    if (wide && tall) continue;
    found.push(`${el.tagName.toLowerCase()}.${el.className} "${(el.textContent || el.title || el.placeholder || el.type || '').trim().slice(0, 24)}" ${Math.round(box.width)}x${Math.round(box.height)}`);
  }
  return found;
}, root);

const paths = Object.keys(PATH_TAB_MAP);
const half = Math.ceil(paths.length / 2);
for (const [part, some] of [['first half', paths.slice(0, half)], ['second half', paths.slice(half)]]) {
  test(`pages can be read and used with a keyboard, ${part}`, async ({ open }) => {
    const page = await open('laptop');
    const problems = {};
    await visitEach(page, some, async path => {
      const found = [...await axe(page, 'body')];
      for (const item of await mouseOnly(page, 'body')) found.push(`mouse only: ${item}`);
      for (const item of await noFocusStyle(page, 'body')) found.push(`focus not visible: ${item}`);
      if (found.length) problems[path] = found;
    });
    expect(problems).toEqual({});
  });
}

test('touch targets are large enough on a phone', async ({ open }) => {
  const page = await open('phone');
  const problems = {};
  await visitEach(page, paths, async path => {
    const found = await smallTargets(page, 'body');
    if (found.length) problems[path] = found;
  });
  expect(problems).toEqual({});
});

test('public pages and the candidate form can be read and used with a keyboard', async ({ open }) => {
  const page = await open('phone', { signedIn: false });
  const problems = {};
  for (const path of ['/', '/login', '/privacy', '/terms', activeFormPath('accessibility')]) {
    await page.goto(path);
    if (path.startsWith('/form')) await expect(page.getByRole('heading', { name: 'Employee review 2026' })).toBeVisible();
    await page.waitForTimeout(300);
    const found = [...await axe(page, 'body')];
    for (const item of await mouseOnly(page, 'body')) found.push(`mouse only: ${item}`);
    for (const item of await noFocusStyle(page, 'body')) found.push(`focus not visible: ${item}`);
    if (found.length) problems[path] = found;
  }
  expect(problems).toEqual({});
});

// Parts of a page that only show after a choice.
const PANELS = [
  ['/dashboard/templates/drafts', [/^Summer internship/, 'Schedule']],
  ['/dashboard/templates/drafts', ['Employee review 2026']],
  ['/dashboard/templates/drafts', ['Team retrospective']],
  ['/dashboard/templates/studio', ['Edit Full Name']],
  ['/dashboard/email-automation', ['New template']],
  ['/dashboard/teams', ['Add team member']],
  ['/dashboard/teams', ['Edit Marcus Vance']],
  ['/dashboard/projects', ['Edit Website relaunch']],
  ['/dashboard/attribution', ['Split']],
  ['/dashboard/projects', ['Show archived (1)']],
  ['/dashboard/calendar', ['Log a meeting']],
  ['/dashboard/settings/email', ['Add Email Account']],
];
for (const screen of ['laptop', 'phone']) {
  test(`panels that open in the page can be read and used on a ${screen}`, async ({ open }) => {
    const page = await open(screen);
    const problems = {};
    for (const [path, openers] of PANELS) {
      await page.goto(path);
      for (const name of openers) await page.locator('.dashboard-viewport').getByRole('button', { name, exact: typeof name === 'string' }).first().press('Enter');
      await page.waitForTimeout(200);
      const root = await page.locator('dialog[open]').count() ? 'dialog[open]' : '.dashboard-viewport';
      const found = [...await axe(page, root), ...await mouseOnly(page, root), ...await noFocusStyle(page, root)];
      if (screen === 'phone') found.push(...await smallTargets(page, root));
      if (found.length) problems[`${path}: ${openers.at(-1)}`] = found;
    }
    expect(problems).toEqual({});
  });
}

test('dialogs can be read and used with a keyboard, and close with Escape', async ({ open }) => {
  const page = await open('phone');
  for (const [path, openers] of DIALOGS) {
    await test.step(`${path}: ${openers.at(-1)}`, async () => {
      await page.goto(path);
      let opener;
      for (const name of openers) {
        opener = page.locator('dialog, .dashboard-viewport').last().getByRole('button', { name, exact: true }).first();
        await opener.press('Enter');
      }
      if (!await page.locator('dialog[open]').count()) return; // opens inside the page
      await page.waitForTimeout(200);
      await page.locator('dialog[open]').last().evaluate(el => { el.id = 'top-dialog'; });
      expect(await axe(page, '#top-dialog')).toEqual([]);
      expect(await mouseOnly(page, '#top-dialog')).toEqual([]);
      expect(await smallTargets(page, '#top-dialog')).toEqual([]);
      expect(await noFocusStyle(page, '#top-dialog')).toEqual([]);

      // Tab stays inside the dialog, and Escape leads back to where you were.
      for (let i = 0; i < 25; i++) {
        await page.keyboard.press('Tab');
        expect(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement.closest('#top-dialog'))).toBe(true);
      }
      const before = await page.locator('dialog[open]').count();
      await page.keyboard.press('Escape');
      await expect(page.locator('dialog[open]')).toHaveCount(before - 1);
      if (openers.length === 1) await expect(opener).toBeFocused();
    });
  }
});

test('a question is asked in the page, and nothing happens unless you confirm', async ({ open }) => {
  const page = await open('laptop');
  await page.goto('/dashboard/teams');
  const remove = page.getByRole('button', { name: 'Remove Marcus Vance' });
  await remove.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  expect(await axe(page, 'dialog[open]')).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(remove).toBeFocused();

  await remove.press('Enter');
  await dialog.getByRole('button', { name: /^Remove/ }).press('Enter');
  await expect(dialog).toBeHidden();
  await expect(remove).toHaveCount(0);
});

test('an error message can be read and closed with a keyboard', async ({ open }) => {
  const page = await open('phone');
  await page.goto('/dashboard/files');
  await page.route(/\/api\/spreadsheets\/[0-9a-f]{24}$/, route => route.fulfill({ status: 500, json: { error: 'down' } }));
  await page.getByRole('button', { name: 'Export' }).first().press('Enter');
  const message = page.getByRole('status').getByText('Failed to export file. Please try again.');
  await expect(message).toBeVisible();
  expect(await axe(page, '.message-bar')).toEqual([]);
  expect(await smallTargets(page, '.message-bar')).toEqual([]);
  await page.getByRole('button', { name: 'Dismiss message' }).press('Enter');
  await expect(message).toBeHidden();
});

test('form fields can be reordered with a keyboard', async ({ open }) => {
  const page = await open('laptop');
  await page.goto('/dashboard/templates/student');
  const order = () => page.locator('.canvas-block .card-button').evaluateAll(all => all.map(el => el.getAttribute('aria-label')));
  await expect(page.locator('.canvas-block').nth(1)).toBeVisible();
  const [first, second] = await order();
  await page.getByRole('button', { name: first.replace('Edit', 'Move'), exact: true }).press('Space');
  await page.waitForTimeout(200); // the library starts listening a moment later
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(300);
  await page.keyboard.press('Space');
  await expect.poll(async () => (await order()).slice(0, 2)).toEqual([second, first]);
});
