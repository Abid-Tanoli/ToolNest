// Fake fetch for scripts/cf-status.mjs mock tests. No API key, no network, no Cloudflare call.
const MODE = process.env.CF_MOCK_MODE || 'errors';

function tokenFrom(init) {
  const headers = init?.headers ?? {};
  const auth = headers.Authorization ?? headers.authorization ?? '';
  return String(auth).replace(/^Bearer\s+/i, '');
}

const jsonResponse = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

globalThis.fetch = async (url, init = {}) => {
  const token = tokenFrom(init);
  if (MODE === 'throw') {
    throw new Error(`mock network fail with token ${token}`);
  }
  if (MODE === 'badjson') {
    return {
      ok: false,
      status: 502,
      json: async () => {
        throw new SyntaxError(`mock json fail with token ${token}`);
      },
    };
  }
  if (MODE === 'hang') {
    return new Promise((_, reject) => {
      init.signal?.addEventListener('abort', () => {
        reject(init.signal.reason ?? new Error('aborted'));
      });
    });
  }
  if (MODE === 'errors' || MODE === 'encoded') {
    const shown =
      MODE === 'encoded'
        ? `${encodeURIComponent(token)} ${Buffer.from(token, 'utf8').toString('base64')}`
        : token;
    return jsonResponse(401, {
      success: false,
      errors: [{ code: 1000, message: `mock auth fail for token ${shown}` }],
    });
  }
  if (MODE === 'fields') {
    if (String(url).includes('/pages/projects')) {
      return jsonResponse(200, {
        success: true,
        result: [
          {
            name: `mock-site-${token}`,
            subdomain: `mock-${token}.pages.dev`,
            domains: [`${token}.example.com`],
            latest_deployment: {
              id: `dep_${token}`,
              environment: 'production',
              latest_stage: { name: `stage_${token}` },
              created_on: '2026-01-01T00:00:00Z',
              url: `https://dep-${token}.pages.dev`,
            },
            canonical_deployment: { url: `https://canonical-${token}.pages.dev` },
          },
        ],
      });
    }
    return jsonResponse(200, {
      success: true,
      result: [{ id: `acct_${token}`, name: `Mock ${token}` }],
    });
  }
  if (MODE === 'success') {
    if (String(url).includes('/pages/projects')) {
      return jsonResponse(200, {
        success: true,
        result: [
          {
            name: 'mock-site',
            subdomain: 'mock-site.pages.dev',
            domains: ['toolnest.example'],
            latest_deployment: {
              id: 'dep_1',
              environment: 'production',
              latest_stage: { name: 'success' },
              created_on: '2026-01-01T00:00:00Z',
              url: 'https://dep-1.mock-site.pages.dev',
            },
            canonical_deployment: { url: 'https://mock-site.pages.dev' },
          },
        ],
      });
    }
    return jsonResponse(200, {
      success: true,
      result: [{ id: 'acct_1', name: 'Mock Account' }],
    });
  }
  throw new Error(`unknown CF_MOCK_MODE ${MODE}`);
};
