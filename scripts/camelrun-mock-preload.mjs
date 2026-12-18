// Local mock for scripts/camelrun-agent.mjs. No network calls, no real API key.
// Load it with: node --import ./scripts/camelrun-mock-preload.mjs scripts/camelrun-agent.mjs
// Env switches:
//   MOCK_FAIL_SEND=1                       -> events.send() fails with HTTP 400
//   MOCK_FAIL_CLEANUP=session,agent,environment (or "all") -> that cleanup step fails with HTTP 400
//   MOCK_SESSION_ERROR=1                   -> push a session.error event (turn fails checkTurn)
//   MOCK_EARLY_TERMINATION=1              -> push session.status_terminated instead of idle
//   MOCK_NO_REPLY=1                       -> push no agent.message text
//   MOCK_WRONG_RECALL=1                   -> turn 2 reply does not contain the remembered word
//   MOCK_HANG_STREAM_OPEN=1               -> events.stream() never resolves until aborted
//   MOCK_HANG_CLEANUP=session,agent,environment (or "all") -> that cleanup call hangs until aborted
//   MOCK_STILL_EXISTS=session,agent,environment (or "all") -> cleanup reports success but the resource is still there
//   MOCK_FAIL_VERIFY=session,agent,environment (or "all") -> the follow-up retrieve fails with HTTP 500
//   MOCK_HANG_VERIFY=session,agent,environment (or "all") -> the follow-up retrieve hangs until aborted
//   MOCK_SIGNAL=SIGINT|SIGTERM               -> emit that signal once after events.send()
//   MOCK_ECHO_KEY=1                         -> echo the request API key in error messages

const parsedTurnTimeout = Number(process.env.CAMELRUN_TURN_TIMEOUT_MS);
const TURN_TIMEOUT_MS =
  Number.isFinite(parsedTurnTimeout) && parsedTurnTimeout > 0 ? parsedTurnTimeout : 180_000;

const FAIL_SEND = ['1', 'true', 'yes'].includes(String(process.env.MOCK_FAIL_SEND ?? '').toLowerCase());
const TIMEOUT_MODE = ['1', 'true', 'yes'].includes(String(process.env.MOCK_TIMEOUT ?? '').toLowerCase());
const SESSION_ERROR = ['1', 'true', 'yes'].includes(String(process.env.MOCK_SESSION_ERROR ?? '').toLowerCase());
const EARLY_TERMINATION = ['1', 'true', 'yes'].includes(String(process.env.MOCK_EARLY_TERMINATION ?? '').toLowerCase());
const NO_REPLY = ['1', 'true', 'yes'].includes(String(process.env.MOCK_NO_REPLY ?? '').toLowerCase());
const WRONG_RECALL = ['1', 'true', 'yes'].includes(String(process.env.MOCK_WRONG_RECALL ?? '').toLowerCase());
const FAIL_CLEANUP = new Set(
  String(process.env.MOCK_FAIL_CLEANUP ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),
);
if (FAIL_CLEANUP.has('all')) {
  for (const step of ['session', 'agent', 'environment']) FAIL_CLEANUP.add(step);
}
const HANG_STREAM_OPEN = ['1', 'true', 'yes'].includes(String(process.env.MOCK_HANG_STREAM_OPEN ?? '').toLowerCase());
const HANG_CLEANUP = new Set(
  String(process.env.MOCK_HANG_CLEANUP ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),
);
if (HANG_CLEANUP.has('all')) {
  for (const step of ['session', 'agent', 'environment']) HANG_CLEANUP.add(step);
}
function parseStepSet(raw) {
  const set = new Set(
    String(raw ?? '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
  if (set.has('all')) {
    for (const step of ['session', 'agent', 'environment']) set.add(step);
  }
  return set;
}
const STILL_EXISTS = parseStepSet(process.env.MOCK_STILL_EXISTS);
const FAIL_VERIFY = parseStepSet(process.env.MOCK_FAIL_VERIFY);
const HANG_VERIFY = parseStepSet(process.env.MOCK_HANG_VERIFY);
const ECHO_KEY = ['1', 'true', 'yes'].includes(String(process.env.MOCK_ECHO_KEY ?? '').toLowerCase());
const deleted = new Set();
const archived = new Set();

const log = (msg) => console.log(`[mock] ${msg}`);

// --- Observe timer clear and stream abort ---
const realSetTimeout = globalThis.setTimeout;
const realClearTimeout = globalThis.clearTimeout;
const turnTimers = new Set();

globalThis.setTimeout = (fn, ms, ...args) => {
  const id = realSetTimeout(fn, ms, ...args);
  if (ms === TURN_TIMEOUT_MS) {
    turnTimers.add(id);
    log(`TIMEOUT SET ms=${ms}`);
  }
  return id;
};
globalThis.clearTimeout = (id) => {
  if (turnTimers.delete(id)) log('TIMEOUT CLEARED');
  return realClearTimeout(id);
};

// --- Fake camelRun API ---
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });
let requestKey = '';
const withEchoedKey = (message) => (ECHO_KEY && requestKey ? `${message} (key=${requestKey})` : message);
const errorJson = (message) =>
  json({ type: 'error', error: { type: 'invalid_request_error', message: withEchoedKey(message) } }, 400);
