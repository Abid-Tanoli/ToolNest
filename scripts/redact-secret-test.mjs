// Tests for scripts/redact-secret.mjs. No secret or network used.
// Usage: npm run test:redact-secret  (or: node scripts/redact-secret-test.mjs)
import assert from 'node:assert/strict';
import { redactSecret } from './redact-secret.mjs';

const SECRET = 'cr_test/a+b=c?d&e f_must_never_print';
const scenarios = [
  {
    name: 'exact copy is replaced',
    run: () => assert.equal(redactSecret(`key=${SECRET}!`, SECRET), 'key=[REDACTED]!'),
  },
  {
    name: 'every exact copy is replaced',
    run: () => assert.equal(redactSecret(`${SECRET} and ${SECRET}`, SECRET), '[REDACTED] and [REDACTED]'),
  },
  {
    name: 'URL-encoded copy is replaced',
    run: () => {
      const encoded = encodeURIComponent(SECRET);
      const out = redactSecret(`url=${encoded}`, SECRET);
      assert.equal(out, 'url=[REDACTED]');
      assert.ok(!out.includes(encoded));
    },
  },
  {
    name: 'base64 copy is replaced',
    run: () => {
      const encoded = Buffer.from(SECRET, 'utf8').toString('base64');
      const out = redactSecret(`b64=${encoded}`, SECRET);
      assert.equal(out, 'b64=[REDACTED]');
      assert.ok(!out.includes(encoded));
    },
  },
  {
    name: 'base64url copy is replaced',
    run: () => {
      const encoded = Buffer.from(SECRET, 'utf8').toString('base64url');
      const out = redactSecret(`b64url=${encoded}`, SECRET);
      assert.equal(out, 'b64url=[REDACTED]');
      assert.ok(!out.includes(encoded));
    },
  },
  {
    name: 'text without the secret is unchanged',
    run: () => assert.equal(redactSecret('plain text', SECRET), 'plain text'),
  },
  {
    name: 'missing secret leaves text unchanged',
    run: () => assert.equal(redactSecret('plain text', ''), 'plain text'),
  },
];

let failed = 0;
for (const s of scenarios) {
  try {
    s.run();
    console.log(`PASS redact test: ${s.name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL redact test: ${s.name}\n  ${err?.message ?? err}`);
  }
}
if (failed) {
  console.error(`\n${failed} of ${scenarios.length} redact scenarios failed.`);
  process.exit(1);
}
console.log(`\nAll ${scenarios.length} redact scenarios passed. No secret or network used.`);
