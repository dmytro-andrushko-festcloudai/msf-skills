// Looks at one page of the reference at four widths. It only scrolls: nothing is pressed, typed or sent (the cart is looked at apart, in states.mjs).
import { isPrivate, refusePrivate } from './address.mjs';
import { layoutOf, measure } from './measure.mjs';
import { takeWindows } from './popups.mjs';

export const WIDTHS = [390, 768, 1440, 2560];
const HEIGHT = 900;
const TALL = 1200;

async function open(browser, url, viewport, { publicOnly, onResponse } = {}) {
  const page = await browser.newPage({ viewport });
  if (onResponse) page.on('response', onResponse);
  try {
    const response = await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    if (publicOnly) {
      await refusePrivate(page.url());
      const address = await response?.serverAddr();
      if (address && isPrivate(address.ipAddress.replace(/^\[|\]$/g, ''))) throw new Error(`Only a public http(s) address can be copied, not ${page.url()}`);
    }
    if (response && response.status() >= 400) throw new Error(`${url} answered ${response.status()}: it may refuse automated visitors`);
    // Chats and counters keep some sites busy forever, so a quiet network is hoped for and not required.
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    return page;
  } catch (error) {
    await page.close();
    throw error;
  }
}

export async function scrollThrough(page) {
  // Some pages load more for as long as someone scrolls.
  const LONGEST = 20000;
  for (let y = 0; y < Math.min(LONGEST, await page.evaluate(() => document.documentElement.scrollHeight)); y += 600) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
    await page.waitForTimeout(120);
  }
  // A lazy picture of a slide far beside the screen never loads by itself.
  await page.waitForFunction(() => [...document.images].every((i) => i.complete || !i.checkVisibility() || i.getBoundingClientRect().left >= innerWidth || i.getBoundingClientRect().right <= 0), undefined, { timeout: 6000 }).catch(() => {});
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(600);
}

/** The header at the top of the page, after scrolling down and after scrolling back up a little. */
async function headerStatesOf(page) {
  const header = (await measure(page)).header;
  if (!header) return null;
  const mark = await page.evaluateHandle(({ x, y, width, height }) => [...document.querySelectorAll('body *')].find((e) => {
    const r = e.getBoundingClientRect();
    return [r.left - x, r.top - y, r.width - width, r.height - height].every((d) => Math.abs(d) < 1.5) && e.querySelector('a, button, img, svg');
  }), header);
  const look = () => mark.evaluate((e) => {
    const clear = (color) => /^(transparent|rgba\(.*, 0\))$/.test(color);
    const r = e.getBoundingClientRect();
    const parts = [e, ...e.querySelectorAll('*')].filter((c) => c.getBoundingClientRect().width >= r.width * 0.95);
    // The bar itself often sits in a wider coloured parent.
    for (let up = e.parentElement; up && up !== document.body && up.getBoundingClientRect().height < 320; up = up.parentElement) parts.push(up);
    const coloured = parts.find((c) => !clear(getComputedStyle(c).backgroundColor));
    const fade = parts.map((c) => getComputedStyle(c).backgroundImage).find((image) => image.includes('gradient'));
    const word = [...e.querySelectorAll('a, button, span')].find((c) => c.textContent.trim() && c.getBoundingClientRect().height > 0 && c.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }));
    return {
      // What moves may be a part inside a bar that stays, so the words of the header are watched.
      visible: Boolean(word) && word.getBoundingClientRect().bottom > 0 && word.getBoundingClientRect().top < innerHeight,
      height: Math.round(r.height), background: coloured ? getComputedStyle(coloured).backgroundColor : null, fade: fade ?? null, color: word ? getComputedStyle(word).color : null,
    };
  });
  const wheel = async (by, times) => {
    for (let i = 0; i < times; i += 1) {
      await page.mouse.wheel(0, by);
      await page.waitForTimeout(80);
    }
    await page.waitForTimeout(700);
  };
  await page.mouse.move(700, 500);
  const top = await look();
  await wheel(200, 6);
  const down = await look();
  await wheel(-100, 3);
  const up = await look();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  const under = await mark.evaluate((e) => {
    const bar = e.getBoundingClientRect();
    const page = getComputedStyle(document.body).backgroundColor;
    // Only what is painted can be seen under the bar: a wrapper with room left for it is not.
    const painted = (s) => {
      const { backgroundColor, backgroundImage } = getComputedStyle(s);
      return s.matches('img, video, canvas') || backgroundImage !== 'none' || (backgroundColor !== page && !/^(transparent|rgba\(.*, 0\))$/.test(backgroundColor));
    };
    return [...document.querySelectorAll('body *')].some((s) => {
      const r = s.getBoundingClientRect();
      return r.top < bar.bottom - 8 && r.height > bar.height && r.width >= innerWidth * 0.6 && !s.contains(e) && !e.contains(s) && painted(s) && s.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    });
  });
  return { top, down, up, behaviour: { headerScroll: down.visible ? 'sticky' : up.visible ? 'autoHide' : 'static', overFirstSection: under } };
}

/**
 * @param extra runs on the open 1440 px page after everything is measured
 * @returns views by width, the layout rules they show, popups, header states and PNG shots by name
 */
export async function visit(browser, url, { publicOnly = false, onResponse, extra, widths = WIDTHS } = {}) {
  const views = {};
  const shots = {};
  const windows = {};
  let tall;
  let headerStates = null;
  let touched = 0;
  let more;
  const look = async (width) => {
    const page = await open(browser, url, { width, height: HEIGHT }, { publicOnly, onResponse });
    try {
      windows[width] = await takeWindows(page);
      await scrollThrough(page);
      views[width] = await measure(page);
      shots[`page-${width}`] = await page.screenshot({ fullPage: true });
      if (width !== 1440) return;
      headerStates = await headerStatesOf(page);
      more = await extra?.(page);
      await page.setViewportSize({ width, height: TALL });
      await page.waitForTimeout(400);
      tall = await measure(page);
      touched = await page.evaluate(() => window.touched ?? 0);
    } finally {
      await page.close();
    }
  };
  const asked = (width) => (widths.includes(width) ? look(width) : null);
  await Promise.all([look(1440), Promise.all([asked(390), asked(768)]).then(() => asked(2560))]);

  const popups = windows[1440].map(({ view, shot, ...popup }, index) => {
    if (popup.kind !== 'site') return popup;
    const same = {};
    for (const width of widths) {
      const one = windows[width].filter((w) => w.kind === 'site')[windows[1440].slice(0, index).filter((w) => w.kind === 'site').length];
      if (!one) continue;
      same[width] = one.view;
      shots[`popup-${width}`] ??= one.shot;
    }
    return { ...popup, views: same };
  });
  const ordered = Object.fromEntries(widths.map((width) => [width, views[width]]));
  return { views: ordered, layout: layoutOf(ordered, tall), popups, headerStates, shots, touched, extra: more };
}