const notFoundJson = (message) =>
  json({ type: 'error', error: { type: 'not_found_error', message: withEchoedKey(message) } }, 404);
const serverErrorJson = (message) =>
  json({ type: 'error', error: { type: 'api_error', message: withEchoedKey(message) } }, 500);

const encoder = new TextEncoder();
const sse = (type, data) => encoder.encode(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);

const MOCK_SIGNAL = String(process.env.MOCK_SIGNAL ?? '').trim().toUpperCase();
let turnCount = 0;
let signalSent = false;
let openStream = null; // { controller }

function hangCleanup(step, init) {
  log(`CLEANUP HUNG ${step}`);
  return new Promise((_, reject) => {
    init.signal?.addEventListener('abort', () => {
      log(`CLEANUP ABORTED ${step}`);
      const err = new Error('The operation was aborted.');
      err.name = 'AbortError';
      reject(err);
    });
  });
}

function hangVerify(step, init) {
  log(`VERIFY HUNG ${step}`);
  return new Promise((_, reject) => {
    init.signal?.addEventListener('abort', () => {
      log(`VERIFY ABORTED ${step}`);
      const err = new Error('The operation was aborted.');
      err.name = 'AbortError';
      reject(err);
    });
  });
}

function pushTurnEvents(turn) {
  if (!openStream) return;
  if (NO_REPLY) {
    openStream.controller.enqueue(
      sse('session.status_idle', { type: 'session.status_idle', stop_reason: { type: 'end_turn' } }),
    );
    return;
  }
  const text =
    turn === 1
      ? 'Hello from mock. I will remember toolnest-alpha.'
      : WRONG_RECALL
        ? 'something-else'
        : 'toolnest-alpha';
  openStream.controller.enqueue(sse('agent.message', { type: 'agent.message', content: [{ type: 'text', text }] }));
  if (SESSION_ERROR) {
    openStream.controller.enqueue(
      sse('session.error', {
        type: 'session.error',
        error: { type: 'mock_error', message: withEchoedKey('mock session error') },
      }),
    );
  }
  if (EARLY_TERMINATION) {
    openStream.controller.enqueue(sse('session.status_terminated', { type: 'session.status_terminated' }));
  } else {
    openStream.controller.enqueue(
      sse('session.status_idle', { type: 'session.status_idle', stop_reason: { type: 'end_turn' } }),
    );
  }
}

