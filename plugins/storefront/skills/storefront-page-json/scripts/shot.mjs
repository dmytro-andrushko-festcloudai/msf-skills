// Screenshots the draft preview of a page. Without widths: desktop and phone.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from './playwright.mjs';

const [site, slug = 'home', out = '.', wanted] = process.argv.slice(2);
const WIDTHS = wanted ? wanted.split(',').map((width) => [`page-${width}`, Number(width)]) : [['desktop', 1440], ['mobile', 390]];
if (!site) throw new Error('Usage: shot.mjs <site> [slug] [out-dir] [390,768,1440,2560]');
const BASE = process.env.STOREFRONT_URL ?? 'http://localhost:3100';
const host = new URL(BASE).hostname;
if (!['localhost', '127.0.0.1', '[::1]'].includes(host) && !host.endsWith('.localhost')) throw new Error(`Only a local dev server is allowed, not ${host}`);

let token;
const call = async (path, body) => {
  const response = await fetch(BASE + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body && JSON.stringify(body),
  });
  const json = await response.json();
  if (!response.ok) throw new Error(`${path}: ${JSON.stringify(json)}`);
  return json;
};
({ token } = await call('/api/dev-token', { userId: process.env.STOREFRONT_USER ?? 'user-b' }));
const store = (await call('/api/stores')).stores.find((s) => [s.id, s.name, s.subdomain].includes(site));
if (!store) throw new Error(`No site "${site}"`);
const { url } = await call('/api/preview-links', { scope: 'preview', slug, storeId: store.id });

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
for (const [name, width] of WIDTHS) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  await page.goto(new URL(url, BASE).href, { waitUntil: 'networkidle' });
  if (await page.locator('[role=dialog]').first().waitFor({ timeout: 1500 }).then(() => true, () => false)) {
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(out, `popup-${width}.png`) });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
  }
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += 600) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(80);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(500);
  const target = join(out, `${name}.png`);
  await page.screenshot({ path: target, fullPage: true });
  const wide = await page.evaluate((limit) => [...document.querySelectorAll('body *')]
    .filter((e) => e.getBoundingClientRect().right > limit + 2 && !e.closest('[class*=carousel],[class*=track]'))
    .slice(0, 8)
    .map((e) => `${e.tagName} ${e.id || e.className.toString().slice(0, 40)}`), width);
  console.log(target, wide.length ? `wider than ${width}px: ${wide.join(', ')}` : 'fits the width');
  await page.close();
}
await browser.close();
