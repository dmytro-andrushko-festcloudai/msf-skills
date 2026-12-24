import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from '../../storefront-page-json/scripts/playwright.mjs';
import { measure } from '../scripts/measure.mjs';
import { scrollThrough, visit } from '../scripts/visit.mjs';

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

test('the room inside the cells of a centred row is not content', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 800 } });
  const cells = '<div class="cell"><a href="/x" style="display:block;height:200px;background:#321">Tile</a></div>'.repeat(4);
  await page.setContent(`<style>*{margin:0;box-sizing:border-box}.row{width:1300px;margin:0 auto;display:flex}.cell{width:25%;padding:0 15px}</style><header style="height:80px"><a href="/">Shop</a></header><main><section><div class="row">${cells}</div></section></main>`);
  const { x, width } = (await measure(page)).sections[0].content;
  assert.deepEqual([x, width], [85, 1270]);
  await page.close();
});

test('does not wait for a picture that stands far beside the screen', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 800 } });
  await page.goto(new URL('./fixtures/boxed.html', import.meta.url).href);
  await page.evaluate(() => {
    const strip = document.createElement('div');
    strip.style.cssText = 'overflow-x:auto;height:100px;display:flex';
    strip.innerHTML = '<i style="flex:0 0 9000px"></i><img loading="lazy" width="50" height="50">';
    document.body.append(strip);
    Object.defineProperty(strip.lastChild, 'complete', { value: false });
  });
  const start = Date.now();
  await scrollThrough(page);
  assert.ok(Date.now() - start < 5000, `${Date.now() - start} ms`);
  await page.close();
});

test('a button whose outline is an inner shadow is a button', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 800 } });
  await page.setContent('<header style="height:80px"><a href="/">Shop</a></header><main><section style="height:300px"><a href="/faq" style="display:inline-block;padding:20px;box-shadow:rgb(10, 20, 30) 0 0 0 2px inset">All questions</a></section></main>');
  assert.deepEqual((await measure(page)).buttons.map((b) => [b.text, b.border]), [['All questions', '2px rgb(10, 20, 30)']]);
  await page.close();
});
