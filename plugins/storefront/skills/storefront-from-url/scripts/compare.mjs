// Measures the draft preview the way the reference was measured and lists what differs.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '../../storefront-page-json/scripts/playwright.mjs';
import { previewUrl } from '../../storefront-page-json/scripts/preview.mjs';
import { differences } from './differences.mjs';
import { visit } from './visit.mjs';

const SHOWN = 15;
const [from, site, slug, out] = process.argv.slice(2);
if (!out) throw new Error('Usage: compare.mjs <ref/01-home> <site> <slug> <out-dir>');
const url = await previewUrl(site, slug);
const reference = JSON.parse(readFileSync(join(from, 'page.json'), 'utf8'));

const browser = await chromium.launch({ channel: 'chrome' });
const ours = await visit(browser, url);
const result = differences(reference, ours);

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'diff.json'), JSON.stringify(result, null, 2));
const inline = (png) => `data:image/png;base64,${png.toString('base64')}`;
await Promise.all(Object.entries(ours.shots).map(async ([name, png]) => {
  writeFileSync(join(out, `${name}.png`), png);
  let original;
  try {
    original = readFileSync(join(from, `${name}.png`));
  } catch {
    return;
  }
  const wide = Math.min(700, Number(name.split('-')[1]));
  const page = await browser.newPage({ viewport: { width: wide * 2 + 30, height: 600 } });
  await page.setContent(`<body style="margin:0;background:#888;display:flex;gap:30px;align-items:flex-start;font:18px sans-serif">${[['Original', original], ['Ours', png]].map(([title, shot]) => `<div><div style="background:#fff;padding:6px">${title}</div><img width="${wide}" src="${inline(shot)}"></div>`).join('')}`, { waitUntil: 'load' });
  await page.screenshot({ path: join(out, `side-${name}.png`), fullPage: true });
  await page.close();
}));
await browser.close();

const show = (value) => (value === true ? 'yes' : value === false ? 'no' : value ?? 'none');
for (const [width, { checks, wrong }] of Object.entries(result.byWidth)) {
  console.log(`${slug}  ${width}px  ${checks - wrong} of ${checks} match`);
  const own = result.list.filter((d) => d.width === Number(width));
  for (const d of own.slice(0, SHOWN)) console.log(`  ${d.where} | ${d.what} | ${show(d.reference)} -> ${show(d.ours)}`);
  if (own.length > SHOWN) console.log(`  and ${own.length - SHOWN} more in ${join(out, 'diff.json')}`);
}
console.log(`${Math.round((1 - result.list.length / result.checks) * 100)}% of ${result.checks} checks match`);
process.exitCode = result.list.length ? 1 : 0;
