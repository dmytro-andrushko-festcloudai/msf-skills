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
