import { api } from '../utils/api.js';
import { kept } from '../utils/server.js';
import { preloadAll } from './pageCode.js';

// What the pages of the menu open with.
const LISTS = [
  '/budgets/overview', '/budgets', '/projects', '/team-members', '/user/departments',
  '/candidates', '/submissions', '/drafts', '/drafts/answers', '/interviews',
  '/email/drafts', '/email/scheduled', '/email/suppressions', '/examples',
];

/** Gets the code and the lists of the other pages, so that they open at once. What fails is asked for again by its page. */
export async function warmUp() {
  if (navigator.connection?.saveData) return;
  preloadAll();
  await Promise.all(LISTS.filter((path) => !kept(path)).map((path) => api(path).catch(() => {})));
}
