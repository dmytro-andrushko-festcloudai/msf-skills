import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium } from '../../storefront-page-json/scripts/playwright.mjs';
import { layoutOf, measure } from '../scripts/measure.mjs';
import { takeWindows } from '../scripts/popups.mjs';

const REPO = process.env.STOREFRONT_REPO;
let browser;
let layout;
const views = {};
const windows = {};

before(async () => {
  browser = await chromium.launch({ channel: 'chrome' });
  await Promise.all([390, 768, 1440, 2560].map(async (width) => {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(new URL('./fixtures/landing.html', import.meta.url).href);
    windows[width] = await takeWindows(page);
    views[width] = await measure(page);
    await page.close();
  }));
  layout = layoutOf(views);
});
after(() => browser.close());

const section = (kind) => layout.sections.find((s) => s.kind === kind);

test('finds a header that is only a div', () => {
  assert.equal(layout.header.height, 80);
  assert.deepEqual(layout.header.items.map((i) => i.anchor), ['center', 'center', 'center', 'center']);
  assert.deepEqual(layout.header.items.map((i) => i.text), ['Brand', 'Plans', 'Docs', 'Blog']);
});

test('says what each section is and which of our blocks takes its place', () => {
  assert.deepEqual(layout.sections.map((s) => s.kind), ['hero', 'logos', 'cards', 'stats', 'split', 'products', 'faq', 'form', 'text', 'footer']);
  assert.equal(section('hero').use, 'Section: Text, Button');
  assert.match(section('products').use, /ProductList.*carousel/);
  assert.match(section('faq').use, /Accordion/);
  assert.match(section('form').use, /Form/);
});

test('a cookie notice that is a part of the page is known too', () => {
  assert.deepEqual(windows[1440].map((w) => w.kind), ['cookies']);
});

test('names what no block or custom CSS can do', () => {
  assert.deepEqual(section('text').missing, ['table']);
  assert.deepEqual(section('split').missing, ['filter']);
  assert.deepEqual(section('cards').missing, []);
});

test('writes custom CSS for what the blocks have no field for', () => {
  assert.equal(section('hero').css, 'background-image: linear-gradient(90deg, rgb(10, 20, 30) 0%, rgb(60, 70, 80) 100%);');
  const card = views[1440].grids.find((g) => layout.sections[g.section].kind === 'cards').card;
  assert.equal(card.radius, 16);
  assert.match(card.css, /box-shadow: rgba\(0, 0, 0, 0\.1\) 0px 2px 8px 0px;/);
  const button = views[1440].buttons.find((b) => b.text === 'Start free');
  assert.match(button.css, /box-shadow/);
  assert.match(button.css, /&:hover \{ background-color: rgb\(0, 136, 85\); transform: translateY\(-2px\); \}/);
  assert.match(views[1440].images.find((i) => i.alt === 'Room').css, /transform: rotate\(3deg\);/);
});

test('gives every colour in a form our fields accept', () => {
  for (const text of views[1440].texts) assert.match(text.color, /^rgba?\(/);
});

test('all the custom CSS it writes passes the real rules', { skip: !REPO }, () => {
  const css = [...layout.sections, ...views[1440].buttons, ...views[1440].images, ...views[1440].grids.map((g) => g.card)].map((e) => e.css).filter(Boolean);
  assert.ok(css.length >= 4);
  const file = join(mkdtempSync(join(tmpdir(), 'css-')), 'check.mts');
  writeFileSync(file, `import { parseCustomCss } from ${JSON.stringify(join(REPO, 'poc/packages/block-schema/src/custom-css.ts'))};\nconst bad = ${JSON.stringify(css)}.flatMap((c) => parseCustomCss(c).issues.map((i) => i.message + ' in ' + c));\nconsole.log(bad.join('\\n'));`);
  const done = spawnSync(join(REPO, 'poc/node_modules/.bin/tsx'), [file], { encoding: 'utf8' });
  assert.equal(done.status, 0, done.stderr);
  assert.equal(done.stdout.trim(), '');
});

test('offers only blocks the site has', { skip: !REPO }, () => {
  const file = join(mkdtempSync(join(tmpdir(), 'blocks-')), 'check.mts');
  writeFileSync(file, `import { kindOf } from ${JSON.stringify(new URL('../scripts/kinds.mjs', import.meta.url).pathname)};\nimport * as schema from ${JSON.stringify(join(REPO, 'poc/packages/block-schema/src/index.ts'))};\nconst used = new Set(${JSON.stringify(layout.sections.flatMap((s) => s.blocks))});\nconsole.log([...used, 'Section', 'Carousel'].filter((type) => !Object.values(schema).some((v) => v && typeof v === 'object' && Object.hasOwn(v, type) && v[type]?.schema)).join(' '));`);
  const done = spawnSync(join(REPO, 'poc/node_modules/.bin/tsx'), [file], { encoding: 'utf8' });
  assert.equal(done.status, 0, done.stderr);
  assert.equal(done.stdout.trim(), '');
});
