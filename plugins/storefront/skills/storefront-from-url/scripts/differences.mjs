// What differs between the measurements of the reference and of our page: each difference has a place, a name and both values.

import { pageMenuOf } from './menu.mjs';

const NEAR = 8;
const HEIGHT = 24;
const PRICE = /(?:[$€£₴¥]\s?\d|\d[\d\s.,]*\s?(?:[$€£₴¥]|грн|uah|usd|eur|zł|pln|kč|руб))/i;
// Punctuation, letter case and the kind of an apostrophe are not a difference in words.
const plain = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const short = (text) => `"${text.length > 40 ? `${text.slice(0, 39)}…` : text}"`;

const numbers = (color) => {
  const [r, g, b, a = 1] = (color ?? '').match(/[\d.]+/g)?.map(Number) ?? [];
  return r === undefined ? null : { r, g, b, a };
};
function sameColor(one, two) {
  const [a, b] = [numbers(one), numbers(two)];
  if (!a || !b) return (a?.a ?? 0) === (b?.a ?? 0);
  return Math.max(Math.abs(a.r - b.r), Math.abs(a.g - b.g), Math.abs(a.b - b.b)) <= 12 && Math.abs(a.a - b.a) <= 0.1;
}
/** A see-through colour as it is seen on the page. */
function onPage(color, page) {
  const [top, under] = [numbers(color), numbers(page) ?? { r: 255, g: 255, b: 255 }];
  if (!top || top.a === 0) return `rgb(${under.r}, ${under.g}, ${under.b})`;
  return `rgb(${['r', 'g', 'b'].map((c) => Math.round(top[c] * top.a + under[c] * (1 - top.a))).join(', ')})`;
}

/** Pairs by the same words first; what is left between two pairs goes by turn. */
function pairSections(reference, ours) {
  const pairs = new Map();
  const taken = new Set();
  reference.forEach((section, i) => {
    const title = plain(section.title);
    const j = title ? ours.findIndex((other, at) => !taken.has(at) && plain(other.title) === title) : -1;
    if (j >= 0) { pairs.set(i, j); taken.add(j); }
  });
  const [last, ownLast] = [reference.length - 1, ours.length - 1];
  if (last >= 0 && ownLast >= 0 && !pairs.has(last) && !taken.has(ownLast)) { pairs.set(last, ownLast); taken.add(ownLast); }
  reference.forEach((section, i) => {
    if (pairs.has(i)) return;
    const before = Math.max(-1, ...[...pairs].filter(([r]) => r < i).map(([, o]) => o));
    const after = Math.min(ours.length, ...[...pairs].filter(([r]) => r > i).map(([, o]) => o));
    for (let j = before + 1; j < after; j += 1) {
      const alike = Math.abs(section.height - ours[j].height) <= Math.max(section.height, ours[j].height) * 0.35;
      if (!taken.has(j) && alike) { pairs.set(i, j); taken.add(j); return; }
    }
  });
  return pairs;
}

function pairBy(reference, ours, key) {
  const free = [...ours];
  const pairs = reference.map((one) => {
    const at = free.findIndex((other) => key(other) === key(one));
    return [one, at < 0 ? undefined : free.splice(at, 1)[0]];
  });
  return { pairs, extra: free };
}

/** Leaves out words that the other side writes as neighbouring blocks: one text there, several here, or the other way round. */
function withoutSplit(missing, extra) {
  const joined = (whole, pieces) => {
    const words = plain(whole.text);
    for (let from = 0; from < pieces.length; from += 1) {
      let text = '';
      for (let to = from; to < pieces.length; to += 1) {
        text = `${text} ${plain(pieces[to].text)}`.trim();
        if (text === words) return pieces.slice(from, to + 1);
        if (!words.startsWith(text)) break;
      }
    }
    return [];
  };
  const same = new Set();
  for (const [wholes, pieces] of [[missing, extra], [extra, missing]]) {
    for (const whole of wholes) {
      const found = joined(whole, pieces.filter((p) => !same.has(p)));
      if (found.length > 1) for (const one of [whole, ...found]) same.add(one);
    }
  }
  return same;
}

