import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareArgs } from '../scripts/compare-args.mjs';
import { pictureNames } from '../scripts/picture-names.mjs';
import { pool } from '../scripts/pool.mjs';

test('runs no more than the limit at once and keeps the order of the results', async () => {
  let running = 0;
  let most = 0;
  const results = await pool([30, 10, 20, 1, 5], 2, async (wait) => {
    most = Math.max(most, (running += 1));
    await new Promise((done) => setTimeout(done, wait));
    running -= 1;
    return wait * 2;
  });
  assert.equal(most, 2);
  assert.deepEqual(results, [60, 20, 40, 2, 10]);
});

test('one page is compared at all four widths', () => {
  assert.deepEqual(compareArgs(['ref/01-home', 'shop', 'home', 'cmp/home']), { site: 'shop', jobs: [{ from: 'ref/01-home', slug: 'home', out: 'cmp/home' }], widths: [390, 768, 1440, 2560] });
});

test('many pages are compared in one run, each into its own folder', () => {
  const { jobs, widths } = compareArgs(['--all', 'shop', 'cmp', 'ref/01-home=home', 'ref/04-about=about', '--widths', '1440,390']);
  assert.deepEqual(jobs, [{ from: 'ref/01-home', slug: 'home', out: 'cmp/home' }, { from: 'ref/04-about', slug: 'about', out: 'cmp/about' }]);
  assert.deepEqual(widths, [390, 1440]);
});

test('refuses widths it cannot measure and lists of pages it cannot read', () => {
  assert.throws(() => compareArgs(['ref', 'shop', 'home', 'out', '--widths', '390']), /1440/);
  assert.throws(() => compareArgs(['ref', 'shop', 'home', 'out', '--widths', '1440,1000']), /390, 768, 1440, 2560/);
  assert.throws(() => compareArgs(['--all', 'shop', 'cmp', 'ref/01-home']), /Usage: compare\.mjs/);
  assert.throws(() => compareArgs(['--all', 'shop', 'cmp', 'a=home', 'b=home']), /twice/);
  assert.throws(() => compareArgs(['ref/01-home']), /Usage: compare\.mjs/);
});

test('pictures whose short names differ only in case do not overwrite each other', () => {
  const names = pictureNames(['Nabori_2bbfaf0e71.webp', 'nabori_4fa3796abb.svg', 'team_photo_09a6d762b8.png']);
  assert.deepEqual(names, ['Nabori_2bbfaf0e71_webp', 'nabori_4fa3796abb_svg', 'team_photo']);
});
