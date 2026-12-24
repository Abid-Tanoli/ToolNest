// Ping IndexNow (Bing, Yandex, Seznam, Naver) about new or changed URLs.
//
// Usage:
//   npm run indexnow                Ping URLs that are new since the last ping
//   npm run indexnow -- --all       Ping every URL in the live sitemap
//   npm run indexnow -- --dry-run   Show what would be pinged, send nothing
//   npm run indexnow -- <url> ...   Ping specific URLs (or URL parts, e.g. "blog/")
//
// The script reads the live sitemap, waits up to WAIT_SECONDS for new URLs to
// return 200 (so it is safe to run right after a push while deploy is running),
// then sends them to IndexNow. Pinged URLs are saved in .indexnow-state.json.

import { readFile, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const KEY = 'bd67f4a140d32aaabf190a3c60032508';
const WAIT_SECONDS = Number(process.env.INDEXNOW_WAIT_SECONDS ?? 300);
const ENDPOINT = 'https://api.indexnow.org/indexnow';
const STATE_FILE = path.resolve('.indexnow-state.json');

function readDomain() {
  const source = readFileSync(path.resolve('src/data/site.ts'), 'utf8');
  const match = source.match(/const DOMAIN\s*=\s*['"]([^'"]+)['"]/);
  if (!match) throw new Error('Could not read DOMAIN from src/data/site.ts');
  return match[1];
}

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const all = args.includes('--all');
const explicit = args.filter((arg) => !arg.startsWith('--'));

const host = readDomain();
const siteUrl = `https://${host}`;
const keyLocation = `${siteUrl}/${KEY}.txt`;

const keyFile = path.join('public', `${KEY}.txt`);
if (!existsSync(keyFile)) {
  throw new Error(`Key file is missing: ${keyFile}`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchSitemapUrls() {
  const res = await fetch(`${siteUrl}/sitemap-0.xml`, { headers: { 'cache-control': 'no-cache' } });
  if (!res.ok) throw new Error(`Sitemap request failed: HTTP ${res.status}`);
  const xml = await res.text();
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
}

async function isLive(url) {
  try {
    const res = await fetch(url, { method: 'HEAD', redirect: 'follow' });
    return res.status === 200;
  } catch {
    return false;
  }
}

async function waitForLive(urls, seconds) {
  const deadline = Date.now() + seconds * 1000;
  let pending = [...urls];
  while (pending.length) {
    const results = await Promise.all(pending.map(async (url) => [url, await isLive(url)]));
    pending = results.filter(([, ok]) => !ok).map(([url]) => url);
    if (!pending.length) break;
    if (Date.now() >= deadline) break;
    console.log(`Waiting for deploy: ${pending.length} URL(s) not live yet...`);
    await sleep(10000);
  }
  return urls.filter((url) => !pending.includes(url));
}

async function readState() {
  try {
    return new Set(JSON.parse(await readFile(STATE_FILE, 'utf8')));
  } catch {
    return new Set();
  }
}

async function saveState(state) {
  await writeFile(STATE_FILE, JSON.stringify([...state], null, 2) + '\n');
}

async function main() {
  if (!existsSync(keyFile)) throw new Error(`Missing key file ${keyFile}`);

  let urls;
  let state = await readState();

  if (explicit.length) {
    const sitemapUrls = await fetchSitemapUrls().catch(() => []);
    urls = sitemapUrls.filter((url) => explicit.some((part) => url === part || url.includes(part)));
    for (const part of explicit) {
      if (part.startsWith('http') && !urls.includes(part)) urls.push(part);
    }
  } else {
    const sitemapUrls = await fetchSitemapUrls();
    urls = all ? sitemapUrls : sitemapUrls.filter((url) => !state.has(url));
  }

  urls = [...new Set(urls)];
  if (!urls.length) {
    console.log('Nothing new to ping. Use "npm run indexnow -- --all" to ping everything.');
    return;
  }

  console.log(`Key location: ${keyLocation}`);
  console.log(`Checking ${urls.length} URL(s) are live...`);
  const liveUrls = await waitForLive(urls, WAIT_SECONDS);
  const notLive = urls.filter((url) => !liveUrls.includes(url));
  if (notLive.length) {
    console.log(`Skipped ${notLive.length} URL(s) that are not live yet:`);
    for (const url of notLive) console.log(`  - ${url}`);
  }
  if (!liveUrls.length) {
    console.log('No live URLs to ping. Try again after the deploy finishes.');
    process.exitCode = 1;
    return;
  }

  if (dryRun) {
    console.log('Dry run. Would ping:');
    for (const url of liveUrls) console.log(`  - ${url}`);
    return;
  }

  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host, key: KEY, keyLocation, urlList: liveUrls }),
  });
  console.log(`IndexNow response: HTTP ${res.status}`);
  if (res.status !== 200 && res.status !== 202) {
    console.error(await res.text());
    process.exitCode = 1;
    return;
  }

  for (const url of liveUrls) state.add(url);
  await saveState(state);
  console.log(`Pinged ${liveUrls.length} URL(s).`);
}

main().catch((error) => {
  console.error('IndexNow ping failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
