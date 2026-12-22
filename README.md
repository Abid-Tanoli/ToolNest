# ToolNest

Free, privacy-first browser tools. Every tool runs entirely in the visitor's browser — files and text are never uploaded to a server.

Built with **Astro 5** (static output), **TypeScript** and **Tailwind CSS v4**. Interactive tools are hydrated as small islands; heavy libraries (`pdf-lib`, `browser-image-compression`, `qrcode`) are loaded on demand only on the pages that need them.

## Included tools (Phase 1)

| Category | Tools |
| --- | --- |
| Calculators | Age Calculator, EMI Calculator, Percentage Calculator |
| Image | Image Compressor |
| PDF | Merge PDF, Split PDF, Image to PDF |
| Text | Word Counter, Case Converter |
| Converters | Unit Converter |
| Developer & Security | QR Code Generator, Password Generator |

Each tool has its own SEO page at `/tools/<slug>` with a unique title, meta description, canonical URL, breadcrumbs, JSON-LD (`WebApplication`, `FAQPage`, `BreadcrumbList`), a 500–700 word original article and six FAQs. Category pages live at `/category/<category>`, plus About, Contact, Privacy Policy, Terms, Disclaimer and a custom 404.

## Getting started

Requires Node.js 20 or newer.

```bash
npm install
npm run dev        # http://localhost:4321
```

Production build and local preview:

```bash
npm run build      # writes static files to ./dist
npm run preview    # serves the built site locally
npm run check      # Astro + TypeScript diagnostics
```

## camelRun agent check (server-side, optional)

`scripts/camelrun-agent.mjs` uses `@anthropic-ai/sdk` with the Claude Managed Agents-compatible API at `https://run.camelai.com/anthropic`. It creates a cloud environment, an agent and a session, sends one `user.message`, requires an `agent.message` reply and a clean idle outcome, then sends a follow-up in the same session. The static site build does not use it.

Set a camelRun tenant key (`cr_live_...`) as `CAMELRUN_API_KEY` and run:

```bash
node scripts/camelrun-agent.mjs
```

`.env.example` lists `CAMELRUN_API_KEY`. `CAMELRUN_MODEL` is optional. It defaults to `azure/gpt-6-luna`, which the camelRun free starter credit covers; set it to another camelRun model id (for example `claude-sonnet-5-5` with account credits) if needed. As a cost guard, any other model prints a warning and exits unless `CAMELRUN_ALLOW_PAID_MODEL=1` is also set. To load a key from a local `.env` file (ignored by Git), use `node --env-file=.env scripts/camelrun-agent.mjs`.

Each normal run gets a run id (`CAMELRUN_RUN_ID`, or a generated `local-...` id) and stores it in the metadata of the environment, agent and session. The metadata has `toolnest_test=camelrun-agent` and `toolnest_run_id=<id>`. If a run fails before its own cleanup, you can find and remove the leftovers with cleanup mode:

```bash
node scripts/camelrun-agent.mjs --cleanup --dry-run          # list leftovers, change nothing
node scripts/camelrun-agent.mjs --cleanup --all              # remove all labeled leftovers
node scripts/camelrun-agent.mjs --cleanup --run-id <id>      # remove only one run
```

Cleanup mode lists all three resource types with `include_archived`, follows `next_page` until all pages are read, keeps only resources with the test label (and the run id, if given), then deletes sessions and environments, archives agents, and verifies each resource is gone. Unrelated resources are not touched. A full sweep with no `--run-id` needs `--all`; without it the script refuses and changes nothing. Cleanup mode does not need a model and skips the paid-model guard. It exits 0 when all leftovers are gone, or 1 if a list, delete or verify step fails.

Local mock test (no API key, no network, no credit):

```bash
npm run test:camelrun-mock
```

