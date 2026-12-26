// Colours and fonts have one home: src/styles/tokens.css. This fails when a
// new one is written anywhere else. Run with: npm run lint
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Colours that are data or pictures, not our interface. The number is how
// many lines each file may have: lower it when some go, never raise it.
const ALLOWED = {
  'src/account/SignIn.jsx': 4, // Google's logo
};

const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/i;
const FONT = /fonts\.googleapis\.com|(?:font-family|fontFamily)\s*:\s*(?!\s|['"]?(?:var\(|inherit))['"]?[A-Za-z]/;

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (
  entry.isDirectory() ? files(join(dir, entry.name)) : /\.(css|jsx)$/.test(entry.name) ? [join(dir, entry.name)] : []
));
const blankComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));

const problems = [];
for (const file of files('src')) {
  if (file.endsWith('styles/tokens.css')) continue;
  const lines = blankComments(readFileSync(file, 'utf8')).split('\n');
  const where = (rule) => lines.flatMap((line, i) => (rule.test(line) ? [`${file}:${i + 1}: ${line.trim().slice(0, 110)}`] : []));
  const colors = where(HEX);
  if (colors.length > (ALLOWED[file] || 0)) problems.push(...colors);
  // The front page's headline has three fonts of its own (src/assets/headline).
  problems.push(...where(FONT).filter((line) => !/fontFamily: (f|fontStack)|landing\.css:\d+: @font-face \{ font-family: Headline /.test(line)));
}

if (problems.length) {
  console.error(`Use a name from src/styles/tokens.css instead:\n${problems.join('\n')}`);
  process.exit(1);
}
