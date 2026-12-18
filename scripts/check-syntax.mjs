// Run node --check on every scripts/*.mjs file.
// Usage: npm run check:scripts  (or: node scripts/check-syntax.mjs)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const files = fs
  .readdirSync(here)
  .filter((name) => name.endsWith('.mjs'))
  .sort();

let failed = 0;
for (const file of files) {
  const res = spawnSync(process.execPath, ['--check', path.join(here, file)], { encoding: 'utf8' });
  if (res.status !== 0) {
    failed += 1;
    console.error(`FAIL syntax: scripts/${file}\n${res.stderr ?? res.stdout ?? ''}`);
  } else {
    console.log(`PASS syntax: scripts/${file}`);
  }
}
if (failed) {
  console.error(`\n${failed} of ${files.length} script syntax checks failed.`);
  process.exit(1);
}
console.log(`\nAll ${files.length} script syntax checks passed.`);
