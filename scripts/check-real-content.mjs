// Fails when made-up content that phase 0 removed comes back into the app.
// Run with: npm run lint
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const BANNED = [
  /mock calculation|MOCK-CODE|using mock data/i,
  /coming soon/i,
  /plagiarism|AI match score|commit pulse|\d+% ?match/i,
  /RLS\s*(<br ?\/>)?\s*ON\b/,
  /military-grade/i,
  /\bLeddger\b(?!-AI\/)|\bLedger AI\b/, // the product name is LedgerAI; the GitHub account is Leddger-AI
];

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (
  entry.isDirectory() ? files(join(dir, entry.name)) : /\.(jsx?|html)$/.test(entry.name) ? [join(dir, entry.name)] : []
));

const found = [...files('src'), 'index.html'].flatMap((file) => (
  readFileSync(file, 'utf8').split('\n').flatMap((line, i) => (
    BANNED.some((rule) => rule.test(line)) ? [`${file}:${i + 1}: ${line.trim().slice(0, 120)}`] : []
  ))
));

if (found.length) {
  console.error(`Made-up or placeholder content:\n${found.join('\n')}`);
  process.exit(1);
}
