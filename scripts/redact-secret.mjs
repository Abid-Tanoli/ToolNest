// Replace every copy of a secret, and common encoded copies, with a marker before printing.
export function redactSecret(text, secret) {
  const value = String(text);
  if (!secret) return value;
  const raw = String(secret);
  if (!raw) return value;
  const variants = new Set([
    raw,
    encodeURIComponent(raw),
    Buffer.from(raw, 'utf8').toString('base64'),
    Buffer.from(raw, 'utf8').toString('base64url'),
  ]);
  let out = value;
  for (const variant of [...variants].filter(Boolean).sort((a, b) => b.length - a.length)) {
    out = out.split(variant).join('[REDACTED]');
  }
  return out;
}
