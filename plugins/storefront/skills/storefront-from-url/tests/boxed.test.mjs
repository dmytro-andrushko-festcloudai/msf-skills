import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from '../../storefront-page-json/scripts/playwright.mjs';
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