It runs the script against `scripts/camelrun-mock-preload.mjs`, a fake camelRun API, and checks these cases: a normal run, `events.send()` failure (turn timer cleared, stream aborted, cleanup still runs), a turn that never goes idle (timeout fires, timer cleared, stream aborted), `checkTurn` failures for a `session.error` event, early session termination, a reply with no `agent.message` text, and a follow-up that does not recall the remembered word, plus cleanup failure for session, agent, environment or all three (non-zero exit code, every cleanup step attempted). It also checks a hung stream open and hung cleanup deletes: each times out, aborts its request, and still calls the remaining cleanup steps. It also checks SIGINT and SIGTERM: stopping mid-run still cleans up the created session, agent, and environment, and exits with 130 or 143. It also checks the paid-model guard: a non-default model requires `CAMELRUN_ALLOW_PAID_MODEL=1`. It also checks partial setup failures: when environment creation succeeds but agent creation fails, or agent creation succeeds but session creation fails, the created resources are still cleaned up and verified gone; use `MOCK_FAIL_CREATE_AGENT=1` and `MOCK_FAIL_CREATE_SESSION=1`. The `checkTurn` failure modes are triggered with `MOCK_SESSION_ERROR=1`, `MOCK_EARLY_TERMINATION=1`, `MOCK_NO_REPLY=1` and `MOCK_WRONG_RECALL=1`. The hang paths use `MOCK_HANG_STREAM_OPEN=1` and `MOCK_HANG_CLEANUP=session,agent,environment` (or `all`). The mock emits a signal with `MOCK_SIGNAL=SIGINT` or `SIGTERM`. After cleanup, the script checks that each resource is really gone: sessions and environments must return HTTP 404 on retrieve, and the agent must have `archived_at` set. It exits non-zero if any resource still exists or the check fails or times out. The mock tests cover these checks: `MOCK_STILL_EXISTS=session,agent,environment` (or `all`) makes a cleaned-up resource still exist, `MOCK_FAIL_VERIFY` makes the retrieve return HTTP 500, and `MOCK_HANG_VERIFY` makes the retrieve hang until the cleanup timeout aborts it. The mock tests also use a sentinel API key on a normal run and on failure runs (send fail, timeout, cleanup fail, verify fail) and check that the key never appears in the script output. Before the script prints any error message, it replaces the API key with `[REDACTED]`. `MOCK_ECHO_KEY=1` makes the fake API echo the request key in its error messages (send, cleanup, verify and `session.error`), and the tests confirm the key is removed from the output. Cleanup mode is tested with `MOCK_LEFTOVERS=1`, which seeds labeled leftovers for two old runs plus unrelated resources: the tests check full cleanup, `--run-id` filtering, `--dry-run`, the no-leftovers case, delete and verify failures, and key redaction in cleanup output.

The turn timeout is configurable with `CAMELRUN_TURN_TIMEOUT_MS` (default `180000`). The cleanup timeout per step is configurable with `CAMELRUN_CLEANUP_TIMEOUT_MS` (default `30000`). The mock uses short values to test the timeout paths without waiting.

More mock switches: `MOCK_FAIL_LIST=session,agent,environment` fails list calls, `MOCK_DELETE_404` and `MOCK_VERIFY_404` return HTTP 404, and `MOCK_PAGINATED_LIST=1` splits lists into one item per page. `MOCK_ECHO_ENCODED=url|base64|both` echoes an encoded key copy, `MOCK_ECHO_KEY_IN_REPLY=1` puts the key in the reply text, and `MOCK_ECHO_KEY_IN_FIELDS=1` puts it in a returned API field. All printed output, including resource ids, run ids, replies and encoded key copies, is scrubbed. The shared helper is `scripts/redact-secret.mjs`, tested with `npm run test:redact-secret`.

`scripts/cf-status.mjs` reads a Cloudflare token from `.cf-token` (ignored by Git) and lists Pages projects. It has a request timeout (`CF_STATUS_TIMEOUT_MS`, default `30000`), exits non-zero on API or JSON errors, and scrubs the token from every output line. Its mock test is `npm run test:cf-status-mock` (no token or network).

