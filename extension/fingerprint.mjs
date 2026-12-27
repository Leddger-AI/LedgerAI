// One number for everything the extension is made of.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';

export function fingerprint() {
  const folder = new URL('.', import.meta.url);
  const hash = createHash('sha256');
  for (const part of ['src', 'static']) for (const name of readdirSync(new URL(part, folder)).sort()) hash.update(name).update(readFileSync(new URL(`${part}/${name}`, folder)));
  for (const name of ['build.mjs', 'package-lock.json']) hash.update(readFileSync(new URL(name, folder)));
  return hash.digest('hex');
}
