// Runs scripts/camelrun-agent.mjs against a local fetch mock. No API key, no network, no credit.
// Usage: npm run test:camelrun-mock  (or: node scripts/camelrun-mock-test.mjs)
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const preloadUrl = new URL('./camelrun-mock-preload.mjs', import.meta.url).href;
const scriptPath = path.join(here, 'camelrun-agent.mjs');
// Sentinel key: must never show up in stdout or stderr, on success or failure.
const SENTINEL_KEY = 'cr_test_sentinel_key_must_never_be_printed_9f3a2b';

function runMock(env = {}, args = []) {
  const res = spawnSync(process.execPath, ['--import', preloadUrl, scriptPath, ...args], {
    encoding: 'utf8',
    timeout: 30_000,
    env: {
      ...process.env,
      // Dummy key: the mock never uses it and the script never prints it.
      CAMELRUN_API_KEY: 'cr_test_mock',
      ...env,
    },
  });
  const out = `${res.stdout ?? ''}\n${res.stderr ?? ''}`;
  return { status: res.status, out };
}

const scenarios = [
  {
    name: 'normal run: exit 0, both turns pass, all cleanup steps called, all resources verified gone',
    env: {},
    expect: (r) => {
      if (r.status !== 0) return `expected exit 0, got ${r.status}`;
      if (!r.out.includes('PASS turn 1')) return 'turn 1 did not pass';
      if (!r.out.includes('PASS turn 2')) return 'turn 2 did not pass';
      if (!r.out.includes('PASS camelRun answered both turns')) return 'final PASS line missing';
      if (!r.out.includes('run id: ')) return 'run id was not printed';
      for (const step of ['session', 'agent', 'environment']) {
        if (!r.out.includes(`LABEL ${step}`)) return `${step} was not labeled for cleanup`;
        if (!r.out.includes(`CLEANUP CALL ${step}`)) return `cleanup ${step} was not called`;
        if (!r.out.includes(`VERIFY CALL ${step}`)) return `verify ${step} was not called`;
        if (!r.out.includes(`PASS cleanup verify: ${step}`)) return `verify ${step} did not pass`;
      }
    },
  },
  {
    name: 'sentinel key success: exit 0, sentinel key never appears in output',
    env: { CAMELRUN_API_KEY: SENTINEL_KEY },
    expect: (r) => {
      if (r.status !== 0) return `expected exit 0, got ${r.status}`;
      if (!r.out.includes('PASS camelRun answered both turns')) return 'final PASS line missing';
      if (r.out.includes(SENTINEL_KEY)) return 'sentinel API key leaked in output';
    },
  },
  ...[
    { label: 'send fail', env: { MOCK_FAIL_SEND: '1' }, mustInclude: 'mock send fail', noFinalPass: true },
    { label: 'cleanup fail (all)', env: { MOCK_FAIL_CLEANUP: 'all' }, mustInclude: 'CLEANUP FAIL environment', noFinalPass: false },
    { label: 'verify still exists (all)', env: { MOCK_STILL_EXISTS: 'all' }, mustInclude: 'CLEANUP VERIFY FAIL environment', noFinalPass: false },
    { label: 'timeout', env: { MOCK_TIMEOUT: '1', CAMELRUN_TURN_TIMEOUT_MS: '50' }, mustInclude: 'timed out after', noFinalPass: true },
  ].map(({ label, env, mustInclude, noFinalPass }) => ({
    name: `sentinel key failure (${label}): exit non-zero, failure reported, sentinel key never appears in output`,
    env: { CAMELRUN_API_KEY: SENTINEL_KEY, ...env },
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      if (!r.out.includes(mustInclude)) return `failure output missing "${mustInclude}"`;
      if (r.out.includes(SENTINEL_KEY)) return 'sentinel API key leaked in output';
      if (noFinalPass && r.out.includes('PASS camelRun answered both turns')) return 'final pass should not appear';
    },
  })),
  ...[
    { label: 'send fail', env: { MOCK_FAIL_SEND: '1' }, mustInclude: 'FAIL:' },
    { label: 'cleanup fail (all)', env: { MOCK_FAIL_CLEANUP: 'all' }, mustInclude: 'CLEANUP FAIL session' },
    { label: 'verify fail (all)', env: { MOCK_FAIL_VERIFY: 'all' }, mustInclude: 'CLEANUP VERIFY FAIL session' },
    { label: 'session.error', env: { MOCK_SESSION_ERROR: '1' }, mustInclude: 'FAIL turn 1' },
    { label: 'agent create fail', env: { MOCK_FAIL_CREATE_AGENT: '1' }, mustInclude: 'FAIL:' },
    { label: 'session create fail', env: { MOCK_FAIL_CREATE_SESSION: '1' }, mustInclude: 'FAIL:' },
    { label: 'URL-encoded key echo', env: { MOCK_ECHO_ENCODED: 'url', MOCK_FAIL_SEND: '1' }, mustInclude: 'FAIL:' },
    { label: 'base64 key echo', env: { MOCK_ECHO_ENCODED: 'base64', MOCK_FAIL_CREATE_AGENT: '1' }, mustInclude: 'FAIL:' },
  ].map(({ label, env, mustInclude }) => ({
    name: `echoed key (${label}): API error echoes the key, output shows [REDACTED] and not the key`,
    env: { CAMELRUN_API_KEY: SENTINEL_KEY, MOCK_ECHO_KEY: '1', ...env },
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      if (!r.out.includes(mustInclude)) return `failure output missing "${mustInclude}"`;
      if (!r.out.includes('[REDACTED]')) return 'redaction marker was not printed';
      if (r.out.includes(SENTINEL_KEY)) return 'sentinel API key leaked in output';
    },
  })),
  {
    name: 'cleanup mode: full sweep without --all is refused and changes nothing',
    env: { MOCK_LEFTOVERS: '1' },
    args: ['--cleanup'],
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      if (!r.out.includes('Add --all')) return 'confirmation hint missing';
      if (r.out.includes('FOUND')) return 'refused sweep should not list resources';
      if (r.out.includes('CLEANUP CALL')) return 'refused sweep should not delete anything';
    },
  },
  {
    name: 'cleanup mode: list failure is reported, exit non-zero, nothing deleted',
    env: { MOCK_LEFTOVERS: '1', MOCK_FAIL_LIST: 'all' },
    args: ['--cleanup', '--all'],
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      if (!r.out.includes('LIST FAIL session')) return 'list failure was not reported';
      if (!r.out.includes('FAIL cleanup sweep')) return 'sweep failure line missing';
      if (r.out.includes('CLEANUP CALL')) return 'cleanup should not delete when list fails';
    },
  },
  {
    name: 'cleanup mode: delete HTTP 404 is treated as already gone and verify passes',
    env: { MOCK_LEFTOVERS: '1', MOCK_DELETE_404: 'all' },
    args: ['--cleanup', '--all'],
    expect: (r) => {
      if (r.status !== 0) return `expected exit 0, got ${r.status}`;
      for (const step of ['session', 'agent', 'environment']) {
        if (!r.out.includes(`CLEANUP OK ${step}`)) return `missing CLEANUP OK ${step}`;
        if (!r.out.includes('already gone (HTTP 404)')) return 'delete 404 was not reported';
        if (!r.out.includes(`PASS cleanup verify: ${step}`)) return `verify ${step} did not pass`;
      }
      if (!r.out.includes('PASS cleanup sweep: 6 leftover resource(s)')) return 'final sweep PASS line missing';
    },
  },
  {
    name: 'cleanup mode: verify HTTP 404 passes for all three resource kinds',
    env: { MOCK_VERIFY_404: 'all' },
    expect: (r) => {
      if (r.status !== 0) return `expected exit 0, got ${r.status}`;
      for (const step of ['session', 'agent', 'environment']) {
        if (!r.out.includes(`PASS cleanup verify: ${step}`)) return `verify ${step} did not pass`;
        if (!r.out.includes('(HTTP 404)')) return 'verify 404 was not reported';
      }
    },
  },
  {
    name: 'cleanup mode: paginated lists are read across all pages',
    env: { MOCK_LEFTOVERS: '1', MOCK_PAGINATED_LIST: '1' },
    args: ['--cleanup', '--all'],
    expect: (r) => {
      if (r.status !== 0) return `expected exit 0, got ${r.status}`;
      if (!r.out.includes('PASS cleanup sweep: 6 leftover resource(s)')) return 'not all paginated leftovers were removed';
      for (const step of ['session', 'agent', 'environment']) {
        if (!r.out.includes(`LIST page ${step} page=1`)) return `pagination page 2 for ${step} was not read`;
      }
    },
  },
  {
    name: 'reply echoing the key: reply output is redacted and the key is not printed',
    env: { CAMELRUN_API_KEY: SENTINEL_KEY, MOCK_ECHO_KEY_IN_REPLY: '1' },
    expect: (r) => {
      if (r.status !== 0) return `expected exit 0, got ${r.status}`;
      if (!r.out.includes('PASS camelRun answered both turns')) return 'final PASS line missing';
      if (!r.out.includes('[REDACTED]')) return 'redaction marker was not printed';
      if (r.out.includes(SENTINEL_KEY)) return 'sentinel API key leaked in output';
    },
  },
  {
    name: 'resource field echoing the key: session output is redacted and the key is not printed',
    env: { CAMELRUN_API_KEY: SENTINEL_KEY, MOCK_ECHO_KEY_IN_FIELDS: '1' },
    expect: (r) => {
      if (r.status !== 0) return `expected exit 0, got ${r.status}`;
      if (!r.out.includes('PASS camelRun answered both turns')) return 'final PASS line missing';
      if (!r.out.includes('[REDACTED]')) return 'redaction marker was not printed';
      if (r.out.includes(SENTINEL_KEY)) return 'sentinel API key leaked in output';
    },
  },
  {
    name: 'cleanup mode: removes all labeled leftovers across runs and leaves unrelated resources alone',
    env: { MOCK_LEFTOVERS: '1' },
    args: ['--cleanup', '--all'],
    expect: (r) => {
      if (r.status !== 0) return `expected exit 0, got ${r.status}`;
      for (const step of ['session', 'agent', 'environment']) {
        for (const suffix of ['a', 'b']) {
          const id = `${step === 'session' ? 'sesn' : step === 'environment' ? 'env' : 'agent'}_leftover_${suffix}`;
          if (!r.out.includes(`CLEANUP CALL ${step} ${id}`)) return `cleanup ${step} ${id} was not called`;
          if (!r.out.includes(`PASS cleanup verify: ${step} ${id} is gone`)) return `verify ${step} ${id} did not pass`;
        }
      }
      if (!r.out.includes('PASS cleanup sweep: 6 leftover resource(s)')) return 'final sweep PASS line missing';
      if (r.out.includes('unrelated')) return 'unrelated resource was touched';
    },
  },
  {
    name: 'cleanup mode with --run-id: removes only that run\'s leftovers',
    env: { MOCK_LEFTOVERS: '1' },
    args: ['--cleanup', '--run-id', 'run_old_a'],
    expect: (r) => {
      if (r.status !== 0) return `expected exit 0, got ${r.status}`;
      if (!r.out.includes('PASS cleanup sweep: 3 leftover resource(s)')) return 'expected exactly 3 resources removed';
      for (const step of ['session', 'agent', 'environment']) {
        if (!r.out.includes(`CLEANUP CALL ${step}`)) return `cleanup ${step} was not called`;
      }
      if (!r.out.includes('sesn_leftover_a')) return 'run_old_a leftovers were not found';
      if (r.out.includes('leftover_b')) return 'run_old_b leftovers should not be touched';
      if (r.out.includes('unrelated')) return 'unrelated resource should not be touched';
    },
  },
  {
    name: 'cleanup mode --dry-run: lists leftovers and changes nothing',
    env: { MOCK_LEFTOVERS: '1' },
    args: ['--cleanup', '--dry-run'],
    expect: (r) => {
      if (r.status !== 0) return `expected exit 0, got ${r.status}`;
      if (!r.out.includes('FOUND session: sesn_leftover_a (run run_old_a)')) return 'leftover was not listed';
      if (!r.out.includes('PASS cleanup dry run: found 6 leftover resource(s)')) return 'dry run PASS line missing';
      if (r.out.includes('CLEANUP CALL')) return 'dry run should not delete anything';
      if (r.out.includes('VERIFY CALL')) return 'dry run should not verify anything';
    },
  },
  {
    name: 'cleanup mode: no leftovers exits 0 with a clear message',
    env: {},
    args: ['--cleanup', '--all'],
    expect: (r) => {
      if (r.status !== 0) return `expected exit 0, got ${r.status}`;
      if (!r.out.includes('PASS cleanup sweep: no leftover camelRun test resources found.')) return 'no-leftovers message missing';
      if (r.out.includes('CLEANUP CALL')) return 'cleanup should not run when nothing is found';
    },
  },
  {
    name: 'cleanup mode: skips the paid model guard',
    env: { CAMELRUN_MODEL: 'claude-sonnet-5-5', MOCK_LEFTOVERS: '1' },
    args: ['--cleanup', '--all'],
    expect: (r) => {
      if (r.status !== 0) return `expected exit 0, got ${r.status}`;
      if (r.out.includes('WARNING: CAMELRUN_MODEL')) return 'cleanup mode should not print the paid model warning';
      if (!r.out.includes('PASS cleanup sweep: 6 leftover resource(s)')) return 'cleanup did not run';
    },
  },
  {
    name: 'cleanup mode failure: delete failure is reported and exit is non-zero',
    env: { MOCK_LEFTOVERS: '1', MOCK_FAIL_CLEANUP: 'all' },
    args: ['--cleanup', '--all'],
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      if (!r.out.includes('CLEANUP FAIL session sesn_leftover_a')) return 'cleanup failure was not reported';
      if (!r.out.includes('FAIL cleanup sweep')) return 'sweep failure line missing';
    },
  },
  {
    name: 'cleanup mode failure: verify still exists is reported and exit is non-zero',
    env: { MOCK_LEFTOVERS: '1', MOCK_STILL_EXISTS: 'all' },
    args: ['--cleanup', '--all'],
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      if (!r.out.includes('CLEANUP VERIFY FAIL session sesn_leftover_a')) return 'verify failure was not reported';
      if (!r.out.includes('FAIL cleanup sweep')) return 'sweep failure line missing';
    },
  },
  {
    name: 'cleanup mode echoed key: error echoes the key, output shows [REDACTED] and not the key',
    env: { CAMELRUN_API_KEY: SENTINEL_KEY, MOCK_LEFTOVERS: '1', MOCK_ECHO_KEY: '1', MOCK_FAIL_CLEANUP: 'all' },
    args: ['--cleanup', '--all'],
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      if (!r.out.includes('CLEANUP FAIL session sesn_leftover_a')) return 'cleanup failure output missing';
      if (!r.out.includes('[REDACTED]')) return 'redaction marker was not printed';
      if (r.out.includes(SENTINEL_KEY)) return 'sentinel API key leaked in output';
    },
  },
  {
    name: 'partial setup failure (agent create): environment is cleaned up and verified gone, exit non-zero',
    env: { MOCK_FAIL_CREATE_AGENT: '1' },
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      if (!r.out.includes('environment: env_mock')) return 'environment was not created';
      if (!r.out.includes('mock agent create fail')) return 'agent create error was not reported';
      if (!r.out.includes('CLEANUP CALL environment env_mock')) return 'created environment was not cleaned up';
      if (!r.out.includes('PASS cleanup verify: environment env_mock is gone')) return 'environment verify did not pass';
      if (r.out.includes('CLEANUP CALL agent') || r.out.includes('CLEANUP CALL session')) {
        return 'resources that were never created should not be cleaned up';
      }
      if (r.out.includes('VERIFY CALL agent') || r.out.includes('VERIFY CALL session')) {
        return 'resources that were never created should not be verified';
      }
      if (r.out.includes('PASS turn 1')) return 'turn 1 should not pass';
    },
  },
  {
    name: 'partial setup failure (session create): environment and agent are cleaned up and verified gone, exit non-zero',
    env: { MOCK_FAIL_CREATE_SESSION: '1' },
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      if (!r.out.includes('environment: env_mock')) return 'environment was not created';
      if (!r.out.includes('agent: agent_mock')) return 'agent was not created';
      if (!r.out.includes('mock session create fail')) return 'session create error was not reported';
      for (const step of ['environment', 'agent']) {
        const id = step === 'environment' ? 'env_mock' : 'agent_mock';
        if (!r.out.includes(`CLEANUP CALL ${step} ${id}`)) return `created ${step} was not cleaned up`;
        if (!r.out.includes(`PASS cleanup verify: ${step} ${id} is gone`)) return `${step} verify did not pass`;
      }
      if (r.out.includes('CLEANUP CALL session') || r.out.includes('VERIFY CALL session')) {
        return 'session that was never created should not be cleaned up or verified';
      }
      if (r.out.includes('PASS turn 1')) return 'turn 1 should not pass';
    },
  },
  {
    name: 'argument error echoing the key: unknown argument is redacted and the key is not printed',
    env: { CAMELRUN_API_KEY: SENTINEL_KEY },
    args: [`--key=${SENTINEL_KEY}`],
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      if (!r.out.includes('Unknown argument:')) return 'argument error was not reported';
      if (!r.out.includes('[REDACTED]')) return 'redaction marker was not printed';
      if (r.out.includes(SENTINEL_KEY)) return 'sentinel API key leaked in output';
    },
  },
  {
    name: 'paid model warning echoing the key: model value is redacted and the key is not printed',
    env: { CAMELRUN_API_KEY: SENTINEL_KEY, CAMELRUN_MODEL: SENTINEL_KEY },
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      if (!r.out.includes('WARNING: CAMELRUN_MODEL')) return 'paid model warning was not printed';
      if (!r.out.includes('[REDACTED]')) return 'redaction marker was not printed';
      if (r.out.includes(SENTINEL_KEY)) return 'sentinel API key leaked in output';
    },
  },
  {
    name: 'missing CAMELRUN_API_KEY: exit non-zero, message printed, no network touched',
    env: { CAMELRUN_API_KEY: '' },
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      if (!r.out.includes('CAMELRUN_API_KEY is not set')) return 'missing-key message was not printed';
      if (r.out.includes('environment:')) return 'script should not create an environment';
      if (r.out.includes('CLEANUP CALL')) return 'cleanup should not run';
      if (r.out.includes('[mock]')) return 'mock network path should not be touched';
      if (r.out.includes('PASS turn 1')) return 'turn 1 should not pass';
    },
  },
  {
    name: 'paid model without opt-in: exit non-zero, warning printed, no network touched',
    env: { CAMELRUN_MODEL: 'claude-sonnet-5-5' },
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      if (!r.out.includes('WARNING: CAMELRUN_MODEL')) return 'paid model warning was not printed';
      if (!r.out.includes('CAMELRUN_ALLOW_PAID_MODEL=1')) return 'opt-in instruction was not printed';
      if (r.out.includes('environment:')) return 'script should not create an environment';
      if (r.out.includes('CLEANUP CALL')) return 'cleanup should not run';
      if (r.out.includes('[mock]')) return 'mock network path should not be touched';
    },
  },
  {
    name: 'paid model with opt-in: exit 0, both turns pass',
    env: { CAMELRUN_MODEL: 'claude-sonnet-5-5', CAMELRUN_ALLOW_PAID_MODEL: '1' },
    expect: (r) => {
      if (r.status !== 0) return `expected exit 0, got ${r.status}`;
      if (!r.out.includes('WARNING: CAMELRUN_MODEL')) return 'paid model warning was not printed';
      if (!r.out.includes('PASS camelRun answered both turns')) return 'final PASS line missing';
    },
  },
  {
    name: 'send fail: exit 1, timer cleared, stream aborted, cleanup still called',
    env: { MOCK_FAIL_SEND: '1' },
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      if (!r.out.includes('TIMEOUT SET')) return 'turn timer was not set';
      if (!r.out.includes('TIMEOUT CLEARED')) return 'turn timer was not cleared';
      if (!r.out.includes('STREAM ABORTED')) return 'stream was not aborted';
      if (!r.out.includes('mock send fail')) return 'send error was not reported';
      for (const step of ['session', 'agent', 'environment']) {
        if (!r.out.includes(`CLEANUP CALL ${step}`)) return `cleanup ${step} was not called`;
      }
      if (r.out.includes('PASS turn 1')) return 'turn 1 should not pass';
    },
  },
  {
    name: 'turn timeout: exit non-zero, timer cleared, stream aborted',
    env: { MOCK_TIMEOUT: '1', CAMELRUN_TURN_TIMEOUT_MS: '50' },
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      if (!r.out.includes('TIMEOUT SET')) return 'turn timer was not set';
      if (!r.out.includes('TIMEOUT CLEARED')) return 'turn timer was not cleared';
      if (!r.out.includes('STREAM ABORTED')) return 'stream was not aborted';
      if (!r.out.includes('timed out after')) return 'timeout error was not reported';
      for (const step of ['session', 'agent', 'environment']) {
        if (!r.out.includes(`CLEANUP CALL ${step}`)) return `cleanup ${step} was not called`;
      }
      if (r.out.includes('PASS turn 1')) return 'turn 1 should not pass';
    },
  },
  {
    name: 'stream open hang: exit non-zero, stream open times out, cleanup still called',
    env: { MOCK_HANG_STREAM_OPEN: '1', CAMELRUN_TURN_TIMEOUT_MS: '50' },
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      if (!r.out.includes('STREAM OPEN HUNG')) return 'stream open should hang in mock';
      if (!r.out.includes('stream open timed out')) return 'stream open timeout was not reported';
      if (!r.out.includes('STREAM ABORTED')) return 'hung stream open was not aborted';
      if (r.out.includes('PASS turn 1')) return 'turn 1 should not pass';
      for (const step of ['session', 'agent', 'environment']) {
        if (!r.out.includes(`CLEANUP CALL ${step}`)) return `cleanup ${step} was not called`;
      }
    },
  },
  ...['SIGINT', 'SIGTERM'].map((sig) => ({
    name: `signal ${sig}: exit non-zero, created resources are cleaned up`,
    env: { MOCK_SIGNAL: sig, MOCK_TIMEOUT: '1' },
    expect: (r) => {
      const expected = sig === 'SIGINT' ? 130 : 143;
      if (r.status !== expected) return `expected exit ${expected}, got ${r.status}`;
      if (!r.out.includes(`SIGNAL EMIT ${sig}`)) return `signal ${sig} was not emitted`;
      if (!r.out.includes(`Received ${sig}`)) return `signal ${sig} handler did not run`;
      for (const step of ['session', 'agent', 'environment']) {
        if (!r.out.includes(`CLEANUP CALL ${step}`)) return `cleanup ${step} was not called`;
      }
      if (r.out.includes('PASS turn 1')) return 'turn 1 should not pass';
    },
  })),
  {
    name: 'session.error: exit non-zero, turn 1 fails with session.error',
    env: { MOCK_SESSION_ERROR: '1' },
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      if (!r.out.includes('FAIL turn 1')) return 'turn 1 should fail';
      if (!r.out.includes('session.error')) return 'session.error should be reported';
      for (const step of ['session', 'agent', 'environment']) {
        if (!r.out.includes(`CLEANUP CALL ${step}`)) return `cleanup ${step} was not called`;
      }
      if (r.out.includes('PASS turn 1')) return 'turn 1 should not pass';
    },
  },
  {
    name: 'early termination: exit non-zero, turn 1 fails with session ended before idle',
    env: { MOCK_EARLY_TERMINATION: '1' },
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      if (!r.out.includes('FAIL turn 1')) return 'turn 1 should fail';
      if (!r.out.includes('session ended before the turn went idle')) return 'early termination not reported';
      for (const step of ['session', 'agent', 'environment']) {
        if (!r.out.includes(`CLEANUP CALL ${step}`)) return `cleanup ${step} was not called`;
      }
      if (r.out.includes('PASS turn 1')) return 'turn 1 should not pass';
    },
  },
  {
    name: 'no reply: exit non-zero, turn 1 fails with no agent.message text',
    env: { MOCK_NO_REPLY: '1' },
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      if (!r.out.includes('FAIL turn 1')) return 'turn 1 should fail';
      if (!r.out.includes('no agent.message text in the reply')) return 'no reply not reported';
      for (const step of ['session', 'agent', 'environment']) {
        if (!r.out.includes(`CLEANUP CALL ${step}`)) return `cleanup ${step} was not called`;
      }
      if (r.out.includes('PASS turn 1')) return 'turn 1 should not pass';
    },
  },
  {
    name: 'wrong recall: exit non-zero, turns pass but recall check fails',
    env: { MOCK_WRONG_RECALL: '1' },
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      if (!r.out.includes('PASS turn 1')) return 'turn 1 should pass';
      if (!r.out.includes('PASS turn 2')) return 'turn 2 should pass';
      if (!r.out.includes('did not recall')) return 'recall failure not reported';
      if (r.out.includes('PASS camelRun answered both turns')) return 'final pass should not appear';
    },
  },
  ...['session', 'agent', 'environment'].flatMap((step) => [
    {
      name: `cleanup fail (${step}): exit non-zero, both turns pass`,
      env: { MOCK_FAIL_CLEANUP: step },
      expect: (r) => {
        if (r.status === 0) return 'expected non-zero exit code';
        if (!r.out.includes('PASS turn 1') || !r.out.includes('PASS turn 2')) return 'turns should still pass';
        if (!r.out.includes(`CLEANUP FAIL ${step}`)) return `missing CLEANUP FAIL ${step} line`;
        for (const s of ['session', 'agent', 'environment']) {
          if (!r.out.includes(`CLEANUP CALL ${s}`)) return `cleanup ${s} was not attempted`;
        }
      },
    },
  ]),
  {
    name: 'cleanup fail (all): exit non-zero, all three cleanup steps attempted',
    env: { MOCK_FAIL_CLEANUP: 'all' },
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      for (const s of ['session', 'agent', 'environment']) {
        if (!r.out.includes(`CLEANUP FAIL ${s}`)) return `missing CLEANUP FAIL ${s} line`;
      }
    },
  },
  ...['session', 'agent', 'environment'].flatMap((step) => [
    {
      name: `cleanup hang (${step}): exit non-zero, step times out, other steps still called`,
      env: { MOCK_HANG_CLEANUP: step, CAMELRUN_CLEANUP_TIMEOUT_MS: '50' },
      expect: (r) => {
        if (r.status === 0) return 'expected non-zero exit code';
        if (!r.out.includes('PASS turn 1') || !r.out.includes('PASS turn 2')) return 'turns should still pass';
        if (!r.out.includes(`CLEANUP HUNG ${step}`)) return `cleanup ${step} did not hang in mock`;
        if (!r.out.includes(`CLEANUP FAIL ${step}`)) return `missing CLEANUP FAIL ${step} line`;
        if (!r.out.includes('timed out')) return 'cleanup timeout was not reported';
        if (!r.out.includes(`CLEANUP ABORTED ${step}`)) return `hung cleanup ${step} was not aborted`;
        for (const s of ['session', 'agent', 'environment']) {
          if (!r.out.includes(`CLEANUP CALL ${s}`)) return `cleanup ${s} was not attempted`;
        }
      },
    },
  ]),
  {
    name: 'cleanup hang (all): exit non-zero, all three steps time out',
    env: { MOCK_HANG_CLEANUP: 'all', CAMELRUN_CLEANUP_TIMEOUT_MS: '50' },
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      for (const s of ['session', 'agent', 'environment']) {
        if (!r.out.includes(`CLEANUP FAIL ${s}`)) return `missing CLEANUP FAIL ${s} line`;
      }
    },
  },
  ...['session', 'agent', 'environment'].flatMap((step) => [
    {
      name: `verify still exists (${step}): exit non-zero, follow-up reports the resource is still there`,
      env: { MOCK_STILL_EXISTS: step },
      expect: (r) => {
        if (r.status === 0) return 'expected non-zero exit code';
        if (!r.out.includes('PASS turn 1') || !r.out.includes('PASS turn 2')) return 'turns should still pass';
        if (!r.out.includes(`CLEANUP VERIFY FAIL ${step}`)) return `missing CLEANUP VERIFY FAIL ${step}`;
        if (!r.out.includes('still exists') && !r.out.includes('not archived')) return 'still-present reason missing';
        for (const s of ['session', 'agent', 'environment']) {
          if (!r.out.includes(`VERIFY CALL ${s}`)) return `verify ${s} was not called`;
        }
        for (const s of ['session', 'agent', 'environment']) {
          if (s !== step && !r.out.includes(`PASS cleanup verify: ${s}`)) return `verify ${s} should still pass`;
        }
      },
    },
  ]),
  {
    name: 'verify still exists (all): exit non-zero, all three checks fail',
    env: { MOCK_STILL_EXISTS: 'all' },
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      for (const s of ['session', 'agent', 'environment']) {
        if (!r.out.includes(`CLEANUP VERIFY FAIL ${s}`)) return `missing CLEANUP VERIFY FAIL ${s}`;
        if (r.out.includes(`PASS cleanup verify: ${s}`)) return `verify ${s} should not pass`;
      }
    },
  },
  ...['session', 'agent', 'environment'].flatMap((step) => [
    {
      name: `verify error (${step}): exit non-zero, check error reported, other checks still run`,
      env: { MOCK_FAIL_VERIFY: step },
      expect: (r) => {
        if (r.status === 0) return 'expected non-zero exit code';
        if (!r.out.includes(`CLEANUP VERIFY FAIL ${step}`)) return `missing CLEANUP VERIFY FAIL ${step}`;
        if (!r.out.includes(`mock verify fail ${step}`)) return 'verify error message missing';
        for (const s of ['session', 'agent', 'environment']) {
          if (!r.out.includes(`VERIFY CALL ${s}`)) return `verify ${s} was not called`;
        }
        for (const s of ['session', 'agent', 'environment']) {
          if (s !== step && !r.out.includes(`PASS cleanup verify: ${s}`)) return `verify ${s} should still pass`;
        }
      },
    },
  ]),
  ...['session', 'agent', 'environment'].flatMap((step) => [
    {
      name: `verify hang (${step}): exit non-zero, check times out and aborts, other checks still run`,
      env: { MOCK_HANG_VERIFY: step, CAMELRUN_CLEANUP_TIMEOUT_MS: '50' },
      expect: (r) => {
        if (r.status === 0) return 'expected non-zero exit code';
        if (!r.out.includes(`VERIFY HUNG ${step}`)) return `verify ${step} did not hang in mock`;
        if (!r.out.includes(`CLEANUP VERIFY FAIL ${step}`)) return `missing CLEANUP VERIFY FAIL ${step}`;
        if (!r.out.includes('timed out')) return 'verify timeout was not reported';
        if (!r.out.includes(`VERIFY ABORTED ${step}`)) return `hung verify ${step} was not aborted`;
        for (const s of ['session', 'agent', 'environment']) {
          if (!r.out.includes(`VERIFY CALL ${s}`)) return `verify ${s} was not called`;
        }
        for (const s of ['session', 'agent', 'environment']) {
          if (s !== step && !r.out.includes(`PASS cleanup verify: ${s}`)) return `verify ${s} should still pass`;
        }
      },
    },
  ]),
  {
    name: 'verify hang (all): exit non-zero, all three checks time out',
    env: { MOCK_HANG_VERIFY: 'all', CAMELRUN_CLEANUP_TIMEOUT_MS: '50' },
    expect: (r) => {
      if (r.status === 0) return 'expected non-zero exit code';
      for (const s of ['session', 'agent', 'environment']) {
        if (!r.out.includes(`CLEANUP VERIFY FAIL ${s}`)) return `missing CLEANUP VERIFY FAIL ${s}`;
      }
    },
  },
];

let failed = 0;
for (const s of scenarios) {
  const r = runMock(s.env, s.args);
  const problem = s.expect(r);
  if (problem) {
    failed += 1;
    console.error(`FAIL mock test: ${s.name}\n  reason: ${problem}\n  exit: ${r.status}\n------ output ------\n${r.out}\n-------------------`);
  } else {
    console.log(`PASS mock test: ${s.name}`);
  }
}

if (failed) {
  console.error(`\n${failed} of ${scenarios.length} mock scenarios failed.`);
  process.exit(1);
}
console.log(`\nAll ${scenarios.length} mock scenarios passed. No API key or network used.`);
