// What nobody uses goes: tokens, CSS classes and packages. Run with: npm run lint
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const list = (...patterns) => execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '--deduplicate', ...patterns], { encoding: 'utf8' }).split('\n').filter(Boolean);
const read = (files) => files.map((file) => { try { return readFileSync(file, 'utf8'); } catch { return ''; } }); // deleted, not committed yet
const css = read(list('src/*.css')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
const code = read(list('src/*.js', 'src/*.jsx', 'index.html')).join('\n');
const has = (text, word) => new RegExp(`(?<![\\w-])${word}(?![\\w-])`).test(text);
const problems = [];

const tokens = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
for (const name of tokens) if (!has(css.replaceAll(`${name}:`, ''), name) && !has(code.replace(/'--[\w-]+':/g, ''), name)) problems.push(`token ${name}`);

// `time-alert-${tone}` in the code uses every class that starts with time-alert-
const starts = [...code.matchAll(/([a-zA-Z][\w-]*-)\$\{/g)].map((m) => m[1]);
const classes = new Set([...css.matchAll(/([^{}]+)\{/g)].flatMap(([, selector]) => [...selector.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1])));
const outside = /^(fortune|luckysheet)-/; // the spreadsheet's own
for (const name of classes) if (!outside.test(name) && !has(code, name) && !starts.some((s) => name.startsWith(s))) problems.push(`class .${name}`);

for (const [file, folders] of [['package.json', ['src', 'scripts', 'e2e', 'vite.config.js']], ['server/package.json', ['server', 'e2e']]]) {
  const uses = read(list(...folders).filter((f) => /\.(m?js|jsx|css)$/.test(f))).join('\n');
  for (const name of Object.keys(JSON.parse(readFileSync(file, 'utf8')).dependencies)) {
    if (!new RegExp(`['"]${name}(/[^'"]*)?['"]`).test(uses)) problems.push(`package ${name} in ${file}`);
  }
}

if (problems.length) {
  console.error(`Nothing uses these. Remove them:\n${problems.join('\n')}`);
  process.exit(1);
}
