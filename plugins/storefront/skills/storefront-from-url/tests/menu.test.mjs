import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from '../../storefront-page-json/scripts/playwright.mjs';
import { differences } from '../scripts/differences.mjs';
import { layoutOf, measure } from '../scripts/measure.mjs';

const PARTS = ['Cancelling a booking', 'Payment', 'Personal data'];
const menu = (style = '', words = PARTS) => `<nav style="width:240px;${style}">${words.map((w) => `<a href="#x" style="display:block">${w}</a>`).join('')}</nav>`;
const parts = PARTS.map((w) => `<h2>${w}</h2><p style="height:300px">Text about it</p>`).join('');
const page = (inside) => `<style>*{margin:0} body{font:16px/24px Verdana} section{padding:40px 120px} h2{font-size:32px;line-height:40px}</style><header style="height:80px"><a href="/a">Shop</a></header><main>${inside}</main><footer>© Small shop ${PARTS.join(' ')}</footer>`;
const beside = (nav) => page(`<section><div style="display:flex;gap:24px;align-items:flex-start">${nav}<div>${parts}</div></div></section>`);

let browser;
before(async () => { browser = await chromium.launch({ channel: 'chrome' }); });
after(() => browser.close());
const view = async (html, width = 1440) => {
  const tab = await browser.newPage({ viewport: { width, height: 900 } });
  await tab.setContent(html);
  const result = await measure(tab);
  await tab.close();
  return result;
};
const layout = async (html) => { const one = await view(html); return layoutOf({ 1440: one, 2560: one }); };
const whole = async (html) => ({ views: { 1440: await view(html) }, popups: [], headerStates: {} });

test('finds a menu of the parts of a page beside them, and that it stays on the screen', async () => {
  const found = await layout(beside(menu('position:sticky;top:120px;')));
  assert.deepEqual(found.pageMenu, { items: PARTS, section: 0, sticky: true });
  assert.match(found.sections[0].use, /page menu/);
  assert.equal((await layout(beside(menu()))).pageMenu.sticky, false);
});

test('finds it in a section of its own above the parts', async () => {
  const found = await layout(page(`<section>${menu('display:flex;gap:20px;')}</section><section>${parts}</section>`));
  assert.deepEqual(found.pageMenu, { items: PARTS, section: 0, sticky: false });
});

test('takes neither a page without it nor the menu of the footer for one', async () => {
  assert.equal((await layout(page(`<section>${parts}</section>`))).pageMenu, null);
  assert.equal((await layout(page(`<section>${menu('', ['Shop', 'About', 'Payment'])}${parts}</section>`))).pageMenu, null);
  const footer = page(`<section>${parts}</section>`).replace('© Small shop', `© ${menu()}`);
  assert.equal((await layout(footer)).pageMenu, null);
});

test('names a missing menu once, not as separate texts', async () => {
  const { list } = differences(await whole(beside(menu())), await whole(page(`<section>${parts}</section>`)));
  const found = list.filter((d) => d.what.startsWith('page menu'));
  assert.equal(found.length, 1);
  assert.match(found[0].what, /Cancelling a booking, Payment, Personal data/);
  assert.deepEqual(list.filter((d) => PARTS.some((w) => d.what === `text "${w}"`)), []);
  assert.deepEqual(differences(await whole(beside(menu())), await whole(beside(menu()))).list, []);
});
