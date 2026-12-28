// What a page shows only after a visitor does something: the number on the cart and the look under the pointer.
// One product is added to the cart in a tab of its own. From that click on the page is not left, and only the shop's
// own cart and product requests are sent: never an order, a payment or anything to another host.

import { takeWindows } from './popups.mjs';

const WIDTH = 1440;
const PROPERTIES = ['box-shadow', 'opacity', 'background-color', 'color', 'transform', 'text-decoration-line', 'filter'];

function partOfTheCart(request, from) {
  if (request.isNavigationRequest()) return false;
  if (request.method() === 'GET') return true;
  const to = new URL(request.url());
  return to.origin === from && /cart|basket|prod/i.test(to.pathname) && !/order|checkout|pay|purchase/i.test(to.pathname);
}

/** Runs inside the page: marks the cart of the header, the first add-to-cart button, its card and a menu link. */
function mark() {
  const CART = /cart|basket|кошик|корзин/i;
  const ADD = /add.{0,12}(cart|basket)|add-?prod|card-?basket|buy|до кошика|в кошик|в корзину|купити|купить/i;
  const visible = (e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  };
  const named = (e) => ['class', 'id', 'href', 'aria-label', 'title', 'alt'].map((a) => e.getAttribute(a) ?? '').join(' ');
  const all = [...document.querySelectorAll('body *')].filter(visible);
  const inHeader = (e) => e.getBoundingClientRect().top + scrollY < 160;
  const small = (e) => {
    const r = e.getBoundingClientRect();
    return r.width >= 16 && r.width <= 140 && r.height >= 16 && r.height <= 120;
  };
  const put = (name, e) => e?.setAttribute('data-state', name);
  const adds = (e) => ADD.test(named(e)) || (e.matches('button, a, [role=button]') && ADD.test(e.textContent.trim()));
  // The first found is the outermost one, which holds both the picture and the number.
  const cart = all.find((e) => inHeader(e) && small(e) && CART.test(named(e)) && !adds(e));
  put('cart', cart);
  const add = all.find((e) => small(e) && adds(e) && e !== cart && !cart?.contains(e));
  put('add', add);
  for (let up = add?.parentElement; up && up !== document.body; up = up.parentElement) {
    const r = up.getBoundingClientRect();
    if (r.width >= 120 && r.height >= 150) {
      if (r.width <= 500) put('card', up);
      break;
    }
  }
  put('menu', all.find((e) => e.matches('a') && inHeader(e) && e !== cart && !cart?.contains(e) && e.textContent.trim().length > 2));
}

/** Runs inside the page: marks the small pictures of the header and the footer, whether drawn as a picture or as a background. */
function markPictures() {
  const zones = {
    header: [...document.querySelectorAll('header, [class*=header], [id*=header], nav')].find((e) => e.getBoundingClientRect().top < 160 && e.getBoundingClientRect().height > 20 && e.checkVisibility()),
    footer: [...document.querySelectorAll('footer')].pop() ?? [...document.querySelectorAll('[class*=footer], [id*=footer]')].find((e) => e.getBoundingClientRect().height > 40),
  };
  const all = [];
  for (const [zone, root] of Object.entries(zones)) {
    const found = [];
    for (const e of root?.querySelectorAll('*') ?? []) {
      if (found.length === 12) break;
      if (found.some((f) => f.element.contains(e)) || !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      const r = e.getBoundingClientRect();
      if (r.width < 12 || r.width > 320 || r.height < 12 || r.height > 120) continue;
      if (!e.matches('img, svg') && (getComputedStyle(e).backgroundImage === 'none' || e.textContent.trim())) continue;
      const href = e.closest('a')?.href ?? '';
      const { protocol = '', hostname = '' } = href ? new URL(href) : {};
      const outside = /^https?:$/.test(protocol) && hostname !== location.hostname;
      const name = outside ? hostname.replace(/^www\./, '').split('.')[0] : /^(tel|mailto):$/.test(protocol) ? protocol.slice(0, -1) : 'picture';
      found.push({ element: e, file: `${zone}-${found.length + 1}-${name}`, zone, name, href, outside, width: Math.round(r.width), height: Math.round(r.height) });
    }
    all.push(...found);
  }
  all.forEach(({ element }, i) => element.setAttribute('data-picture', String(i + 1)));
  return all.map(({ element, ...one }) => one);
}

/** Cuts one picture out: what is around and behind it is not drawn, so the file fits any background. */
async function cutOut(page, number) {
  const style = await page.addStyleTag({ content: `html, body { background: transparent !important; } body * { visibility: hidden !important; } [data-picture="${number}"], [data-picture="${number}"] * { visibility: visible !important; }` });
  try {
    return await (await page.$(`[data-picture="${number}"]`)).screenshot({ omitBackground: true, timeout: 3000 });
  } catch {
    return null;
  } finally {
    await style.evaluate((e) => e.remove());
  }
}

/** Runs inside the page: whether a good part of a picture has colour in it, not only black, white and grey. */
async function isColoured(source) {
  const image = new Image();
  image.src = source;
  await image.decode();
  const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  let coloured = 0;
  let drawn = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    drawn += 1;
    if (Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) > 60) coloured += 1;
  }
  return drawn > 0 && coloured / drawn > 0.15;
}

