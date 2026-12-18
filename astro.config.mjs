// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { SITE } from './src/data/site';

// `site` comes from SITE.url in src/data/site.ts. Change the domain there only.
export default defineConfig({
  site: SITE.url,
  output: 'static',
  build: { inlineStylesheets: 'always' },
  trailingSlash: 'ignore',
  integrations: [sitemap()],
  vite: {
    plugins: [tailwindcss()],
  },
});
