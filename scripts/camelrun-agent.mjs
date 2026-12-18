// camelRun check for durable agents through the Claude Managed Agents-compatible API.
// Server-side only: reads CAMELRUN_API_KEY from the environment and never prints it.
// Error messages are scrubbed before printing so the key cannot leak through API error text.
// Usage: node scripts/camelrun-agent.mjs (or: node --env-file=.env scripts/camelrun-agent.mjs)
import Anthropic from '@anthropic-ai/sdk';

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

const apiKey = process.env.CAMELRUN_API_KEY;
if (!apiKey) {
  console.error('CAMELRUN_API_KEY is not set. Set your camelRun tenant key (cr_live_...) in the environment.');
  process.exit(1);
}

// Only the default model is covered by the free starter credit. Require an explicit opt-in for any other model.
if (MODEL !== FREE_MODEL) {
  console.error(
    `WARNING: CAMELRUN_MODEL="${MODEL}" is not the free default "${FREE_MODEL}" and may use paid credits.`,
  );
  const allowPaid = ['1', 'true', 'yes'].includes(
    String(process.env.CAMELRUN_ALLOW_PAID_MODEL ?? '').trim().toLowerCase(),
  );
  if (!allowPaid) {
    console.error('Set CAMELRUN_ALLOW_PAID_MODEL=1 to allow this model.');
    process.exit(1);
  }
}

// Replace any copy of the API key in text with a marker, before that text is printed.
function redact(text) {
  return String(text).split(apiKey).join('[REDACTED]');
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

process.on('SIGINT', () => handleSignal('SIGINT'));
process.on('SIGTERM', () => handleSignal('SIGTERM'));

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
  console.log(`PASS ${label}: stop_reason=${result.stopReason}`);
  console.log(`  reply: ${reply}`);
  return reply;
}

// After cleanup, check that each resource is really gone. Deleted sessions and environments must return
// HTTP 404 on retrieve, and the archived agent must report archived_at. Returns false if any check fails.
async function verifyGone({ sessionId, agentId, environmentId }) {
  const checks = [
    [
      'session',
      sessionId,
      async (signal) => {
        await client.beta.sessions.retrieve(sessionId, {}, { signal });
        return 'session still exists';
      },
    ],
    [
      'agent',
      agentId,
      async (signal) => {
        const agent = await client.beta.agents.retrieve(agentId, {}, { signal });
        return agent.archived_at ? null : 'agent is not archived';
      },
    ],
    [
      'environment',
      environmentId,
      async (signal) => {
        await client.beta.environments.retrieve(environmentId, {}, { signal });
        return 'environment still exists';
      },
    ],
  ];
  let ok = true;
  for (const [label, id, check] of checks) {
    if (!id) continue;
    const controller = new AbortController();
    try {
      const problem = await runWithTimeout(
        check(controller.signal),
        CLEANUP_TIMEOUT_MS,
        `${label} verify`,
        () => controller.abort(),
      );
      if (problem) {
        ok = false;
        console.error(`CLEANUP VERIFY FAIL ${label} ${id}: ${problem}`);
      } else {
        console.log(`PASS cleanup verify: ${label} ${id} is gone`);
      }
    } catch (err) {
      if (err?.status === 404) {
        console.log(`PASS cleanup verify: ${label} ${id} is gone (HTTP 404)`);
      } else {
        ok = false;
        console.error(`CLEANUP VERIFY FAIL ${label} ${id}: ${redact(err?.message ?? String(err))}`);
      }
    }
  }
  return ok;
}

// Delete the session, agent and environment created by this run. Each step runs even if an earlier step fails.
// After the delete steps, verify that each resource is really gone. Returns false if any delete or check failed.
async function cleanup({ sessionId, agentId, environmentId }) {
  const steps = [
    ['session', sessionId, (signal) => client.beta.sessions.delete(sessionId, {}, { signal })],
    ['agent', agentId, (signal) => client.beta.agents.archive(agentId, {}, { signal })],
    ['environment', environmentId, (signal) => client.beta.environments.delete(environmentId, {}, { signal })],
  ];
  let ok = true;
  for (const [label, id, run] of steps) {
    if (!id) continue;
    const controller = new AbortController();
    try {
      await runWithTimeout(
        run(controller.signal),
        CLEANUP_TIMEOUT_MS,
        `${label} cleanup`,
        () => controller.abort(),
      );
    } catch (err) {
      ok = false;
      console.error(`CLEANUP FAIL ${label} ${id}: ${redact(err?.message ?? String(err))}`);
    }
  }
  const gone = await verifyGone({ sessionId, agentId, environmentId });
  return ok && gone;
}

async function runChecks() {
  const env = await client.beta.environments.create(
    {
      name: 'toolnest-camelrun-test',
      config: { type: 'cloud' },
    },
    { signal: abortController.signal },
  );
  created.environmentId = env.id;
  console.log('environment:', env.id);
  if (interruptedBy) return 1;

  const agent = await client.beta.agents.create(
    {
      name: 'ToolNest Helper',
      model: MODEL,
      tools: [{ type: 'agent_toolset_20260401' }],
    },
    { signal: abortController.signal },
  );
  created.agentId = agent.id;
  console.log('agent:', agent.id);
  if (interruptedBy) return 1;

  const session = await client.beta.sessions.create(
    { agent: agent.id, environment_id: env.id },
    { signal: abortController.signal },
  );
  created.sessionId = session.id;
  console.log('session:', session.id, '| camelRun agent:', session.camelrun_agent_key ?? '(not reported)');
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
