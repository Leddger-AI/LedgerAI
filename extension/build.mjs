// Puts the extension together in dist/ and packs it into the website's
// public/recorder/ledgerai-recorder.zip. SITE is the address of LedgerAI.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { fingerprint } from './fingerprint.mjs';
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

process.chdir(new URL('.', import.meta.url).pathname);
const { SITE, OUT = 'dist' } = process.env;
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

await build({
  entryPoints: ['background', 'ledgerai', 'meet', 'popup', 'microphone', 'recorder', 'writer', 'tap'].map((name) => `src/${name}.js`),
  outdir: OUT, bundle: true, minify: true, format: 'esm', target: 'chrome116', legalComments: 'none',
  // Only the part of the speech engine that runs on every processor. The rest needs 30 MB more.
  alias: { 'onnxruntime-web/webgpu': 'onnxruntime-web/wasm' },
});
for (const file of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) copyFileSync(`node_modules/onnxruntime-web/dist/${file}`, `${OUT}/${file}`);
cpSync('static', OUT, { recursive: true });
writeFileSync(`${OUT}/built-from.txt`, fingerprint()); // a test compares it, so that the download is never an old one
const manifest = JSON.parse(readFileSync('static/manifest.json', 'utf8'));
if (SITE) { // for tests and development
  const own = manifest.content_scripts.find((c) => c.js.includes('ledgerai.js'));
  own.matches = [`${new URL(SITE).protocol}//${new URL(SITE).hostname}/*`];
  manifest.host_permissions = [...manifest.host_permissions, ...own.matches];
  writeFileSync(`${OUT}/manifest.json`, JSON.stringify(manifest, null, 2));
} else {
  mkdirSync('../public/recorder', { recursive: true });
  const zip = '../public/recorder/ledgerai-recorder.zip';
  rmSync(zip, { force: true });
  execFileSync('zip', ['-q', '-r', '-X', '-9', `../${zip}`, '.'], { cwd: OUT });
}
