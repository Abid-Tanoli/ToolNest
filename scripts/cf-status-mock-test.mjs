// Runs scripts/cf-status.mjs against a local fetch mock. No token, no network.
// Usage: npm run test:cf-status-mock  (or: node scripts/cf-status-mock-test.mjs)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const preloadUrl = new URL('./cf-status-mock-preload.mjs', import.meta.url).href;
const scriptPath = path.join(here, 'cf-status.mjs');
// Sentinel token: must never show up in stdout or stderr.
const SENTINEL = 'cf_test_sentinel_token_must_never_be_printed_7c4d1e';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-status-mock-'));
fs.writeFileSync(path.join(tmp, '.cf-token'), `${SENTINEL}\n`);

function runMock(mode) {
  const res = spawnSync(process.execPath, ['--import', preloadUrl, scriptPath], {
    cwd: tmp,
    encoding: 'utf8',
    timeout: 30_000,
    env: { ...process.env, CF_MOCK_MODE: mode },
  });
  return { status: res.status, out: `${res.stdout ?? ''}\n${res.stderr ?? ''}` };
}

const scenarios = [
  {
    name: 'API error echoes token: error list shows [REDACTED] and not the token',
    mode: 'errors',
    mustInclude: 'mock auth fail',
    expectExitZero: true,
  },
  {
    name: 'fetch throw error contains token: error shows [REDACTED] and not the token',
    mode: 'throw',
    mustInclude: 'mock network fail',
    expectExitZero: false,
  },
  {
    name: 'JSON parse error contains token: error shows [REDACTED] and not the token',
    mode: 'badjson',
    mustInclude: 'mock json fail',
    expectExitZero: false,
  },
];

let failed = 0;
try {
  for (const s of scenarios) {
    const r = runMock(s.mode);
    let problem = null;
    if (s.expectExitZero && r.status !== 0) problem = `expected exit 0, got ${r.status}`;
    if (!s.expectExitZero && r.status === 0) problem = 'expected non-zero exit code';
    if (!problem && !r.out.includes(s.mustInclude)) problem = `failure output missing "${s.mustInclude}"`;
    if (!problem && !r.out.includes('[REDACTED]')) problem = 'redaction marker was not printed';
    if (!problem && r.out.includes(SENTINEL)) problem = 'sentinel token leaked in output';
    if (problem) {
      failed += 1;
      console.error(
        `FAIL mock test: ${s.name}\n  reason: ${problem}\n  exit: ${r.status}\n------ output ------\n${r.out}\n-------------------`,
      );
    } else {
      console.log(`PASS mock test: ${s.name}`);
    }
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

if (failed) {
  console.error(`\n${failed} of ${scenarios.length} cf-status mock scenarios failed.`);
  process.exit(1);
}
console.log(`\nAll ${scenarios.length} cf-status mock scenarios passed. No token or network used.`);