/** @returns {{ checks: number, list: { width: number, where: string, what: string, reference: unknown, ours: unknown, weight: number }[], byWidth: Record<string, { checks: number, wrong: number }> }} */
export function differences(reference, ours) {
  const list = [];
  const byWidth = {};
  let width = 0;
  const check = (where, what, one, two, same, weight) => {
    const counted = (byWidth[width] ??= { checks: 0, wrong: 0 });
    counted.checks += 1;
    if (same) return;
    counted.wrong += 1;
    list.push({ width, where, what, reference: one, ours: two, weight });
  };
  const exact = (where, what, one, two, weight) => check(where, what, one, two, one === two, weight);
  const near = (where, what, one, two, limit, weight) => check(where, what, one, two, Math.abs(one - two) <= limit, weight + Math.min(20, Math.abs(one - two) / limit));
  const color = (where, what, one, two, weight) => check(where, what, one, two, sameColor(one, two), weight);
  const present = (where, what, weight) => check(where, what, 'there', 'missing', false, weight);

  function header(one, two) {
    if (!one || !two) return void exact('header', 'header', one ? 'there' : 'missing', two ? 'there' : 'missing', 90);
    near('header', 'height', one.height, two.height, NEAR, 30);
    const words = (h) => h.items.filter((i) => i.kind === 'text');
    const { pairs, extra } = pairBy(words(one), words(two), (i) => plain(i.text));
    for (const [item, pair] of pairs) {
      if (!pair) present('header', short(item.text), 70);
      else near('header', `${short(item.text)} from the left`, item.x, pair.x, NEAR, 35);
    }
    for (const item of extra) check('header', short(item.text), 'nothing', 'there', false, 40);
    const signs = (h) => h.items.filter((i) => i.kind !== 'text');
    exact('header', 'logo and signs', signs(one).length, signs(two).length, 40);
    const logo = (h) => signs(h).filter((i) => i.kind === 'picture').sort((a, b) => b.width * b.height - a.width * a.height)[0];
    if (logo(one) && logo(two)) {
      near('header', 'logo from the left', logo(one).x, logo(two).x, NEAR, 35);
      near('header', 'height of the logo', logo(one).height, logo(two).height, NEAR, 30);
    }
  }

  function section(where, one, two, page) {
    const [a, b] = [one.section, two.section];
    const slides = Math.max(a.slides, b.slides) > 1;
    near(where, 'height', a.height, b.height, HEIGHT, 25);
    near(where, 'content from the left', a.content.x, b.content.x, NEAR, 30);
    near(where, 'width of the content', a.content.width, b.content.width, NEAR, 30);
    const narrowest = (questions) => Math.min(...questions.map((q) => q.width));
    // Without questions to measure in the reference, ours are to be as wide as the widest of them.
    if (two.questions.length >= 2) near(where, 'width of the narrowest question', one.questions.length ? narrowest(one.questions) : Math.max(...two.questions.map((q) => q.width)), narrowest(two.questions), NEAR, 45);
    exact(where, 'slides', a.slides > 1, b.slides > 1, 60);
    exact(where, 'picture behind', a.picture, b.picture, 60);
    if (!a.picture && !b.picture) color(where, 'background', onPage(a.background, page.one), onPage(b.background, page.two), 45);

    const shop = a.inside.prices >= 3 && a.inside.links >= 3;
    const largest = (grids) => grids.filter((g) => g.items >= 3 || (g.items === 2 && g.columns === 2)).sort((x, y) => y.items - x.items)[0];
    const [grid, other] = [largest(one.grids), largest(two.grids)];
    if (grid && other) {
      exact(where, 'columns', grid.columns, other.columns, 65);
      if (grid.columns > 1 && other.columns > 1) near(where, 'gap between columns', grid.gap, other.gap, 4, 20);
    } else if (grid) present(where, `row of ${grid.items}`, 50);
    // The slide on the screen is a matter of the moment.
    if (slides) return;

    // What the shop sells is not compared: in a list of products only the words above it are.
    const goodsFrom = (side, own) => Math.min(own?.y ?? Infinity, ...side.images.filter((i) => i.width >= 60 && i.height >= 60).map((i) => i.y), ...side.texts.filter((t) => PRICE.test(t.text)).map((t) => t.y));
    const words = (side, own) => {
      const end = shop ? goodsFrom(side, own) : Infinity;
      return side.texts.filter((t) => t.x < width && t.x + t.width > 0 && t.y < end);
    };
    const { pairs, extra } = pairBy(words(one, grid), words(two, other), (t) => `${page.menu.has(t) ? 'menu ' : ''}${plain(t.text)}`);
    const split = withoutSplit(pairs.filter(([, pair]) => !pair).map(([text]) => text), extra);
    for (const [text, pair] of pairs) {
      const name = short(text.text);
      if (split.has(text)) continue;
      if (!pair && page.menu.has(text)) continue;
      if (!pair) { if (plain(text.text)) present(where, `text ${name}`, 70); continue; }
      near(where, `size of ${name}`, text.size, pair.size, 1, 40);
      near(where, `line height of ${name}`, text.line, pair.line, 2, 15);
      exact(where, `lines of ${name}`, text.lines, pair.lines, 60);
      check(where, `weight of ${name}`, text.weight, pair.weight, Math.abs(text.weight - pair.weight) <= 100, 30);
      exact(where, `letters of ${name}`, text.transform, pair.transform, 40);
      color(where, `colour of ${name}`, text.color, pair.color, 35);
    }
    if (shop) return;
    for (const text of extra) if (plain(text.text) && !split.has(text)) check(where, `text ${short(text.text)}`, 'nothing', 'there', false, 45);

    const seen = (side) => side.images.filter((i) => i.width >= 24 && i.height >= 24 && i.x < width && i.x + i.width > 0).sort((x, y) => x.y - y.y || x.x - y.x);
    const [pictures, own] = [seen(one), seen(two)];
    exact(where, 'pictures', pictures.length, own.length, 70);
    if (pictures.length === own.length) pictures.forEach((picture, i) => {
      const name = pictures.length > 1 ? `picture ${i + 1}` : 'the picture';
      near(where, `width of ${name}`, picture.width, own[i].width, NEAR, 25);
      near(where, `height of ${name}`, picture.height, own[i].height, NEAR, 25);
    });

    for (const [button, pair] of pairBy(one.buttons, two.buttons, (x) => plain(x.text)).pairs) {
      const name = `the button ${short(button.text)}`;
      if (!pair) { present(where, name, 50); continue; }
      near(where, `width of ${name}`, button.width, pair.width, 4, 25);
      near(where, `height of ${name}`, button.height, pair.height, 4, 25);
      color(where, `background of ${name}`, button.background, pair.background, 40);
      near(where, `corners of ${name}`, parseFloat(button.radius) || 0, parseFloat(pair.radius) || 0, 2, 20);
    }
  }

  for (const key of Object.keys(reference.views)) {
    const [one, two] = [reference.views[key], ours.views[key]];
    if (!two) continue;
    width = Number(key);
    header(one.header, two.header);
    // A reference that scrolls sideways by mistake is not to be copied.
    check('page', 'scrolls sideways', one.overflow, two.overflow, !two.overflow, 100);
    const [menu, ownMenu] = [pageMenuOf(one), pageMenuOf(two)];
    if (menu) exact('page', `page menu: ${menu.texts.map((t) => t.text).join(', ')}`, 'there', ownMenu ? 'there' : 'missing', 85);
    const pairs = pairSections(one.sections, two.sections);
    const part = (view, index) => Object.fromEntries([['section', view.sections[index]], ...['texts', 'images', 'buttons', 'grids', 'questions'].map((name) => [name, (view[name] ?? []).filter((x) => x.section === index)])]);
    const nameOf = (s, i) => s.title.slice(0, 40) || `section ${i + 1}`;
    one.sections.forEach((s, i) => {
      if (!pairs.has(i)) present(nameOf(s, i), 'section', 90);
      else section(nameOf(s, i), part(one, i), part(two, pairs.get(i)), { one: one.background ?? reference.bodyBackground, two: two.background, menu: new Set([...(menu?.texts ?? []), ...(ownMenu?.texts ?? [])]) });
    });
    two.sections.forEach((s, i) => { if (![...pairs.values()].includes(i)) check(nameOf(s, i), 'section', 'nothing', 'there', false, 80); });
  }

  width = 1440;
  const moves = [reference.headerStates?.behaviour, ours.headerStates?.behaviour];
  if (moves[0] && moves[1]) {
    exact('header', 'when scrolling', moves[0].headerScroll, moves[1].headerScroll, 60);
    exact('header', 'over the first section', moves[0].overFirstSection, moves[1].overFirstSection, 60);
  }
  const window = (side) => side.popups.find((p) => p.kind === 'site');
  const [popup, ownPopup] = [window(reference), window(ours)];
  if (Boolean(popup) !== Boolean(ownPopup)) check('window', 'window over the page', popup ? 'there' : 'nothing', ownPopup ? 'there' : 'missing', false, 80);
  if (popup && ownPopup) {
    exact('window', 'close button', Boolean(popup.closeButton), Boolean(ownPopup.closeButton), 40);
    color('window', 'colour over the page', popup.backdrop, ownPopup.backdrop, 30);
    for (const key of Object.keys(popup.views)) {
      const [one, two] = [popup.views[key], ownPopup.views[key]];
      if (!two) continue;
      width = Number(key);
      near('window', 'width', one.width, two.width, NEAR, 40);
      near('window', 'height', one.height, two.height, HEIGHT, 25);
      near('window', 'corners', one.radius, two.radius, 2, 20);
      exact('window', 'picture', Boolean(one.picture), Boolean(two.picture), 60);
    }
  }
  list.sort((a, b) => b.weight - a.weight);
  return { checks: Object.values(byWidth).reduce((sum, w) => sum + w.checks, 0), list, byWidth };
}
