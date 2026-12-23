// Single place to change branding, domain and contact details.
// To rename the site, change DOMAIN here only. astro.config.mjs and
// /robots.txt read SITE.url from this file, so they follow the change.
const DOMAIN = 'toolnestfree.visionaryabidi.workers.dev';

export const SITE = {
  name: 'ToolNest',
  legalName: 'ToolNest',
  domain: DOMAIN,
  url: `https://${DOMAIN}`,
  email: 'visionaryabidi@gmail.com',
  tagline: 'Free online tools that respect your privacy',
  alternateName: 'toolnestfree',
  description:
    'Free, fast online tools that run entirely in your browser. Compress images, merge PDFs, calculate age or EMI, generate QR codes and more — no signup, no uploads.',
  // Optional: set your GA4 measurement ID and AdSense client id after approval.
  ga4Id: 'G-F74NLDE6YH',
  adsenseClient: '',
  // Formspree form endpoint, e.g. 'https://formspree.io/f/abcdwxyz'.
  // Leave empty and the contact form opens the visitor's email app instead.
  formEndpoint: 'https://formspree.io/f/mljnjnqk',
} as const;
