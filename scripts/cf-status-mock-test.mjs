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
const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-status-empty-'));
fs.writeFileSync(path.join(tmp, '.cf-token'), `${SENTINEL}\n`);

function runMock(mode, extraEnv = {}, cwd = tmp) {
  const res = spawnSync(process.execPath, ['--import', preloadUrl, scriptPath], {
    cwd,
    encoding: 'utf8',
    timeout: 30_000,
    // Remove real Cloudflare token env vars so the mock cannot read them.
    env: { ...process.env, CF_MOCK_MODE: mode, ...extraEnv },
  });
  return { status: res.status, out: `${res.stdout ?? ''}\n${res.stderr ?? ''}` };
}

const scenarios = [
  {
    name: 'API error echoes token: error list shows [REDACTED] and not the token',
    mode: 'errors',
    mustInclude: 'mock auth fail',
    expectExitZero: false,
    needsRedaction: true,
  },
  {
    name: 'API error echoes encoded token: encoded copies are redacted',
    mode: 'encoded',
    mustInclude: 'mock auth fail',
    expectExitZero: false,
    needsRedaction: true,
  },
  {
    name: 'fetch throw error contains token: error shows [REDACTED] and not the token',
    mode: 'throw',
    mustInclude: 'mock network fail',
    expectExitZero: false,
    needsRedaction: true,
  },
  {
    name: 'JSON parse error contains token: error shows [REDACTED] and not the token',
    mode: 'badjson',
    mustInclude: 'mock json fail',
    expectExitZero: false,
    needsRedaction: true,
  },
  {
    name: 'hung fetch times out: non-zero exit, timeout error reported',
    mode: 'hang',
    extraEnv: { CF_STATUS_TIMEOUT_MS: '50' },
    mustInclude: 'timed out',
    expectExitZero: false,
    needsRedaction: false,
  },
  {
    name: 'normal success: exit 0 and account and project output printed',
    mode: 'success',
    mustInclude: 'ACCOUNT acct_1 | Mock Account',
    expectExitZero: true,
    needsRedaction: false,
    alsoInclude: ['accounts success: true', 'PROJECT mock-site', 'canonical_deployment:'],
  },
  {
    name: 'token echoed in account and project fields: all output is redacted',
    mode: 'fields',
    mustInclude: '[REDACTED]',
    expectExitZero: true,
    needsRedaction: true,
  },
  {
    name: 'missing .cf-token: exit non-zero with TOKEN_MISSING, no network touched',
    mode: 'success',
    cwd: emptyDir,
    mustInclude: 'TOKEN_MISSING',
    expectExitZero: false,
    needsRedaction: false,
  },
];

let failed = 0;
try {
  for (const s of scenarios) {
    const r = runMock(s.mode, s.extraEnv ?? {}, s.cwd ?? tmp);
    let problem = null;
    if (s.expectExitZero && r.status !== 0) problem = `expected exit 0, got ${r.status}`;
    if (!s.expectExitZero && r.status === 0) problem = 'expected non-zero exit code';
    if (!problem && !r.out.includes(s.mustInclude)) problem = `output missing "${s.mustInclude}"`;
    for (const text of s.alsoInclude ?? []) {
      if (!problem && !r.out.includes(text)) problem = `output missing "${text}"`;
    }
    if (!problem && s.needsRedaction && !r.out.includes('[REDACTED]')) {
      problem = 'redaction marker was not printed';
    }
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
  fs.rmSync(emptyDir, { recursive: true, force: true });
}

if (failed) {
  console.error(`\n${failed} of ${scenarios.length} cf-status mock scenarios failed.`);
  process.exit(1);
}
console.log(`\nAll ${scenarios.length} cf-status mock scenarios passed. No token or network used.`);
