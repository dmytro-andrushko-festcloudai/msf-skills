import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from '../../storefront-page-json/scripts/playwright.mjs';
import { layoutOf, measure } from '../scripts/measure.mjs';
import { scrollThrough } from '../scripts/visit.mjs';

let browser;
let layout;
const views = {};

before(async () => {
  browser = await chromium.launch({ channel: 'chrome' });
  await Promise.all([1440, 2560].map(async (width) => {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(new URL('./fixtures/slider.html', import.meta.url).href);
    views[width] = await measure(page);
  }));
  layout = layoutOf(views);
});
after(() => browser.close());

test('a line above the header does not take the place of the hero', () => {
  assert.deepEqual(layout.sections.map((s) => s.kind), ['announcement', 'hero', 'text', 'footer']);
});

test('names a section after the slide on the screen and counts the slides', () => {
  const hero = layout.sections[1];
  assert.equal(hero.title, 'New harvest');
  assert.equal(hero.slides, 3);
  assert.match(hero.use, /Carousel/);
});

test('leaves out words that only a screen reader gets', () => {
  assert.equal(layout.sections[2].title, 'Our roastery');
  assert.ok(!views[1440].texts.some((t) => t.text === 'Regular note'));
});

test('keeps sections apart when one climbs half way over the other', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.setContent(`<style>*{margin:0} .half{display:flex}</style><header style="height:80px"><a href="/">Shop</a><a href="/a">About</a></header>
    <main><div><section style="height:700px"><h1>Big start</h1></section>
    <section style="height:900px;margin-top:-340px;padding-top:340px"><h2>Our story</h2></section>
    <section style="height:600px"><h2>Our goal</h2></section></div></main>`);
  assert.deepEqual((await measure(page)).sections.map((s) => s.title), ['Big start', 'Our story', 'Our goal']);
  await page.close();
});

test('waits for a slow picture before it takes the shot', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.route('http://slow.test/**', async (route) => {
    await new Promise((done) => setTimeout(done, 1500));
    await route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50"/>' });
  });
  await page.setContent('<div style="height: 3000px"></div><img loading="lazy" width="50" height="50" src="http://slow.test/a.svg">');
  await scrollThrough(page);
  assert.equal(await page.evaluate(() => document.images[0].naturalWidth), 50);
  await page.close();
});

test('sums of money are products only when there is something to open, and a low banner is still a hero', async () => {
  const kinds = [];
  for (const width of [1440, 2560]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.setContent(`<style>*{margin:0} .row{display:flex} .row div{flex:1;height:200px}</style><header style="height:80px"><a href="/">Shop</a><a href="/a">About</a></header>
      <main><section style="height:260px;background-image:url(/a.png)"><h1 style="font-size:60px">Contacts</h1></section>
      <section><h2>Start with us</h2><div class="row"><div>Abroad: $180</div><div>At home: $50</div><div>Fee: $20</div></div></section>
      <section><h2>Ask</h2><form><input name="a"><input name="b"><textarea></textarea><label><input type="radio">up to 100 €</label> <label><input type="radio">up to 200 €</label> <label><input type="radio">over 200 €</label></form></section>
      <section><h2>Buy</h2><div class="row"><div><a href="/1">Mug</a> <b>$1</b></div><div><a href="/2">Cap</a> <b>$2</b></div><div><a href="/3">Pen</a> <b>$3</b></div></div></section></main>`);
    kinds.push(await measure(page));
    await page.close();
  }
  assert.deepEqual(layoutOf({ 1440: kinds[0], 2560: kinds[1] }).sections.map((s) => s.kind), ['hero', 'cards', 'form', 'products']);
});
