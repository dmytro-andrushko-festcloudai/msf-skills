import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from '../../storefront-page-json/scripts/playwright.mjs';
import { differences } from '../scripts/differences.mjs';
import { measure } from '../scripts/measure.mjs';

const PAGE = `<style>*{margin:0;box-sizing:border-box} body{font:16px/24px Verdana} header{display:flex;gap:40px;height:80px;padding:28px 40px} section{padding:40px 120px} h1{font-size:60px;line-height:64px;width:700px} h2{font-size:32px;line-height:40px} .row{display:grid;grid-template-columns:repeat(3,1fr);gap:24px;padding-top:20px} .row>*{height:200px} img{width:300px;height:200px} .go{display:inline-block;padding:12px 30px;background:#060;color:#fff;border-radius:8px} footer{padding:40px}</style>
<header><a href="/a">Shop</a><a href="/b">About</a></header>
<main><section style="background:#300;color:#fff"><h1>Cherry liqueur</h1><p>Made in the old town</p><a class="go" href="/go">Order</a></section>
<section><h2>Our places</h2><div class="row"><div>Lviv</div><div>Kyiv</div><div>Odesa</div></div></section>
<section><h2>Gallery</h2><img alt="" src="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'/>"></section>
<section><h2>Best sellers</h2><div class="row"><div><a href="/1">Mug</a> <b>$1</b></div><div><a href="/2">Cap</a> <b>$2</b></div><div><a href="/3">Pen</a> <b>$3</b></div></div></section></main>
<footer>© Small shop</footer>`;

let browser;
let usual;
const look = async (html) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.setContent(html);
  const view = await measure(page);
  await page.close();
  return { views: { 1440: view }, popups: [], headerStates: { behaviour: { headerScroll: 'static', overFirstSection: false } } };
};
const changed = async (...pairs) => {
  let html = PAGE;
  for (const [from, to] of pairs) {
    assert.ok(html.includes(from), from);
    html = html.replace(from, to);
  }
  return differences(usual, await look(html)).list.map((d) => `${d.where} | ${d.what} | ${d.reference} -> ${d.ours}`);
};
before(async () => {
  browser = await chromium.launch({ channel: 'chrome' });
  usual = await look(PAGE);
});
after(() => browser.close());

test('the same page has no differences', () => {
  const { list, checks } = differences(usual, usual);
  assert.deepEqual(list, []);
  assert.ok(checks > 40);
});

test('names a menu that moved and a part that is not there', async () => {
  assert.deepEqual(await changed(['header{display:flex;gap:40px', 'header{display:flex;gap:90px']), ['header | "About" from the left | 121 -> 171']);
  assert.deepEqual(await changed(['<a href="/b">About</a>', '']), ['header | "About" | there -> missing']);
});

test('names one more line in a title even when its size is the same', async () => {
  assert.ok((await changed(['width:700px', 'width:320px'])).includes('Cherry liqueur | lines of "Cherry liqueur" | 1 -> 2'));
});

