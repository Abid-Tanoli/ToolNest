// Redirects the old workers.dev address to the custom domain with a 301.
// The www host also redirects to the bare domain, so one host is canonical.
// Every other request goes to the static files in ./dist.
import { SITE } from './data/site';

// Old workers.dev addresses that should 301 to the current one.
const LEGACY_HOSTS: string[] = [
  'toolnestfree.visionaryabidi.workers.dev',
  'toolnestfree.toolnestfree.workers.dev',
];
const WWW_HOST: string = `www.${SITE.domain}`;

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (LEGACY_HOSTS.includes(url.hostname) && url.hostname !== SITE.domain) {
      return Response.redirect(new URL(url.pathname + url.search, SITE.url).href, 301);
    }

    if (url.hostname === WWW_HOST) {
      return Response.redirect(new URL(url.pathname + url.search, SITE.url).href, 301);
    }

    return env.ASSETS.fetch(request);
  },
};
