# Deploying ToolNest on Cloudflare

Target host: **Cloudflare Workers** with static assets, free plan, built from `./dist` by Workers Builds.
Follow the steps in order. The last section is the pre-launch checklist.

The site is fully static. It needs no server, no database and no adapter.
Cloudflare runs `npm run build` on each push and serves the `dist` folder as static assets.

Use Cloudflare, not Vercel, because you want ads and earnings.
The Vercel Hobby plan is for non-commercial use only. Its terms name ads as commercial, so a site with AdSense needs Vercel Pro at about $20 a month.
The Cloudflare free plan has no such rule, and it does not need a card.

The `vercel.json` file in the repository is not used by Cloudflare.
Cloudflare reads `public/_headers` instead. Both files carry the same security headers.

The live site is the Worker `toolnestfree` on the account subdomain `visionaryabidi`:
`https://toolnestfree.visionaryabidi.workers.dev`.

Before you start, check these two values in `src/data/site.ts`:

- `DOMAIN` — must match the live address: `<worker-name>.<account-subdomain>.workers.dev`.
- `email` — the address that visitors see.

---

## 1. Push the project to GitHub

The repository already has commits, so do not run `git init` again.
Create an empty repository on GitHub (no README, no .gitignore), then:

```bash
git remote add origin https://github.com/<your-username>/toolnest.git
git push -u origin master
```

`node_modules/`, `dist/`, `.astro/`, `tmp/` and `.env` stay out of Git. They are already in `.gitignore`.

## 2. The Worker project

1. Sign in at <https://dash.cloudflare.com>. A free account needs no card.
2. Open **Workers & Pages → Create** and import a Git repository (GitHub).
3. Pick the repository and the `master` branch.
4. Set the Worker name to `toolnestfree`. On account subdomain `visionaryabidi` this gives the URL `https://toolnestfree.visionaryabidi.workers.dev`, which matches `DOMAIN` in `src/data/site.ts`.
   If the name is taken, pick another free name, change `DOMAIN` in the same commit, and push. Nothing else needs an edit: `astro.config.mjs` and `/robots.txt` read `SITE.url`.
5. Set the build command to `npm run build`.
6. Click **Save and Deploy**. The first build takes about 1–3 minutes.

Note: the Cloudflare flow created a copy of the source in a second GitHub repository, `Abid-Tanoli/toolnestfree` (default branch `main`).
The build log shows `Cloning seed repository ... Pushing to destination: https://github.com/Abid-Tanoli/toolnestfree.git`.
Workers Builds deploys from the connected repository, so a push to `ToolNest` does not deploy until the Worker is connected to `ToolNest` (Settings → Builds → Git repository) or the change is pushed to `toolnestfree`.

Every push to the connected branch redeploys production. Other branches get their own preview URL.
The free plan allows 500 builds a month and 100,000 requests a day. That is enough for a new site.

The repository includes `wrangler.jsonc`. It sets the Worker name (`toolnestfree`), the compatibility date and the static assets folder (`./dist`).
Workers Builds runs `npm run build` and then `npx wrangler deploy`, which reads this file.
Without it the deploy step fails, because Wrangler does not know which Worker to update or which folder to upload.
If you rename the Worker, change `name` in `wrangler.jsonc` and `DOMAIN` in `src/data/site.ts` together.

## 3. Check the first deploy

Open the URL and check these points:

- The homepage, a tool page and `/contact/` load.
- `https://toolnestfree.visionaryabidi.workers.dev/robots.txt` shows `Sitemap: https://toolnestfree.visionaryabidi.workers.dev/sitemap-index.xml`.
- `https://toolnestfree.visionaryabidi.workers.dev/sitemap-index.xml` lists your pages.
- The security headers are present. Run:

```bash
curl -I https://toolnestfree.visionaryabidi.workers.dev/
```

Look for `Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy` and `Strict-Transport-Security`.
These headers come from `public/_headers`, which Cloudflare reads. `vercel.json` stays in the repo but Cloudflare ignores it. If you change a header, change both files.

## 4. Make the contact form deliver messages

Without a form service, the form opens the visitor's email app. That works, but the visitor must send the message from their own mail app.
To collect messages in your inbox:

1. Sign in at <https://formspree.io>. Create a form with **+ Add New → New Form**.
   Set the name to `ToolNest contact form` and the recipient to `visionaryabidi@gmail.com`.
2. Open the new form and copy the endpoint from the **Integration** section.
   It looks like `https://formspree.io/f/abcdwxyz`.
3. Put it in `src/data/site.ts`:

   ```ts
   formEndpoint: 'https://formspree.io/f/abcdwxyz',
   ```

4. Commit and push. Cloudflare redeploys on its own.
5. Send one test message from the live site. A form made in the dashboard needs no email confirmation; the first message arrives in your inbox. Check the spam folder if it is missing.
6. If the send fails, the page shows an error with your email address. Check the browser console: the CSP in `public/_headers` must allow `https://formspree.io` in `connect-src`. It already does.

In the form settings you can also check **Restrict to domain** and set it to `toolnestfree.visionaryabidi.workers.dev`.
That stops other sites from posting to your form.

The free plan gives 50 submissions a month across all forms, 30 days of history and two linked email addresses.
Check the current limit on the Formspree pricing page before you rely on it for a lot of traffic.

## 5. Add your own domain later (optional)

The `*.workers.dev` URL is free and works now. A real domain is still a good buy, but you do not need it to start.