/** Runs inside the page: the look of an element and of everything in it. */
function looks(element, properties) {
  return [element, ...element.querySelectorAll('*')].slice(0, 40).map((e) => Object.fromEntries(properties.map((p) => [p, getComputedStyle(e).getPropertyValue(p)])));
}

/** Runs inside the page: the number on the cart, placed against the painted shape of the cart. */
function badgeOf(cart) {
  const painted = (e) => !/^(transparent|rgba\(.*, 0\))$/.test(getComputedStyle(e).backgroundColor);
  const rect = (e) => e.getBoundingClientRect();
  const inside = [cart, ...cart.querySelectorAll('*')];
  const number = [...document.querySelectorAll('body *')].find((e) => /^\d{1,3}\+?$/.test(e.textContent.trim()) && e.children.length === 0 && e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
    && rect(e).width > 2 && Math.abs(rect(e).left + rect(e).width / 2 - rect(cart).right) < 60 && Math.abs(rect(e).top - rect(cart).top) < 60);
  const size = (e) => rect(e).width * rect(e).height;
  const shape = inside.filter((e) => e !== number && painted(e) && !number?.contains(e) && !e.contains(number ?? null) && size(e) >= 200).concat(painted(cart) ? [cart] : []).sort((a, b) => size(b) - size(a))[0] ?? cart;
  const box = rect(shape);
  const whole = { width: Math.round(box.width), height: Math.round(box.height), background: getComputedStyle(shape).backgroundColor };
  const clip = { x: Math.max(0, box.left - 30), y: Math.max(0, box.top - 30), width: box.width + 60, height: box.height + 60 };
  if (!number) return { box: whole, badge: null, clip };
  const n = rect(number);
  const round = parseFloat(getComputedStyle(shape).borderRadius) >= box.width / 2 - 1;
  // The part of the number that sticks out of the icon, counted point by point.
  let out = 0;
  const STEPS = 10;
  for (let i = 0; i < STEPS; i += 1) {
    for (let j = 0; j < STEPS; j += 1) {
      const [x, y] = [n.left + ((i + 0.5) * n.width) / STEPS, n.top + ((j + 0.5) * n.height) / STEPS];
      const within = round ? Math.hypot((x - box.left - box.width / 2) / (box.width / 2), (y - box.top - box.height / 2) / (box.height / 2)) <= 1 : x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
      if (!within) out += 1;
    }
  }
  return {
    box: whole,
    badge: {
      width: Math.round(n.width), height: Math.round(n.height),
      dx: Math.round(n.left + n.width / 2 - box.left - box.width / 2), dy: Math.round(n.top + n.height / 2 - box.top - box.height / 2),
      outside: out / (STEPS * STEPS), background: getComputedStyle(number).backgroundColor, color: getComputedStyle(number).color,
    },
    clip,
  };
}

async function hoverOf(page, name) {
  const target = await page.$(`[data-state="${name}"]`);
  if (!target) return undefined;
  await page.mouse.move(0, 899);
  await page.waitForTimeout(400);
  const before = await target.evaluate(looks, PROPERTIES);
  // A button shown only over its card cannot be hovered until the card is.
  if (!(await target.hover({ timeout: 3000 }).then(() => true, () => false))) return undefined;
  await page.waitForTimeout(600);
  const after = await target.evaluate(looks, PROPERTIES);
  const changes = {};
  after.forEach((part, i) => {
    for (const property of PROPERTIES) if (before[i] && part[property] !== before[i][property]) changes[property] ??= part[property];
  });
  return changes;
}

/** A cart of our shop with one product, as the preview keeps it: it does not sell, so there is nothing to press. */
export const OUR_CART = { 'msf.cart': JSON.stringify([{ productId: 'preview', name: 'Product', price: 100, quantity: 1 }]) };