globalThis.fetch = async (input, init = {}) => {
  const url = typeof input === 'string' ? input : input.url;
  const method = (init.method || 'GET').toUpperCase();
  const path = new URL(url).pathname;
  const headers = new Headers(init.headers);
  requestKey = headers.get('x-api-key') || (headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');

  if (path.endsWith('/environments') && method === 'POST') return json({ id: 'env_mock' });
  if (path.endsWith('/agents') && method === 'POST') return json({ id: 'agent_mock' });
  if (path.endsWith('/sessions') && method === 'POST') {
    return json({ id: 'sesn_mock', camelrun_agent_key: 'cma_sesn_mock' });
  }

  if (path.endsWith('/events/stream') && method === 'GET') {
    if (HANG_STREAM_OPEN) {
      log('STREAM OPEN HUNG');
      return new Promise((_, reject) => {
        init.signal?.addEventListener('abort', () => {
          log('STREAM ABORTED');
          const err = new Error('The operation was aborted.');
          err.name = 'AbortError';
          reject(err);
        });
      });
    }
    init.signal?.addEventListener('abort', () => {
      log('STREAM ABORTED');
      if (openStream) {
        const err = new Error('The operation was aborted.');
        err.name = 'AbortError';
        try {
          openStream.controller.error(err);
        } catch {
          // ignore: stream may already be closed or errored
        }
        openStream = null;
      }
    });
    const body = new ReadableStream({
      start(controller) {
        openStream = { controller };
        controller.enqueue(new TextEncoder().encode(': keep-alive\n\n'));
      },
      cancel() {
        openStream = null;
      },
    });
    return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }

  if (path.endsWith('/events') && method === 'POST') {
    if (FAIL_SEND) return errorJson('mock send fail');
    turnCount += 1;
    if (MOCK_SIGNAL && !signalSent) {
      signalSent = true;
      log(`SIGNAL EMIT ${MOCK_SIGNAL}`);
      setImmediate(() => process.emit(MOCK_SIGNAL));
    }
    if (!TIMEOUT_MODE) pushTurnEvents(turnCount);
    return json({ ok: true });
  }

  if (path.includes('/sessions/') && method === 'GET') {
    log('VERIFY CALL session');
    if (HANG_VERIFY.has('session')) return hangVerify('session', init);
    if (FAIL_VERIFY.has('session')) return serverErrorJson('mock verify fail session');
    if (deleted.has('session')) return notFoundJson('mock session not found');
    return json({ id: 'sesn_mock', status: 'idle' });
  }
  if (path.includes('/agents/') && method === 'GET') {
    log('VERIFY CALL agent');
    if (HANG_VERIFY.has('agent')) return hangVerify('agent', init);
    if (FAIL_VERIFY.has('agent')) return serverErrorJson('mock verify fail agent');
    return json({
      id: 'agent_mock',
      archived_at: archived.has('agent') ? '2026-01-01T00:00:00Z' : null,
    });
  }
  if (path.includes('/environments/') && method === 'GET') {
    log('VERIFY CALL environment');
    if (HANG_VERIFY.has('environment')) return hangVerify('environment', init);
    if (FAIL_VERIFY.has('environment')) return serverErrorJson('mock verify fail environment');
    if (deleted.has('environment')) return notFoundJson('mock environment not found');
    return json({ id: 'env_mock' });
  }

  if (path.includes('/sessions/') && method === 'DELETE') {
    log('CLEANUP CALL session');
    if (HANG_CLEANUP.has('session')) return hangCleanup('session', init);
    if (FAIL_CLEANUP.has('session')) return errorJson('mock cleanup fail session');
    if (!STILL_EXISTS.has('session')) deleted.add('session');
    return json({ id: 'sesn_mock', type: 'session_deleted' });
  }
  if (path.includes('/agents/') && path.endsWith('/archive') && method === 'POST') {
    log('CLEANUP CALL agent');
    if (HANG_CLEANUP.has('agent')) return hangCleanup('agent', init);
    if (FAIL_CLEANUP.has('agent')) return errorJson('mock cleanup fail agent');
    if (!STILL_EXISTS.has('agent')) archived.add('agent');
    return json({ id: 'agent_mock', archived_at: '2026-01-01T00:00:00Z' });
  }
  if (path.includes('/environments/') && method === 'DELETE') {
    log('CLEANUP CALL environment');
    if (HANG_CLEANUP.has('environment')) return hangCleanup('environment', init);
    if (FAIL_CLEANUP.has('environment')) return errorJson('mock cleanup fail environment');
    if (!STILL_EXISTS.has('environment')) deleted.add('environment');
    return json({ id: 'env_mock', type: 'environment_deleted' });
  }

  return errorJson(`unmocked request ${method} ${path}`);
};
