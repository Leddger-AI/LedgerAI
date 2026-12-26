// Netlify asks this before it publishes (netlify.toml). Each published version uses up
// 15 of the 300 free credits a month, so a merge that leaves the website as it is does
// not count: exit code 0 skips it, 1 publishes. In doubt it publishes.
// It compares with what is live, not with the last merge: a version that Netlify did not
// publish, for example without credits, is made up for by the next merge.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

// Not part of the website. Anything new counts as part of it until it is listed here.
const NOT_WEBSITE = ['.github', '.gitignore', 'README.md', 'backend_rs', 'docs', 'e2e', 'eslint.config.js', 'playwright.config.js', 'pr_body.md', 'server'];

/** The file of the live site that holds the fingerprint. */
export const FILE = 'website.json';

/** A fingerprint of the committed files the website is built from; null without git. */
export function fingerprint() {
  try {
    const cwd = fileURLToPath(new URL('..', import.meta.url));
    const files = execFileSync('git', ['ls-tree', 'HEAD'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n');
    return createHash('sha256').update(files.filter((line) => !NOT_WEBSITE.includes(line.split('\t')[1])).join('\n')).digest('hex');
  } catch { return null; }
}

async function isLive() {
  const { BRANCH, URL: site = 'https://leddger-ai.netlify.app' } = process.env;
  if (BRANCH !== 'main') return false; // previews are free
  const mine = fingerprint();
  try {
    const answer = await fetch(`${site}/${FILE}`, { signal: AbortSignal.timeout(10_000) });
    return Boolean(mine) && (await answer.json()).fingerprint === mine;
  } catch { return false; } // not there yet, or not to be reached
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const skip = await isLive();
  console.log(skip ? 'The website is the same as the live one. Nothing to publish.' : 'Publishing.');
  process.exitCode = skip ? 0 : 1;
}
