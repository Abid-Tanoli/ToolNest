// camelRun check for durable agents through the Claude Managed Agents-compatible API.
// Server-side only: reads CAMELRUN_API_KEY from the environment and never prints it.
// Error messages are scrubbed before printing so the key cannot leak through API error text.
// Usage: node scripts/camelrun-agent.mjs (or: node --env-file=.env scripts/camelrun-agent.mjs)
import Anthropic from '@anthropic-ai/sdk';
import { redactSecret } from './redact-secret.mjs';

const BASE_URL = 'https://run.camelai.com/anthropic';
// camelRun passes through any model id with a provider prefix. The free starter credit covers azure/gpt-6-luna;
// set CAMELRUN_MODEL (for example claude-sonnet-5-5 with account credits) to use another model.
const FREE_MODEL = 'azure/gpt-6-luna';
const MODEL = process.env.CAMELRUN_MODEL || FREE_MODEL;
const parsedTurnTimeout = Number(process.env.CAMELRUN_TURN_TIMEOUT_MS);
const TURN_TIMEOUT_MS =
  Number.isFinite(parsedTurnTimeout) && parsedTurnTimeout > 0 ? parsedTurnTimeout : 180_000;
const parsedCleanupTimeout = Number(process.env.CAMELRUN_CLEANUP_TIMEOUT_MS);
const CLEANUP_TIMEOUT_MS =
  Number.isFinite(parsedCleanupTimeout) && parsedCleanupTimeout > 0 ? parsedCleanupTimeout : 30_000;
const REMEMBER_WORD = 'toolnest-alpha';
const TEST_LABEL_KEY = 'toolnest_test';
const TEST_LABEL_VALUE = 'camelrun-agent';
const RUN_ID_KEY = 'toolnest_run_id';

const apiKey = process.env.CAMELRUN_API_KEY;

// Replace any copy of the API key in text with a marker, before that text is printed.
function redact(text) {
  return redactSecret(text, apiKey);
}

// --cleanup: find and remove leftover test resources. --run-id <id>: only that run. --dry-run: list only.
// --all: confirm a full sweep that removes every labeled leftover.
const rawArgs = process.argv.slice(2);
let cleanupMode = false;
let dryRun = false;
let allowAll = false;
let cleanupRunId = '';
for (let i = 0; i < rawArgs.length; i += 1) {
  const arg = rawArgs[i];
  if (arg === '--cleanup') {
    cleanupMode = true;
  } else if (arg === '--dry-run') {
    dryRun = true;
  } else if (arg === '--all') {
    allowAll = true;
  } else if (arg === '--run-id') {
    const value = rawArgs[i + 1];
    if (!value || value.startsWith('--')) {
      console.error('--run-id needs a value.');
      process.exit(1);
    }
    cleanupRunId = value;
    i += 1;
  } else if (arg.startsWith('--run-id=')) {
    cleanupRunId = arg.slice('--run-id='.length);
    if (!cleanupRunId) {
      console.error('--run-id needs a value.');
      process.exit(1);
    }
  } else {
    console.error(`Unknown argument: ${redact(arg)}`);
    console.error('Usage: node scripts/camelrun-agent.mjs [--cleanup [--run-id <id>] [--dry-run] [--all]]');
    process.exit(1);
  }
}
if (!cleanupMode && (dryRun || cleanupRunId || allowAll)) {
  console.error('--dry-run, --run-id and --all only work with --cleanup.');
  process.exit(1);
}
if (cleanupMode && !cleanupRunId && !dryRun && !allowAll) {
  console.error('Full cleanup sweep removes all labeled leftovers. Add --all to confirm, or use --run-id <id>.');
  process.exit(1);
}

