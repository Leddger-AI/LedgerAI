// Example data: one button fills every page, one takes it out again.
import { expect, test } from '@playwright/test';
import { EXAMPLES, signIn, watchProblems } from './helpers.js';

// A page, and something an example puts on it.
const PAGES = {
  '': 'Meetings to review (5)', alerts: 'Time budget 100%: Booking app', 'command-center': 'Booking app', calendar: 'Team stand-up', attribution: 'Catch-up with Maya',
  budgets: 'Website relaunch', projects: 'Ticket shop', teams: 'Maya Lindqvist', sourcing: 'Anya Kowalski', applications: 'Ada Eriksen', meet: 'Mateo Rossi', forms: 'Design internship',
  email: 'The spring internship opens soon', schedule: 'The spring internship opens soon', sent: '1 not sent', files: 'Applicants, spring round', analysis: 'How many reached each step',
  'template-analytics': 'Half-year review', reports: 'Per week', 'knowledge-base': 'How we hire.md', 'settings/departments': 'Engineering',
};

test('one button fills every page without a scroll bar anywhere, and one takes it out', async ({ page }) => {
  test.slow(); // every page
  const problems = watchProblems(page);
  await signIn(page, EXAMPLES);
  const main = page.locator('main.dashboard-viewport');
  await main.getByRole('button', { name: 'Add example data' }).click();
  await expect(main.getByText('You are looking at example data')).toBeVisible();
  for (const [path, text] of Object.entries(PAGES)) {
    await page.goto(`/dashboard/${path}`);
    await expect(main.getByText(text).first(), path).toBeVisible();
    // What a scroll bar would take away from the inside of its box.
    const bars = await page.evaluate(() => [...document.querySelectorAll('body *')].filter((el) => {
      const s = getComputedStyle(el);
      return /auto|scroll/.test(s.overflowX + s.overflowY) && (el.offsetWidth - el.clientWidth - parseFloat(s.borderLeftWidth) - parseFloat(s.borderRightWidth) > 1 || s.scrollbarWidth !== 'none');
    }).map((el) => el.className));
    expect(bars, path).toEqual([]);
  }

  // The browser made the key of the private applications, so it can open them.
  await page.goto('/dashboard/applications');
  await main.getByText('Ada Eriksen').click();
  await expect(page.getByText('A map of quiet places in the city')).toBeVisible();

  await page.goto('/dashboard/settings/security');
  await main.getByRole('button', { name: 'Remove example data' }).click();
  await page.getByRole('button', { name: 'Remove it' }).click();
  await expect(main.getByRole('button', { name: 'Add example data' })).toBeVisible();
  await page.goto('/dashboard');
  await expect(main.getByRole('listitem')).toHaveCount(3); // the first steps of a new account
  expect(problems).toEqual([]);
});