/**
 * @param stored what to put into the local storage before the page loads, for a shop that does not sell in the preview
 * @returns hover changes by name, the cart with its number (null without a cart) and PNG shots by name
 */
export async function statesOf(browser, url, { stored } = {}) {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: 900 }, deviceScaleFactor: 2 });
  const hover = {};
  const shots = {};
  let cart = null;
  const pictures = [];
  try {
    if (stored) await page.addInitScript((items) => { for (const [key, value] of Object.entries(items)) localStorage.setItem(key, value); }, stored);
    await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    await takeWindows(page);
    for (const [index, one] of (await page.evaluate(markPictures)).entries()) {
      const png = await cutOut(page, index + 1);
      if (!png) continue;
      shots[one.file] = png;
      pictures.push({ ...one, coloured: await page.evaluate(isColoured, `data:image/png;base64,${png.toString('base64')}`) });
    }
    await page.mouse.move(0, 899);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.evaluate(mark);
    for (const name of ['menu', 'card', 'add']) {
      const changes = await hoverOf(page, name);
      if (changes) hover[name] = changes;
    }
    const add = await page.$('[data-state="add"]');
    if (add && !stored) {
      const from = new URL(page.url()).origin;
      await page.route('**/*', (route) => (partOfTheCart(route.request(), from) ? route.continue() : route.abort()));
      await add.click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(3000);
      // Some shops open the cart at once.
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
    }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    const changes = await hoverOf(page, 'cart');
    if (changes) hover.cart = changes;
    const icon = await page.$('[data-state="cart"]');
    if (icon) {
      await page.mouse.move(0, 899);
      await page.waitForTimeout(600);
      const { clip, ...measured } = await icon.evaluate(badgeOf);
      cart = measured;
      shots['cart-filled'] = await page.screenshot({ clip });
      await icon.hover({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(600);
      shots['cart-hover'] = await page.screenshot({ clip });
    }
  } finally {
    await page.close();
  }
  return { hover, cart, pictures, shots };
}

const rgb = (value) => (value?.match(/rgba?\([^)]*\)/)?.[0] ?? '').replace(/\s/g, '');
/** A shadow, a move or a colour is compared by being there and by its colour, not by the last pixel. */
function alike(property, one, two) {
  if (one === undefined || two === undefined) return one === two;
  if (property === 'box-shadow' || property.endsWith('color')) return rgb(one) === rgb(two);
  if (property === 'opacity') return Math.abs(Number(one) - Number(two)) <= 0.15;
  return true;
}

/** @returns {{ where: string, what: string, reference: unknown, ours: unknown, same: boolean }[]} */
export function statesDiffer(reference, ours) {
  const list = [];
  const check = (where, what, one, two, same) => list.push({ where, what, reference: one, ours: two, same });
  const where = 'cart with a product';
  const [a, b] = [reference.cart?.badge, ours.cart?.badge];
  if (a && !b) check(where, 'number on the cart', 'there', 'missing', false);
  if (a && b) {
    check(where, 'place of the number', `${a.dx}, ${a.dy}`, `${b.dx}, ${b.dy}`, Math.abs(a.dx - b.dx) <= 6 && Math.abs(a.dy - b.dy) <= 6);
    check(where, 'part of the number outside the icon', `${Math.round(a.outside * 100)}%`, `${Math.round(b.outside * 100)}%`, Math.abs(a.outside - b.outside) <= 0.2);
    check(where, 'size of the number', a.width, b.width, Math.abs(a.width - b.width) <= 4);
  }
  for (const picture of reference.pictures ?? []) {
    // An address inside the site is another one in ours.
    if (!picture.outside) continue;
    const own = (ours.pictures ?? []).find((o) => o.href.replace(/\/$/, '') === picture.href.replace(/\/$/, ''));
    const at = `${picture.zone}: ${picture.name}`;
    if (!own) check(at, 'picture that opens the same address', 'there', 'missing', false);
    else if (picture.coloured) check(at, 'picture in colour', 'yes', own.coloured ? 'yes' : 'no', own.coloured);
  }
  for (const [name, one] of Object.entries(reference.hover)) {
    const two = ours.hover[name];
    if (!two) continue;
    for (const property of new Set([...Object.keys(one), ...Object.keys(two)])) check(`under the pointer: ${name}`, property, one[property] ?? 'no change', two[property] ?? 'no change', alike(property, one[property], two[property]));
  }
  return list;
}
