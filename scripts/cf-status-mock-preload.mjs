// Fake fetch for scripts/cf-status.mjs mock tests. No API key, no network, no Cloudflare call.
const MODE = process.env.CF_MOCK_MODE || 'errors';

function tokenFrom(init) {
  const headers = init?.headers ?? {};
  const auth = headers.Authorization ?? headers.authorization ?? '';
  return String(auth).replace(/^Bearer\s+/i, '');
}

globalThis.fetch = async (_url, init = {}) => {
  const token = tokenFrom(init);
  if (MODE === 'throw') {
    throw new Error(`mock network fail with token ${token}`);
  }
  if (MODE === 'badjson') {
    return {
      json: async () => {
        throw new SyntaxError(`mock json fail with token ${token}`);
      },
    };
  }
  return {
    json: async () => ({
      success: false,
      errors: [{ code: 1000, message: `mock auth fail for token ${token}` }],
    }),
  };
};