test('names a missing picture, a missing text and a text of ours only', async () => {
  assert.ok((await changed([/<img[^>]*svg'\/>">/.exec(PAGE)[0], ''])).includes('Gallery | pictures | 1 -> 0'));
  assert.ok((await changed(['Made in the old town', 'Something else'])).includes('Cherry liqueur | text "Made in the old town" | there -> missing'));
  assert.ok((await changed(['Made in the old town', 'Something else'])).includes('Cherry liqueur | text "Something else" | nothing -> there'));
});

test('names columns, a background, a button and a missing section', async () => {
  assert.ok((await changed(['repeat(3,1fr)', 'repeat(2,1fr)'])).includes('Our places | columns | 3 -> 2'));
  assert.ok((await changed(['background:#300', 'background:#003'])).includes('Cherry liqueur | background | rgb(51, 0, 0) -> rgb(0, 0, 51)'));
  assert.ok((await changed(['padding:12px 30px', 'padding:12px 60px'])).includes('Cherry liqueur | width of the button "Order" | 106 -> 166'));
  assert.ok((await changed([/<section><h2>Gallery.*?<\/section>/s.exec(PAGE)[0], ''])).includes('Gallery | section | there -> missing'));
});

test('does not compare the products themselves', async () => {
  assert.deepEqual(await changed(['Mug', 'Tea'], ['$2', '$700']), []);
});

test('does not compare products that stand in a slider without a grid', async () => {
  const card = (name, i) => `<div style="width:${200 + i * 20}px"><img alt="" src="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'/>"><a href="/${i}">${name} ${i}</a> <b>$${i}</b></div>`;
  const slider = (name) => PAGE.replace(/<section><h2>Best sellers.*?<\/section>/s, () => `<section><h2>Best sellers</h2><div style="display:flex">${[1, 2, 3].map((i) => card(name, i)).join('')}</div></section>`);
  assert.deepEqual(differences(await look(slider('Mug')), await look(slider('Cap'))).list, []);
});

test('the colour of the page may be on a wrapper instead of the body', async () => {
  const wrapped = PAGE.replace('<header', '<div style="background:#eee"><header').concat('</div>');
  assert.deepEqual(differences(await look(PAGE.replace('body{', 'body{background:#eee;')), await look(wrapped)).list, []);
});

test('the last sections are a pair whatever is written there', async () => {
  const found = await changed(['© Small shop', 'Terms and privacy']);
  assert.ok(found.every((d) => !d.includes('| section |')), found.join('; '));
});

test('room inside the cells of a row counts as a gap', async () => {
  const cells = (style, gap) => PAGE.replace('gap:24px', `gap:${gap}`).replace(/<div>(Lviv|Kyiv|Odesa)<\/div>/g, `<div style="${style}">$1</div>`);
  const found = differences(await look(cells('padding:0 12px', '0px')), await look(cells('', '24px'))).list.filter((d) => d.where === 'Our places').map((d) => d.what);
  assert.ok(!found.includes('gap between columns'), found.join(', '));
});

test('compares the way the header moves and the size of a window', () => {
  const popup = (width) => ({ kind: 'site', backdrop: 'rgba(0, 0, 0, 0.5)', blur: 0, closeButton: false, views: { 1440: { width, height: 400, radius: 20, picture: null } } });
  const ours = { ...usual, popups: [popup(480)], headerStates: { behaviour: { headerScroll: 'autoHide', overFirstSection: false } } };
  assert.deepEqual(differences({ ...usual, popups: [popup(900)] }, ours).list.map((d) => `${d.where} | ${d.what}`), ['header | when scrolling', 'window | width']);
});

test('the serious differences come first', async () => {
  const list = await changed(['gap:24px', 'gap:30px'], ['Made in the old town', '']);
  assert.match(list[0], /missing/);
});

test('looks at our site only on this computer', () => {
  const run = spawnSync('node', [fileURLToPath(new URL('../scripts/compare.mjs', import.meta.url)), 'ref', 'site', 'home', 'out'], { env: { ...process.env, STOREFRONT_URL: 'https://example.com' }, encoding: 'utf8' });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /Only a local dev server/);
});

test('the same words written in two blocks are not a difference', async () => {
  assert.deepEqual(await changed(['<footer>© Small shop</footer>', '<footer><p>© Small</p><p>shop</p></footer>']), []);
});

const FAQ = (groups) => `<style>*{margin:0} body{font:16px/24px Verdana} section{padding:40px 120px} .column{display:flex;flex-direction:column;align-items:flex-start;width:900px} .column>*{align-self:stretch} .column>.hug{align-self:auto} button{display:flex;justify-content:space-between;width:100%;border:0;background:none;font:inherit}</style>
<main><section><h2>Questions</h2><div class="column">${groups}</div></section></main><footer>© Small shop</footer>`;
const group = (look, ...questions) => `<div class="${look}">${questions.map((q) => `<div><h3><button aria-expanded="false">${q}<span>+</span></button></h3></div>`).join('')}</div>`;
const LONG = 'What do I do when the address of the delivery was wrong in my order?';
const narrow = async (reference, ours) => differences(await look(reference), await look(ours)).list.filter((d) => d.what === 'width of the narrowest question');

test('names a group of questions that is only as wide as its longest question', async () => {
  const [found, ...more] = await narrow(FAQ(group('', LONG) + group('', 'How old?', 'Where is it?')), FAQ(group('', LONG) + group('hug', 'How old?', 'Where is it?')));
  assert.equal(more.length, 0);
  assert.equal(found.reference, 900);
  assert.ok(found.ours < 300, `${found.ours}`);
});

test('finds a narrow group when the questions of the reference cannot be told', async () => {
  const plain = FAQ(`<div><p>${LONG}</p></div><div><p>How old?</p></div>`);
  assert.equal((await narrow(plain, FAQ(group('', LONG) + group('hug', 'How old?')))).length, 1);
  assert.deepEqual(await narrow(plain, FAQ(group('', LONG) + group('', 'How old?'))), []);
});

test('takes the row of a question, not its sign, and reads a reference measured before', async () => {
  const sign = FAQ([LONG, 'How old?'].map((q) => `<div style="display:flex;justify-content:space-between"><h3>${q}</h3><h3><button style="width:20px" aria-expanded="false">+</button></h3></div>`).join(''));
  const ours = FAQ(group('', LONG, 'How old?'));
  assert.deepEqual(await narrow(sign, ours), []);
  const old = await look(ours);
  delete old.views[1440].questions;
  assert.deepEqual(differences(old, await look(ours)).list, []);
});