// Each normal run gets a unique id, stored in resource metadata so cleanup mode can find it later.
const RUN_ID = process.env.CAMELRUN_RUN_ID?.trim() || `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const runMetadata = { [TEST_LABEL_KEY]: TEST_LABEL_VALUE, [RUN_ID_KEY]: RUN_ID };

if (!apiKey) {
  console.error('CAMELRUN_API_KEY is not set. Set your camelRun tenant key (cr_live_...) in the environment.');
  process.exit(1);
}

// Only the default model is covered by the free starter credit. Require an explicit opt-in for any other model.
if (!cleanupMode && MODEL !== FREE_MODEL) {
  console.error(
    `WARNING: CAMELRUN_MODEL="${redact(MODEL)}" is not the free default "${FREE_MODEL}" and may use paid credits.`,
  );
  const allowPaid = ['1', 'true', 'yes'].includes(
    String(process.env.CAMELRUN_ALLOW_PAID_MODEL ?? '').trim().toLowerCase(),
  );
  if (!allowPaid) {
    console.error('Set CAMELRUN_ALLOW_PAID_MODEL=1 to allow this model.');
    process.exit(1);
  }
}

const client = new Anthropic({ baseURL: BASE_URL, apiKey });

const abortController = new AbortController();
const created = { sessionId: null, agentId: null, environmentId: null };
let interruptedBy = null;
let cleanupPromise = null;

function ensureCleanup() {
  if (!cleanupPromise) cleanupPromise = cleanup(created);
  return cleanupPromise;
}

function signalExitCode(signal) {
  return signal === 'SIGINT' ? 130 : 143;
}

function handleSignal(signal) {
  if (interruptedBy) return;
  interruptedBy = signal;
  console.error(`Received ${signal}, cleaning up...`);
  abortController.abort();
  setImmediate(() => {
    ensureCleanup().then((ok) => process.exit(ok ? signalExitCode(signal) : 1));
  });
}

if (!cleanupMode) {
  process.on('SIGINT', () => handleSignal('SIGINT'));
  process.on('SIGTERM', () => handleSignal('SIGTERM'));
}

function textOf(content) {
  return (content ?? [])
    .filter((block) => block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text)
    .join('')
    .trim();
}

// Reject if a promise does not settle within ms. Optionally run onTimeout to abort the request.
function runWithTimeout(promise, ms, label, onTimeout) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      if (onTimeout) onTimeout();
      reject(new Error(`${label} timed out after ${ms / 1000}s`));
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Open the session stream, send one user.message, and read events until the turn goes idle.
async function runTurn(sessionId, prompt) {
  const openController = new AbortController();
  const abortOpen = () => openController.abort();
  abortController.signal.addEventListener('abort', abortOpen, { once: true });
  let stream;
  try {
    stream = await runWithTimeout(
      client.beta.sessions.events.stream(
        sessionId,
        { event_deltas: ['agent.message'] },
        { signal: openController.signal },
      ),
      TURN_TIMEOUT_MS,
      'stream open',
      () => openController.abort(),
    );
  } finally {
    abortController.signal.removeEventListener('abort', abortOpen);
  }

  const abortStream = () => stream.controller.abort();
  if (abortController.signal.aborted) abortStream();
  else abortController.signal.addEventListener('abort', abortStream, { once: true });

  const replies = [];
  const errors = [];
  let stopReason = null;
  let endedEarly = false;
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    stream.controller.abort();
  }, TURN_TIMEOUT_MS);

  try {
    await client.beta.sessions.events.send(
      sessionId,
      {
        events: [{ type: 'user.message', content: [{ type: 'text', text: prompt }] }],
      },
      { signal: abortController.signal },
    );
    for await (const ev of stream) {
      if (ev.type === 'agent.message') {
        replies.push(textOf(ev.content));
      } else if (ev.type === 'session.error') {
        errors.push(`${ev.error?.type ?? 'unknown_error'}: ${ev.error?.message ?? 'no message'}`);
      } else if (ev.type === 'session.status_idle') {
        stopReason = ev.stop_reason?.type ?? null;
        break;
      } else if (ev.type === 'session.status_terminated' || ev.type === 'session.deleted') {
        endedEarly = true;
        break;
      }
    }
    if (abortController.signal.aborted) throw new Error('run interrupted');
  } catch (err) {
    if (!timedOut) throw err;
  } finally {
    clearTimeout(timer);
    abortController.signal.removeEventListener('abort', abortStream);
    stream.controller.abort();
  }
  if (timedOut) errors.push(`timed out after ${TURN_TIMEOUT_MS / 1000}s`);

  return { replies: replies.filter(Boolean), errors, stopReason, endedEarly };
}

// A turn must deliver agent.message text and end idle with stop_reason end_turn, without errors.
function checkTurn(label, result) {
  const problems = [];
  if (result.endedEarly) problems.push('session ended before the turn went idle');
  if (result.errors.length) problems.push(`session.error: ${result.errors.join('; ')}`);
  if (result.stopReason !== 'end_turn') {
    problems.push(`terminal idle stop_reason was ${result.stopReason ?? 'missing'}, expected end_turn`);
  }
  if (!result.replies.length) problems.push('no agent.message text in the reply');
  if (problems.length) {
    console.error(`FAIL ${label}: ${redact(problems.join(' | '))}`);
    return null;
  }
  const reply = result.replies.join('\n');
  console.log(`PASS ${label}: stop_reason=${redact(result.stopReason)}`);
  console.log(`  reply: ${redact(reply)}`);
  return reply;
}

const cleanupOps = {
  session: (id, signal) => client.beta.sessions.delete(id, {}, { signal }),
  agent: (id, signal) => client.beta.agents.archive(id, {}, { signal }),
  environment: (id, signal) => client.beta.environments.delete(id, {}, { signal }),
};

const verifyChecks = {
  session: async (id, signal) => {
    await client.beta.sessions.retrieve(id, {}, { signal });
    return 'session still exists';
  },
  agent: async (id, signal) => {
    const agent = await client.beta.agents.retrieve(id, {}, { signal });
    return agent.archived_at ? null : 'agent is not archived';
  },
  environment: async (id, signal) => {
    await client.beta.environments.retrieve(id, {}, { signal });
    return 'environment still exists';
  },
};

// Check that one resource is really gone. Deleted sessions and environments must return HTTP 404 on
// retrieve, and the archived agent must report archived_at. Returns false if the check fails.
async function verifyOne(label, id) {
  const controller = new AbortController();
  try {
    const problem = await runWithTimeout(
      verifyChecks[label](id, controller.signal),
      CLEANUP_TIMEOUT_MS,
      `${label} verify`,
      () => controller.abort(),
    );
    if (problem) {
      console.error(`CLEANUP VERIFY FAIL ${label} ${redact(id)}: ${problem}`);
      return false;
    }
    console.log(`PASS cleanup verify: ${label} ${redact(id)} is gone`);
    return true;
  } catch (err) {
    if (err?.status === 404) {
      console.log(`PASS cleanup verify: ${label} ${redact(id)} is gone (HTTP 404)`);
      return true;
    }
    console.error(`CLEANUP VERIFY FAIL ${label} ${redact(id)}: ${redact(err?.message ?? String(err))}`);
    return false;
  }
}

// After cleanup, check that each resource is really gone. Returns false if any check fails.
async function verifyGone({ sessionId, agentId, environmentId }) {
  const checks = [
    ['session', sessionId],
    ['agent', agentId],
    ['environment', environmentId],
  ];
  let ok = true;
  for (const [label, id] of checks) {
    if (!id) continue;
    if (!(await verifyOne(label, id))) ok = false;
  }
  return ok;
}

// Delete the session, agent and environment created by this run. Each step runs even if an earlier step fails.
// After the delete steps, verify that each resource is really gone. Returns false if any delete or check failed.
async function cleanup({ sessionId, agentId, environmentId }) {
  const steps = [
    ['session', sessionId],
    ['agent', agentId],
    ['environment', environmentId],
  ];
  let ok = true;
  for (const [label, id] of steps) {
    if (!id) continue;
    const controller = new AbortController();
    try {
      await runWithTimeout(
        cleanupOps[label](id, controller.signal),
        CLEANUP_TIMEOUT_MS,
        `${label} cleanup`,
        () => controller.abort(),
      );
    } catch (err) {
      ok = false;
      console.error(`CLEANUP FAIL ${label} ${redact(id)}: ${redact(err?.message ?? String(err))}`);
    }
  }
  const gone = await verifyGone({ sessionId, agentId, environmentId });
  return ok && gone;
}

// List resources that carry the test label. An optional run id narrows the list to one run.
// The SDK list iterator follows next_page until all pages are read, so more than 100 items are still found.
async function listTestResources(kind, runId) {
  const controller = new AbortController();
  const listParams = { include_archived: true, limit: 100 };
  const options = { signal: controller.signal };
  const lister =
    kind === 'session'
      ? () => client.beta.sessions.list(listParams, options)
      : kind === 'agent'
        ? () => client.beta.agents.list(listParams, options)
        : () => client.beta.environments.list(listParams, options);
  const items = [];
  await runWithTimeout(
    (async () => {
      for await (const item of lister()) items.push(item);
    })(),
    CLEANUP_TIMEOUT_MS,
    `${kind} list`,
    () => controller.abort(),
  );
  return items.filter(
    (item) =>
      item?.metadata?.[TEST_LABEL_KEY] === TEST_LABEL_VALUE &&
      (!runId || item.metadata?.[RUN_ID_KEY] === runId),
  );
}

// Cleanup mode: find leftover test resources by metadata, then delete or archive them and verify they are gone.
async function cleanupLeftovers() {
  const scope = cleanupRunId ? `run id ${redact(cleanupRunId)}` : 'all run ids';
  console.log(`cleanup mode: ${scope}${dryRun ? ' (dry run)' : ''}`);
  let ok = true;
  const found = { session: [], agent: [], environment: [] };
  for (const kind of ['session', 'agent', 'environment']) {
    try {
      found[kind] = await listTestResources(kind, cleanupRunId);
    } catch (err) {
      ok = false;
      console.error(`LIST FAIL ${kind}: ${redact(err?.message ?? String(err))}`);
    }
  }
  const total = found.session.length + found.agent.length + found.environment.length;
  for (const kind of ['session', 'agent', 'environment']) {
    for (const item of found[kind]) {
      console.log(`FOUND ${kind}: ${redact(item.id)} (run ${redact(item.metadata?.[RUN_ID_KEY] ?? 'unknown')})`);
    }
  }
  if (total === 0) {
    if (ok) console.log('PASS cleanup sweep: no leftover camelRun test resources found.');
    else console.error('FAIL cleanup sweep: list step failed.');
    return ok ? 0 : 1;
  }
  if (dryRun) {
    console.log(`PASS cleanup dry run: found ${total} leftover resource(s); nothing was changed.`);
    return ok ? 0 : 1;
  }
  for (const kind of ['session', 'agent', 'environment']) {
    for (const item of found[kind]) {
      if (kind === 'agent' && item.archived_at) {
        console.log(`SKIP archive agent ${redact(item.id)}: already archived`);
        continue;
      }
      const controller = new AbortController();
      try {
        await runWithTimeout(
          cleanupOps[kind](item.id, controller.signal),
          CLEANUP_TIMEOUT_MS,
          `${kind} cleanup`,
          () => controller.abort(),
        );
        console.log(`CLEANUP OK ${kind} ${redact(item.id)}`);
      } catch (err) {
        if (err?.status === 404) {
          console.log(`CLEANUP OK ${kind} ${redact(item.id)}: already gone (HTTP 404)`);
        } else {
          ok = false;
          console.error(`CLEANUP FAIL ${kind} ${redact(item.id)}: ${redact(err?.message ?? String(err))}`);
        }
      }
    }
    for (const item of found[kind]) {
      if (!(await verifyOne(kind, item.id))) ok = false;
    }
  }
  if (ok) {
    console.log(`PASS cleanup sweep: ${total} leftover resource(s) removed and verified gone.`);
    return 0;
  }
  console.error('FAIL cleanup sweep: some cleanup or verify steps failed.');
  return 1;
}

async function runChecks() {
  console.log(`run id: ${redact(RUN_ID)}`);
  const env = await client.beta.environments.create(
    {
      name: `toolnest-camelrun-test-${RUN_ID}`,
      config: { type: 'cloud' },
      metadata: runMetadata,
    },
    { signal: abortController.signal },
  );
  created.environmentId = env.id;
  console.log('environment:', redact(env.id));
  if (interruptedBy) return 1;

  const agent = await client.beta.agents.create(
    {
      name: `ToolNest Helper ${RUN_ID}`,
      model: MODEL,
      tools: [{ type: 'agent_toolset_20260401' }],
      metadata: runMetadata,
    },
    { signal: abortController.signal },
  );
  created.agentId = agent.id;
  console.log('agent:', redact(agent.id));
  if (interruptedBy) return 1;

  const session = await client.beta.sessions.create(
    { agent: agent.id, environment_id: env.id, title: `ToolNest check ${RUN_ID}`, metadata: runMetadata },
    { signal: abortController.signal },
  );
  created.sessionId = session.id;
  console.log('session:', redact(session.id), '| camelRun agent:', redact(session.camelrun_agent_key ?? '(not reported)'));
  if (interruptedBy) return 1;

  const first = checkTurn(
    'turn 1',
    await runTurn(
      session.id,
      `Say hello to ToolNest visitors in one short sentence, and remember the word "${REMEMBER_WORD}" for my next message.`,
    ),
  );
  if (first === null) return 1;

  const followUp = checkTurn(
    'turn 2 (follow-up in same session)',
    await runTurn(session.id, 'What word did I ask you to remember? Reply with only that word.'),
  );
  if (followUp === null) return 1;

  if (!followUp.toLowerCase().includes(REMEMBER_WORD)) {
    console.error(`FAIL turn 2: the follow-up reply did not recall "${REMEMBER_WORD}" from the first turn in the same session.`);
    return 1;
  }

  console.log('PASS camelRun answered both turns in one session.');
  return 0;
}

async function main() {
  if (cleanupMode) return cleanupLeftovers();
  let code;
  let cleanupOk = true;
  try {
    code = await runChecks();
  } catch (err) {
    if (!interruptedBy) throw err;
    code = 1;
  } finally {
    cleanupOk = await ensureCleanup();
  }
  if (!cleanupOk) return 1;
  if (interruptedBy) return signalExitCode(interruptedBy);
  return code;
}

try {
  const code = await main();
  process.exit(code);
} catch (err) {
  const status = err?.status ? ` (HTTP ${err.status})` : '';
  const requestId = err?.requestID ? ` request_id=${err.requestID}` : '';
  console.error(redact(`FAIL: ${err?.name ?? 'Error'}${status}: ${err?.message ?? String(err)}${requestId}`));
  process.exit(1);
}
