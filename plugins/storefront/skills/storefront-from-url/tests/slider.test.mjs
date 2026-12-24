import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from '../../storefront-page-json/scripts/playwright.mjs';
import { layoutOf, measure } from '../scripts/measure.mjs';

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