1. Buy a domain from any registrar.
2. In the Worker: **Settings → Domains & Routes → Add custom domain**, then enter the domain.
3. If you bought the domain at Cloudflare, the DNS record is added for you. Elsewhere, add the `CNAME` record that Cloudflare shows.
4. Wait for the status **Active**. Cloudflare adds the HTTPS certificate for free.
5. Change `DOMAIN` in `src/data/site.ts` to the new domain, commit and push. The canonical links, the sitemap and `/robots.txt` follow it.
6. Choose one host as canonical (`example.com` or `www.example.com`) and set the other to redirect in **Settings → Domains & Routes**.

## 6. Google Search Console

1. Open <https://search.google.com/search-console> → **Add property** → **URL prefix** → `https://toolnestfree.visionaryabidi.workers.dev/`.
2. Choose the **HTML file** method. Download the file, put it in `public/`, commit and push, then click **Verify**. Delete the file afterwards only if you use another method; the file must stay for the property to stay verified.
3. Open **Sitemaps** and submit `https://toolnestfree.visionaryabidi.workers.dev/sitemap-index.xml`.
4. Use **URL Inspection** on the homepage and two tool pages, then **Request indexing**.
5. Check **Pages** after a few days for coverage errors.

DNS verification does not work for a `workers.dev` address, because you do not control that domain. Use the HTML file method, or the HTML tag method by adding the meta tag to `src/layouts/BaseLayout.astro`.

## 7. Google Analytics 4

1. Create a GA4 property at <https://analytics.google.com> and copy the measurement ID (`G-XXXXXXXXXX`).
2. Set `ga4Id` in `src/data/site.ts`, commit and push.
3. The tag loads only after the visitor accepts analytics cookies. `BaseLayout.astro` handles this, and it is on purpose.
4. Visit the live site, accept the banner, then check Realtime in GA4.

## 8. AdSense

Do this only after the site is live, indexed and has a few original pages.
AdSense checks content and policy. A brand new site with thin pages is often refused, so send some Search Console traffic first if you can.

1. Apply at <https://adsense.google.com> and add the site `toolnestfree.visionaryabidi.workers.dev`.
   AdSense accepts a free subdomain only when its platform is on the Public Suffix List. `workers.dev` is on that list, so the address is accepted. Approval is not guaranteed.
2. Verify the site. The ad code is already in the page head after you set the publisher ID, so **the ad code method** works. Wait for the site status **Ready**.
3. Copy your publisher ID (`ca-pub-XXXXXXXXXXXXXXXX`) and set `adsenseClient` in `src/data/site.ts`, commit and push.
4. Create the `ads.txt` file. Put exactly the line Google shows in `public/ads.txt`, for example:

   ```text
   google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0
   ```

   Do not add a partial or guessed file. If a file exists and your ID is missing from it, Google blocks every ad on the site.
5. Check that each slot renders: one below tool results, one inside the article, one sidebar slot on wide screens. Every slot keeps a minimum height, so ads do not move the layout.
6. Keep ad density low: no ad above the fold on phones, no ad inside a tool control.

## 9. Free plan notes

- The Cloudflare free plan has no non-commercial rule, so ads are allowed. A card is not needed.
- Free limits: 500 builds a month and 100,000 requests a day. ToolNest builds 29 pages, so the limits are far away.
- Every push builds a preview. If a deploy is bad, open **Deployments**, pick the last good one and **Rollback** to it.
- A failed build shows its log in **Deployments → (the build) → Build log**.
- If you ever move to Vercel, `vercel.json` already holds the headers. Change `DOMAIN` back and remember that the Hobby plan does not allow ads.

## 10. Pre-launch QA checklist

Content and SEO

- [ ] No old domain is left: `grep -rn "toolnestfree.vercel.app\|pages.dev" src public astro.config.mjs` returns nothing.
- [ ] All 15 tool pages return 200 and show the tool, the article and six FAQs.
- [ ] Every page has a unique `<title>`, meta description and canonical URL with the live domain.
- [ ] `sitemap-index.xml` lists all pages and `robots.txt` points at it.
- [ ] JSON-LD passes the Rich Results Test (WebApplication, FAQPage, BreadcrumbList).
- [ ] Legal pages (Privacy, Terms, Disclaimer, About, Contact) are complete and accurate.

Functionality (Chrome, Firefox and Safari; desktop and phone)

- [ ] Age, EMI, Percentage, Unit and Case tools give correct results for known inputs.
- [ ] Word Counter updates live and counts characters with and without spaces.
- [ ] Password Generator output copies correctly and respects the options.
- [ ] QR Generator makes text and Wi-Fi codes that scan on two phones; PNG and SVG download.
- [ ] Image Compressor handles several JPG/PNG/WebP files and downloads smaller versions.
- [ ] Merge PDF keeps page order; Split PDF handles ranges like `1-3,5`; Image to PDF respects page size, orientation and margin.
- [ ] Each tool still works with the network set to offline after the first load.
- [ ] Theme toggle persists across pages, with no flash of the wrong theme.
- [ ] Cookie banner: "Essential only" stops GA4 and AdSense; "Accept all" loads them; the Cookie settings button on the privacy policy page reopens the banner.
- [ ] Contact form: one click shows the note, and the email app opens (or the mailto link works).
- [ ] Keyboard-only run through the homepage search, a tool form and the FAQ accordions.
- [ ] The 404 page appears for an unknown URL.

Performance and accessibility

- [ ] Lighthouse (mobile) scores 90 or more for Performance, Accessibility, Best Practices and SEO on the homepage and one PDF tool page.
- [ ] No layout shift from ad slots or images.
- [ ] Contrast passes AA in both themes.
- [ ] `curl -I` shows the CSP and no page logs a CSP error in the console.

After launch

- [ ] Submit the sitemap, then watch Search Console coverage and Core Web Vitals.
- [ ] Run Lighthouse again each month and after every new tool.
