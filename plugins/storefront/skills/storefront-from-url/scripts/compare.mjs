// Measures the draft preview the way the reference was measured and lists what differs.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '../../storefront-page-json/scripts/playwright.mjs';
import { previewUrl } from '../../storefront-page-json/scripts/preview.mjs';
import { compareArgs } from './compare-args.mjs';
import { differences } from './differences.mjs';
import { pool } from './pool.mjs';
import { OUR_CART, statesDiffer, statesOf } from './states.mjs';
import { visit } from './visit.mjs';

const SHOWN = 15;
// Each page opens three tabs at once, and the dev server compiles them.
const PAGES_AT_ONCE = 3;
const { site, jobs, widths } = compareArgs(process.argv.slice(2));
for (const job of jobs) job.url = await previewUrl(site, job.slug);

const browser = await chromium.launch({ channel: 'chrome' });
const inline = (png) => `data:image/png;base64,${png.toString('base64')}`;
const show = (value) => (value === true ? 'yes' : value === false ? 'no' : value ?? 'none');

async function compare({ from, slug, url, out }) {
  const reference = JSON.parse(readFileSync(join(from, 'page.json'), 'utf8'));
  const ours = await visit(browser, url, { widths });
  const result = differences(reference, ours);
  if (reference.states && result.byWidth[1440]) {
    const { shots, ...states } = await statesOf(browser, url, { stored: OUR_CART });
    Object.assign(ours.shots, shots);
    for (const { same, ...found } of statesDiffer(reference.states, states)) {
      result.checks += 1;
      result.byWidth[1440].checks += 1;
      if (same) continue;
      result.byWidth[1440].wrong += 1;
      // A person sees these at once, so they are listed before the measurements.
      result.list.unshift({ width: 1440, ...found, weight: 100 });
    }
  }

  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'diff.json'), JSON.stringify(result, null, 2));
  await Promise.all(Object.entries(ours.shots).map(async ([name, png]) => {
    writeFileSync(join(out, `${name}.png`), png);
    let original;
    try {
      original = readFileSync(join(from, `${name}.png`));
    } catch {
      return;
    }
    const wide = Math.min(700, Number(name.split('-')[1]) || original.readUInt32BE(16));
    const page = await browser.newPage({ viewport: { width: wide * 2 + 30, height: 600 } });
    await page.setContent(`<body style="margin:0;background:#888;display:flex;gap:30px;align-items:flex-start;font:18px sans-serif">${[['Original', original], ['Ours', png]].map(([title, shot]) => `<div><div style="background:#fff;padding:6px">${title}</div><img width="${wide}" src="${inline(shot)}"></div>`).join('')}`, { waitUntil: 'load' });
    await page.screenshot({ path: join(out, `side-${name}.png`), fullPage: true });
    await page.close();
  }));

  const lines = [];
  for (const [width, { checks, wrong }] of Object.entries(result.byWidth)) {
    lines.push(`${slug}  ${width}px  ${checks - wrong} of ${checks} match`);
    const own = result.list.filter((d) => d.width === Number(width));
    for (const d of own.slice(0, SHOWN)) lines.push(`  ${d.where} | ${d.what} | ${show(d.reference)} -> ${show(d.ours)}`);
    if (own.length > SHOWN) lines.push(`  and ${own.length - SHOWN} more in ${join(out, 'diff.json')}`);
  }
  lines.push(`${slug}  ${Math.round((1 - result.list.length / result.checks) * 100)}% of ${result.checks} checks match`);
  return { lines, differs: result.list.length > 0 };
}

const done = await pool(jobs, PAGES_AT_ONCE, async (job) => {
  try {
    return await compare(job);
  } catch (error) {
    return { lines: [`${job.slug}: ${error.message.split('\n')[0]}`], differs: true };
  }
});
await browser.close();
for (const { lines } of done) console.log(lines.join('\n'));
process.exitCode = done.some((d) => d.differs) ? 1 : 0;
