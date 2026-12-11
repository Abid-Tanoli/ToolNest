# Deploying ToolNest on Vercel

Target host: **Vercel**, free Hobby plan, static build from `./dist`.
Follow the steps in order. The last section is the pre-launch checklist.

The site is fully static. It needs no server, no database and no adapter.
Vercel runs `npm run build` and serves the `dist` folder.

Before you start, check these two values in `src/data/site.ts`:

- `DOMAIN` — must match the name you give the Vercel project.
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

## 2. Import the project in Vercel

1. Sign in at <https://vercel.com> with GitHub.
2. Choose **Add New… → Project** and import the `toolnest` repository.
3. Set **Project Name** to `toolnestfree`. This gives the URL `https://toolnestfree.vercel.app`, which matches `DOMAIN` in `src/data/site.ts`.
   If the name is taken, pick another free name and change `DOMAIN` in the same commit. Nothing else needs an edit: `astro.config.mjs` and `/robots.txt` read `SITE.url`.
4. Leave the framework settings as Vercel detects them (Astro):
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
   - **Install Command:** `npm install`
   - **Node.js Version:** 20 or newer (22 is the default today)
5. Click **Deploy**. The first build takes about 1–3 minutes.

Every push to `master` redeploys production. Other branches and pull requests get their own preview URL.

## 3. Check the first deploy

Open the URL and check these points:

- The homepage, a tool page and `/contact/` load.
- `https://toolnestfree.vercel.app/robots.txt` shows `Sitemap: https://toolnestfree.vercel.app/sitemap-index.xml`.
- `https://toolnestfree.vercel.app/sitemap-index.xml` lists your pages.
- The security headers are present. Run:

```bash
curl -I https://toolnestfree.vercel.app/
```

Look for `Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy` and `Strict-Transport-Security`.
These headers come from `vercel.json`. Vercel does not read `public/_headers`; that file is only used if you move to Cloudflare Pages. If you change a header, change both files.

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

4. Commit and push. Vercel redeploys on its own.
5. Send one test message from the live site. A form made in the dashboard needs no email confirmation; the first message arrives in your inbox. Check the spam folder if it is missing.
6. If the send fails, the page shows an error with your email address. Check the browser console: the CSP in `vercel.json` must allow `https://formspree.io` in `connect-src`. It already does.

In the form settings you can also check **Restrict to domain** and set it to `toolnestfree.vercel.app`.
That stops other sites from posting to your form.

The free plan gives 50 submissions a month across all forms, 30 days of history and two linked email addresses.
Check the current limit on the Formspree pricing page before you rely on it for a lot of traffic.

## 5. Add your own domain later (optional)

The `*.vercel.app` URL is free and works now. A real domain helps AdSense and search results.

1. Buy a domain from any registrar.
2. In the Vercel project: **Settings → Domains → Add**, then enter the domain.
3. At your registrar, add the DNS records Vercel shows (usually an `A` record for the apex and a `CNAME` for `www`).
4. Wait for the status **Valid Configuration**. Vercel adds the HTTPS certificate for free.
5. Change `DOMAIN` in `src/data/site.ts` to the new domain, commit and push. The canonical links, the sitemap and `/robots.txt` follow it.
6. Choose one host as canonical (`example.com` or `www.example.com`) and set the other to redirect in **Settings → Domains**.

## 6. Google Search Console

1. Open <https://search.google.com/search-console> → **Add property** → **URL prefix** → `https://toolnestfree.vercel.app/`.
2. Choose the **HTML file** method. Download the file, put it in `public/`, commit and push, then click **Verify**. Delete the file afterwards only if you use another method; the file must stay for the property to stay verified.
3. Open **Sitemaps** and submit `https://toolnestfree.vercel.app/sitemap-index.xml`.
4. Use **URL Inspection** on the homepage and two tool pages, then **Request indexing**.
5. Check **Pages** after a few days for coverage errors.

DNS verification does not work for a `vercel.app` address, because you do not control that domain. Use the HTML file method, or the HTML tag method by adding the meta tag to `src/layouts/BaseLayout.astro`.

## 7. Google Analytics 4

1. Create a GA4 property at <https://analytics.google.com> and copy the measurement ID (`G-XXXXXXXXXX`).
2. Set `ga4Id` in `src/data/site.ts`, commit and push.
3. The tag loads only after the visitor accepts analytics cookies. `BaseLayout.astro` handles this, and it is on purpose.
4. Visit the live site, accept the banner, then check Realtime in GA4.

## 8. AdSense

Do this only after the site is live, indexed and has a few original pages.

1. Apply at <https://adsense.google.com>. AdSense needs a domain you own, so add the custom domain from step 5 first.
2. After approval, copy your publisher ID (`ca-pub-XXXXXXXXXXXXXXXX`).
3. Set `adsenseClient` in `src/data/site.ts`, commit and push.
4. Add the `ads.txt` file Google gives you to `public/ads.txt` if Google asks for it.
5. Check that each slot renders: one below tool results, one inside the article, one sidebar slot on wide screens. Every slot keeps a minimum height, so ads do not move the layout.
6. Keep ad density low: no ad above the fold on phones, no ad inside a tool control.

## 9. Free plan notes

- The Hobby plan is for personal, non-commercial use. Vercel reviews this. If you later sell a tool or add paid features, check their terms and likely upgrade.
- Every push builds a preview. You can roll back from **Deployments → … → Promote to Production** if a deploy is bad.
- Logs for each build are under **Deployments**; open the failed build to see the error.

## 10. Pre-launch QA checklist

Content and SEO

- [ ] No old domain is left: `grep -rn "toolnestfree.vercel.app" src public astro.config.mjs vercel.json` returns only the values you expect, and `grep -rn "example.com" src public astro.config.mjs` returns nothing.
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
