import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { chromium } from '../../storefront-page-json/scripts/playwright.mjs';
import { statesDiffer, statesOf } from '../scripts/states.mjs';

const posted = [];
let browser;
let server;
let seen;

before(async () => {
  server = createServer((request, response) => {
    if (request.method !== 'GET') posted.push(request.url);
    response.setHeader('content-type', 'text/html');
    response.end(readFileSync(new URL('./fixtures/states.html', import.meta.url)));
  });
  await new Promise((done) => server.listen(0, done));
  browser = await chromium.launch({ channel: 'chrome' });
  seen = await statesOf(browser, `http://localhost:${server.address().port}/`);
});
after(async () => {
  await browser.close();
  server.close();
});

test('adds one product and measures the number on the cart against the cart itself', () => {
  const { badge, box } = seen.cart;
  assert.deepEqual([box.width, box.height], [45, 45]);
  assert.deepEqual([badge.width, badge.dx, badge.dy], [22, 23, -11]);
  assert.ok(badge.outside > 0.3, `${badge.outside}`);
  assert.equal(seen.shots['cart-filled'].subarray(1, 4).toString(), 'PNG');
});

test('sends only the cart request when it adds to the cart, never an order', () => {
  assert.deepEqual(posted, ['/cart/save-product']);
});

test('records what changes under the pointer', () => {
  assert.match(seen.hover.cart['box-shadow'], /rgb\(255, 255, 255\)/);
  assert.match(seen.hover.card.transform, /matrix/);
  assert.deepEqual(seen.hover.menu, {});
});

test('reports a number inside the cart and a lost glow', () => {
  const ours = structuredClone(seen);
  ours.cart.badge = { ...ours.cart.badge, dx: 12, dy: -12, outside: 0 };
  ours.hover.cart = { opacity: '0.7' };
  const what = statesDiffer(seen, ours).filter((d) => !d.same).map((d) => `${d.where} | ${d.what}`);
  assert.deepEqual(what, ['cart with a product | place of the number', 'cart with a product | part of the number outside the icon', 'under the pointer: cart | box-shadow', 'under the pointer: cart | opacity']);
});

test('keeps the pictures of the header and the footer as files and tells a coloured one from a plain one', () => {
  assert.deepEqual(seen.pictures.map((p) => [p.file, p.zone, p.href, p.width, p.height, p.coloured]), [
    ['header-1-tel', 'header', 'tel:+380', 20, 20, true],
    ['footer-1-instagram', 'footer', 'https://www.instagram.com/shop', 44, 44, true],
    ['footer-2-pay', 'footer', 'https://pay.example/', 120, 24, false],
  ]);
});

test('cuts a picture out of what is behind it', async () => {
  const page = await browser.newPage();
  const corner = await page.evaluate(async (source) => {
    const image = new Image();
    image.src = source;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    canvas.getContext('2d').drawImage(image, 0, 0);
    return canvas.getContext('2d').getImageData(0, 0, 1, 1).data[3];
  }, `data:image/png;base64,${seen.shots['header-1-tel'].toString('base64')}`);
  await page.close();
  assert.equal(corner, 0);
});

test('reports a coloured picture that lost its colour or is gone, and leaves links inside the site alone', () => {
  const ours = structuredClone(seen);
  ours.pictures = [{ ...ours.pictures[1], coloured: false }];
  assert.deepEqual(statesDiffer(seen, ours).filter((d) => !d.same).map((d) => `${d.where} | ${d.what} | ${d.ours}`), ['footer: instagram | picture in colour | no', 'footer: pay | picture that opens the same address | missing']);
});

test('says when our cart shows no number at all', () => {
  const ours = structuredClone(seen);
  ours.cart.badge = null;
  assert.ok(statesDiffer(seen, ours).some((d) => d.what === 'number on the cart' && !d.same));
});
