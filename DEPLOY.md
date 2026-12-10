# Deploying ToolNest

Target host: **Cloudflare Pages** (static build from `./dist`). Follow the steps in order; do not skip the pre-launch QA at the end.

Before you start, replace the placeholders:

- `astro.config.mjs` → `site: 'https://yourdomain.com'`
- `src/data/site.ts` → `domain`, `url`, `email`
- `public/robots.txt` → the `Sitemap:` URL

---

## 1. Push the project to GitHub

```bash
git init
git add .
git commit -m "Initial ToolNest site"
git branch -M main
git remote add origin https://github.com/<your-username>/toolnest.git
git push -u origin main
```

Keep `node_modules/` and `dist/` out of Git — both are already in `.gitignore`.

## 2. Create the Cloudflare Pages project

1. Sign in at <https://dash.cloudflare.com> → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Authorise GitHub and pick the `toolnest` repository.
3. Build settings:
   - **Framework preset:** Astro
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Root directory:** `/` (leave blank)
4. Under **Environment variables (advanced)** add `NODE_VERSION` = `20` (or newer) so the build uses a supported Node runtime.
5. Click **Save and Deploy**. The first build takes 1–3 minutes.

You get a preview URL such as `https://toolnest.pages.dev`. Every push to `main` redeploys production; other branches and pull requests get their own preview URLs.

## 3. Add your custom domain

1. In the Pages project → **Custom domains** → **Set up a custom domain**.
2. Enter the apex domain, e.g. `yourdomain.com`, and confirm. If the domain's DNS is already on Cloudflare, the required records are created automatically; otherwise add the CNAME/A records Cloudflare shows you at your registrar.
3. Repeat for `www.yourdomain.com` if you want it to work as well.
4. Wait for the status to read **Active** (usually minutes, up to 24 hours for DNS propagation).

## 4. HTTPS

Cloudflare issues a free certificate automatically once the domain is active. No configuration is required.

- Set **SSL/TLS → Overview → Encryption mode** to **Full (strict)**.
- Enable **Always Use HTTPS** under **SSL/TLS → Edge Certificates**.
- Optionally enable HSTS (the site already sends `Strict-Transport-Security` via `public/_headers`; only preload if you are certain the domain will stay HTTPS-only).

## 5. Redirect www to the apex domain (or the reverse)

Pick one canonical host and redirect the other. Using Cloudflare **Rules → Redirect Rules**:

1. **Create rule** → name it `www to apex`.
2. If incoming requests match: **Hostname** `equals` `www.yourdomain.com`.
3. Then: **Static redirect** → URL `https://yourdomain.com` with expression `concat("https://yourdomain.com", http.request.uri.path)`, status **301**, preserve query string.
4. Save and deploy the rule.

Mirror the rule if you prefer `www` as canonical (redirect apex → `www`). Only one direction should still serve the site.

## 6. Google Search Console

1. Go to <https://search.google.com/search-console> → **Add property** → **Domain** and enter `yourdomain.com`. Verify with the DNS TXT record Cloudflare shows (add it under **DNS → Records**, type TXT, name `@`).
2. Once verified, open **Sitemaps** and submit `https://yourdomain.com/sitemap-index.xml`.
3. Use **URL Inspection** on the homepage and two tool pages, then **Request indexing**.
4. Check **Pages** after a few days for coverage errors. `robots.txt` already allows everything and points at the sitemap.

## 7. Google Analytics 4

1. Create a GA4 property at <https://analytics.google.com> and copy the **Measurement ID** (`G-XXXXXXXXXX`).
2. Set `ga4Id` in `src/data/site.ts`, commit and push. The tag is injected by `BaseLayout.astro` **only after the visitor accepts analytics cookies**, so it will not fire for everyone — that is intentional for GDPR compliance.
3. In GA4, confirm realtime traffic after visiting the site and accepting the banner.
4. Mark key events (e.g. `file_download`, `tool_use` if you add them) as conversions where useful.

## 8. AdSense checklist

Do this only after the site is live, indexed and has a few pages of original content.

1. Apply at <https://adsense.google.com> with the production domain. Add the site and wait for review (days to a few weeks).
2. After approval, copy your publisher ID (`ca-pub-XXXXXXXXXXXXXXXX`).
3. Set `adsenseClient` in `src/data/site.ts`, commit, push, and redeploy.
4. Add the AdSense verification script only if Google asks for it (site-level verification can also be done with the `ads.txt` file they provide — place it in `public/ads.txt`).
5. Confirm slots render: one below tool results, one inside the article, one sidebar slot on wide screens. Every slot has a fixed minimum height so ads never shift the layout (no CLS).
6. Keep ad density reasonable: no ads above the fold on mobile, no ads inside interactive controls.

## 9. Pre-launch QA checklist

Content and SEO

- [ ] Domain, email, GA4 and AdSense values replaced; no `toolnest.example.com` left anywhere (`grep -r "toolnest.example.com" src public astro.config.mjs`).
- [ ] All 12 tool pages return 200 and show the tool, article and six FAQs.
- [ ] Every page has a unique `<title>`, meta description and canonical URL.
- [ ] `sitemap-index.xml` lists all pages; `robots.txt` points at it.
- [ ] JSON-LD validates in the Rich Results Test (WebApplication, FAQPage, BreadcrumbList).
- [ ] Legal pages (Privacy, Terms, Disclaimer, About, Contact) are complete and accurate.

Functionality (test in Chrome, Firefox and Safari, desktop and phone)

- [ ] Age, EMI, Percentage, Unit and Case tools produce correct results for known inputs.
- [ ] Word Counter updates live and counts characters with and without spaces.
- [ ] Password Generator output copies correctly and respects length/character options.
- [ ] QR Generator creates text and Wi-Fi codes that scan on two phones; PNG and SVG download.
- [ ] Image Compressor handles multiple JPG/PNG/WebP files and downloads smaller versions.
- [ ] Merge PDF preserves page order; Split PDF handles ranges like `1-3,5`; Image to PDF respects page size, orientation and margin.
- [ ] Each tool works with the network throttled to offline after first load (client-side processing).
- [ ] Theme toggle persists across pages; no flash of the wrong theme on reload.
- [ ] Cookie banner: rejecting keeps GA4/AdSense from loading; accepting loads them; the footer link reopens it.
- [ ] Keyboard-only run-through of the homepage filter, a tool form and the FAQ accordions.
- [ ] 404 page renders for an unknown URL.

Performance and accessibility

- [ ] Lighthouse (mobile) scores 90+ for Performance, Accessibility, Best Practices and SEO on the homepage and one PDF tool page.
- [ ] No layout shift from ad slots or images.
- [ ] Contrast passes AA in both themes.
- [ ] `public/_headers` is served (check response headers with `curl -I https://yourdomain.com`) and the CSP causes no console errors.
- [ ] Test the deployed custom domain, not just `*.pages.dev`, including the HTTPS redirect and www redirect.

After launch

- [ ] Submit the sitemap, then monitor Search Console coverage and Core Web Vitals.
- [ ] Re-run Lighthouse monthly and after any new tool is added.
