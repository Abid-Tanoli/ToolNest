import type { APIRoute } from 'astro';
import { SITE } from '../data/site';

// Generated at build time so the sitemap URL follows SITE.url.
export const GET: APIRoute = () =>
  new Response(`User-agent: *\nAllow: /\n\nSitemap: ${SITE.url}/sitemap-index.xml\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
