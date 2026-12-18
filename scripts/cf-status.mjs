import fs from 'node:fs';

let token = '';

// Replace any copy of the token in text with a marker, before that text is printed.
function redact(text) {
  if (!token) return String(text);
  return String(text).split(token).join('[REDACTED]');
}

try {
  const raw = fs.readFileSync('.cf-token', 'utf8');
  let email = '';
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const v = line.includes('=') ? line.slice(line.indexOf('=') + 1).trim() : line.trim();
    if (!v || v.includes('PASTE')) continue;
    if (/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(v)) email = v;
    else if (!token) token = v;
  }
  if (!token) { console.log('TOKEN_MISSING'); process.exit(1); }

  const API = 'https://api.cloudflare.com/client/v4';
  const auth = { Authorization: `Bearer ${token}` };
  const get = async (path) => {
    const r = await fetch(API + path, { headers: auth });
    return r.json();
  };

  const accounts = await get('/accounts');
  console.log('accounts success:', accounts.success);
  if (!accounts.success) console.log('errors:', redact(JSON.stringify(accounts.errors)));
  const list = accounts.result || [];
  for (const a of list) console.log('ACCOUNT', a.id, '|', redact(a.name));
  if (!list.length) process.exit(0);

  for (const a of list) {
    const p = await get(`/accounts/${a.id}/pages/projects`);
    console.log(`\n[${redact(a.name)}] projects success:`, p.success);
    if (!p.success) { console.log('errors:', redact(JSON.stringify(p.errors)).slice(0, 300)); continue; }
    for (const proj of p.result || []) {
      console.log(' PROJECT', redact(proj.name), '| subdomain:', proj.subdomain, '| domains:', JSON.stringify(proj.domains));
      console.log('  latest_deployment:', proj.latest_deployment ? JSON.stringify({
        id: proj.latest_deployment.id,
        env: proj.latest_deployment.environment,
        stage: proj.latest_deployment.latest_stage,
        created: proj.latest_deployment.created_on,
        url: proj.latest_deployment.url,
      }) : null);
      console.log('  canonical_deployment:', proj.canonical_deployment ? proj.canonical_deployment.url : null);
    }
  }
} catch (err) {
  console.log('ERROR:', redact(err?.stack ?? err?.message ?? String(err)));
  process.exit(1);
}
