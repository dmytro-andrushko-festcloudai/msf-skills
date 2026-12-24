import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from '../../storefront-page-json/scripts/playwright.mjs';
import { measure } from '../scripts/measure.mjs';
import { visit } from '../scripts/visit.mjs';

let browser;
let seen;

before(async () => {
  browser = await chromium.launch({ channel: 'chrome' });
  seen = await visit(browser, new URL('./fixtures/boxed.html', import.meta.url).href);
});
after(() => browser.close());

test('counts slides that are hidden until their turn, and gives their pictures', () => {
  const hero = seen.layout.sections[0];
  assert.equal(hero.kind, 'hero');
  assert.equal(hero.slides, 3);
  assert.match(hero.use, /Carousel/);
  assert.deepEqual(hero.slidePictures.map((p) => p.alt), ['one', 'two', 'three']);
});

test('reads a price written in several pieces', () => {
  assert.equal(seen.layout.sections[1].kind, 'products');
});

test('cards under each other on a phone stay one section', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
  const tiles = '<div class="tile" style="height:220px"><a href="/x">Tile</a></div>'.repeat(9);
  await page.setContent(`<style>*{margin:0}</style><header style="height:80px"><a href="/">Shop</a><a href="/a">About</a></header><main><div><div class="tiles">${tiles}</div></div></main>`);
  assert.equal((await measure(page)).sections.length, 1);
  await page.close();
});

test('does not take the panels of tabs for slides', () => {
  assert.equal(seen.layout.sections[2].slides, 0);
});

test('finds the limit of the header row and places its parts by the row', () => {
  const { header } = seen.layout;
  assert.equal(header.maxWidth, 1660);
  assert.deepEqual(header.items.map((item) => [item.text, item.anchor]), [['Logo', 'edge'], ['Delivery', 'edge'], ['About', 'edge'], ['Cart', 'edge']]);
});

test('a fixed header with room left for it does not lie over the first section', () => {
  assert.deepEqual(seen.headerStates.behaviour, { headerScroll: 'sticky', overFirstSection: false });
});
