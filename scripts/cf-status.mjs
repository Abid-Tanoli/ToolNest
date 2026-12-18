import fs from 'node:fs';
import { redactSecret } from './redact-secret.mjs';

let token = '';
const parsedTimeout = Number(process.env.CF_STATUS_TIMEOUT_MS);
const TIMEOUT_MS =
  Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : 30_000;

// Replace any copy of the token in text with a marker, before that text is printed.
function redact(text) {
  return redactSecret(text, token);
}

try {
  let raw;
  try {
    raw = fs.readFileSync('.cf-token', 'utf8');
  } catch (err) {
    if (err?.code === 'ENOENT') { console.log('TOKEN_MISSING'); process.exit(1); }
    throw err;
  }
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const v = line.includes('=') ? line.slice(line.indexOf('=') + 1).trim() : line.trim();
    if (!v || v.includes('PASTE')) continue;
    if (/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(v)) continue;
    if (!token) token = v;
  }
  if (!token) { console.log('TOKEN_MISSING'); process.exit(1); }

  const API = 'https://api.cloudflare.com/client/v4';
  const auth = { Authorization: `Bearer ${token}` };
  const get = async (path) => {
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(new Error(`request timed out after ${TIMEOUT_MS / 1000}s`)),
      TIMEOUT_MS,
    );
    try {
      const r = await fetch(API + path, { headers: auth, signal: controller.signal });
      let body;
      try {
        body = await r.json();
      } catch (err) {
        throw new Error(`invalid JSON response (HTTP ${r.status}): ${err?.message ?? String(err)}`);
      }
      return { ok: r.ok, status: r.status, body };
    } finally {
      clearTimeout(timer);
    }
  };

  const accountsRes = await get('/accounts');
  const accounts = accountsRes.body;
  console.log('accounts success:', accounts?.success);
  let failed = !accountsRes.ok || accounts?.success !== true;
  if (failed) {
    console.log('errors:', redact(JSON.stringify(accounts?.errors ?? `HTTP ${accountsRes.status}`)));
  }
  const list = Array.isArray(accounts?.result) ? accounts.result : [];
  for (const a of list) console.log('ACCOUNT', redact(a.id), '|', redact(a.name));
  if (!list.length) process.exit(failed ? 1 : 0);

  for (const a of list) {
    const pRes = await get(`/accounts/${a.id}/pages/projects`);
    const p = pRes.body;
    console.log(`\n[${redact(a.name)}] projects success:`, p?.success);
    if (!pRes.ok || p?.success !== true) {
      failed = true;
      console.log('errors:', redact(JSON.stringify(p?.errors ?? `HTTP ${pRes.status}`)).slice(0, 300));
      continue;
    }
    for (const proj of Array.isArray(p?.result) ? p.result : []) {
      console.log(
        ' PROJECT',
        redact(proj.name),
        '| subdomain:',
        redact(proj.subdomain),
        '| domains:',
        redact(JSON.stringify(proj.domains)),
      );
      console.log(
        '  latest_deployment:',
        proj.latest_deployment
          ? redact(
              JSON.stringify({
                id: proj.latest_deployment.id,
                env: proj.latest_deployment.environment,
                stage: proj.latest_deployment.latest_stage,
                created: proj.latest_deployment.created_on,
                url: proj.latest_deployment.url,
              }),
            )
          : null,
      );
      console.log(
        '  canonical_deployment:',
        proj.canonical_deployment ? redact(proj.canonical_deployment.url) : null,
      );
    }
  }
  process.exit(failed ? 1 : 0);
} catch (err) {
  console.log('ERROR:', redact(err?.stack ?? err?.message ?? String(err)));
  process.exit(1);
}