CI: `.github/workflows/camelrun-live.yml` runs `npm run check:scripts`, `npm run test:redact-secret`, `npm run test:camelrun-mock` and `npm run test:cf-status-mock` on every push and pull request to `master` (no key or credit). The live check stays manual: trigger the workflow with `workflow_dispatch` and it runs the live script using the `CAMELRUN_API_KEY` GitHub secret, after the mock tests pass. A `workflow_dispatch` run accepts an optional `model` and an `allow_paid_model` opt-in. The live job has a concurrency group so two live runs do not overlap, and an `if: always()` cleanup step removes resources for its run id even if the job fails or is cancelled. Workflows use read-only `contents` permissions and pinned action commit SHAs. `.github/workflows/camelrun-cleanup.yml` runs `--cleanup --dry-run` every Monday and on manual dispatch.

## Project structure

```
src/
  components/         Header, Footer, ToolCard, FAQ, AdSlot, CookieBanner, Icon…
  components/tools/   One Astro component per tool (markup + script tag)
  content/tools/      Original Markdown article for each tool
  content.config.ts   Astro content collection (glob loader)
  data/tools.json     Single source of truth for every tool
  data/tools.ts       Typed helpers: categories, getTool, relatedTools…
  data/conversions.ts Unit conversion factors
  data/site.ts        Site name, domain, email, GA4 and AdSense IDs
  worker.ts           Cloudflare Worker entry: 301 redirects for the old host and www, then static assets
  layouts/            BaseLayout (SEO head, consent, JSON-LD), PageLayout
  pages/              index, tools/[slug], category/[cat], legal pages, 404
  styles/global.css   Tailwind theme tokens and component classes
  tools/              Framework-free TypeScript tool logic
public/               _headers (CSP + caching), favicon, OG image
```

## Configuration before launch

1. **Domain** — change `DOMAIN` in `src/data/site.ts`. `SITE.url` feeds the canonical links, the sitemap and `/robots.txt`. For a custom domain, also change the two `routes` patterns in `wrangler.jsonc` and check `LEGACY_HOST` in `src/worker.ts`. See [DEPLOY.md](./DEPLOY.md) section 5.
2. **Contact address** — set `email` in `src/data/site.ts`. It appears on the Contact page and in the footer. The Contact form sends messages through the Formspree endpoint in `SITE.formEndpoint`. While that stays empty, the form opens the visitor's email app with the message filled in, so it works on any static host without an extra service.
3. **Analytics (GA4)** — put your measurement ID (`G-XXXXXXXXXX`) in `SITE.ga4Id`. Nothing loads until the visitor accepts analytics cookies.
4. **AdSense** — put your `ca-pub-…` client ID in `SITE.adsenseClient`. Ad slots are invisible until it is set; each slot keeps a reserved minimum height so ads never shift the layout. To preview placements locally, pass `placeholder` to `<AdSlot />`.
5. **Legal pages** — review Privacy, Terms and Disclaimer and fill in your business details where marked.

Cookie consent: the banner stores the choice in `tn_consent` (`localStorage`) and gates GA4 and AdSense tags. Users can reopen the banner with the “Cookie settings” button on the privacy policy page.

## Editing content

All tool metadata lives in `src/data/tools.json` — name, slug, category, descriptions, SEO title/description, keywords, icon, component name, related tools, popularity flag and the FAQ list. Adding a tool means adding an entry there, an article in `src/content/tools/<slug>.md`, a component in `src/components/tools/`, its logic module in `src/tools/`, and registering the component in the `widgets` map in `src/pages/tools/[slug].astro`.

Articles are plain Markdown with frontmatter:

```yaml
---
title: "Age Calculator"
description: "One-sentence summary used for the content collection."
---
```

## Privacy notes

- No uploads: all files are read with `FileReader`/`URL.createObjectURL` and processed in memory.
- No accounts, no database, no server-side logging of tool input.
- PDF libraries are bundled at build time; the app makes no runtime requests to third parties except consent-gated Google Analytics/AdSense.
- `public/_headers` sets a strict CSP, HSTS, `nosniff`, `X-Frame-Options` and a restrictive permissions policy.

## Deployment

The site is static, so any static host works. See [DEPLOY.md](./DEPLOY.md) for the free Cloudflare Pages setup, the contact form service, a custom domain, Search Console, GA4, AdSense and the pre-launch QA checklist.

Use Cloudflare Pages for ads: its free plan allows a site that earns money. The Vercel Hobby plan does not.

## License

Content and code in this repository are your own project files; third-party libraries keep their respective licenses.
