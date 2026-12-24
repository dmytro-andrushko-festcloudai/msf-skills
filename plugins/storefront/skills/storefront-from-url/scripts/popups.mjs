// Windows that a site lays over its pages: measured, then taken off the page. Nothing in them is ever pressed.

/** Runs inside the page. Marks the parts of the top window for `remove` and returns its numbers, or null. */
function topWindow() {
  const round = Math.round;
  const clean = (text) => text.replace(/\s+/g, ' ').trim();
  const visible = (e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  };
  const styleOf = (e) => getComputedStyle(e);
  const clear = (color) => /^(transparent|rgba\(.*, 0\))$/.test(color);
  const inside = (e) => [e, ...e.querySelectorAll('*')];
  const covers = (e) => {
    const r = e.getBoundingClientRect();
    return r.width >= innerWidth * 0.95 && r.height >= innerHeight * 0.95;
  };
  const isLayer = (e) => styleOf(e).position === 'fixed' || e.matches('dialog[open]');
  const layers = [...document.querySelectorAll('body *')].filter((e) => isLayer(e) && visible(e) && !e.parentElement.closest('[data-window]') && !e.matches('header, nav') && !e.querySelector('header, main'));

  // A notice lies over the page or stands in it, above everything else.
  const named = [...document.querySelectorAll('[id*=cookie i], [class*=cookie i], [id*=consent i], [class*=consent i], [aria-label*=cookie i]')].filter((e) => visible(e) && e.querySelector('button, a') && !e.closest('footer') && !e.querySelector('header, main, footer'));
  const cookies = [...layers, ...named].find((e) => /cookie|кукі|куки|gdpr/i.test(e.textContent) && clean(e.textContent).length < 3000);
  if (cookies) {
    cookies.dataset.window = 'cookies';
    return { kind: 'cookies' };
  }

  const middle = document.elementsFromPoint(innerWidth / 2, innerHeight / 2);
  const over = layers.filter((e) => inside(e).some((c) => middle.includes(c)));
  const candidates = over.flatMap(inside).filter((e) => {
    const r = e.getBoundingClientRect();
    return visible(e) && !covers(e) && r.width >= 200 && r.height >= 120 && r.height > 0 && clean(e.textContent) && !clear(styleOf(e).backgroundColor);
  });
  const area = (e) => e.getBoundingClientRect().width * e.getBoundingClientRect().height;
  const panel = candidates.sort((a, b) => area(b) - area(a))[0];
  if (!panel) return null;

  const shade = [...new Set(over.concat(layers.filter(covers)).flatMap(inside))].find((e) => covers(e) && visible(e) && !panel.contains(e) && (!clear(styleOf(e).backgroundColor) || styleOf(e).backdropFilter !== 'none'));
  for (const layer of over) layer.dataset.window = 'site';
  if (shade) (shade.closest('[data-window]') ?? shade).dataset.window = 'site';

  const r = panel.getBoundingClientRect();
  const s = styleOf(panel);
  const pictures = inside(panel).filter((e) => visible(e) && (e.matches('img') || styleOf(e).backgroundImage.includes('url(')) && e.getBoundingClientRect().width >= 80);
  const picture = pictures.sort((a, b) => area(b) - area(a))[0];
  const p = picture?.getBoundingClientRect();
  const isClose = (e) => /close|закри/i.test(`${e.getAttribute('aria-label') ?? ''} ${e.className?.baseVal ?? e.className} ${e.title}`) || /^[×✕✖x]$/i.test(clean(e.textContent));
  const pressable = inside(panel).concat(over.flatMap(inside)).filter((e) => e.matches('button, a, [role=button]') && visible(e));
  const buttons = inside(panel).filter((e) => e.matches('button, a, [role=button]') && visible(e) && clean(e.textContent) && !isClose(e)).map((e) => {
    const b = e.getBoundingClientRect();
    const t = styleOf(e);
    return { text: clean(e.textContent), x: round(b.left - r.left), y: round(b.top - r.top), width: round(b.width), height: round(b.height), radius: parseFloat(t.borderTopLeftRadius) || 0, background: clear(t.backgroundColor) ? null : t.backgroundColor, border: parseFloat(t.borderTopWidth) > 0 ? `${t.borderTopWidth} ${t.borderTopColor}` : null, color: t.color };
  });
  return {
    kind: 'site',
    backdrop: shade && !clear(styleOf(shade).backgroundColor) ? styleOf(shade).backgroundColor : null,
    blur: Boolean(shade) && styleOf(shade).backdropFilter.includes('blur'),
    closeButton: pressable.some(isClose),
    view: {
      width: round(r.width), height: round(r.height), radius: parseFloat(s.borderTopLeftRadius) || 0, background: s.backgroundColor,
      picture: picture ? { src: picture.currentSrc || picture.src || styleOf(picture).backgroundImage.match(/url\("?(.*?)"?\)/)?.[1], x: round(p.left - r.left), y: round(p.top - r.top), width: round(p.width), height: round(p.height), edgeToEdge: Math.abs(p.width - r.width) <= 4 } : null,
      texts: inside(panel).filter((e) => visible(e) && !e.closest('button, a, [role=button]')).map((e) => {
        const t = styleOf(e);
        const text = clean([...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' '));
        const b = e.getBoundingClientRect();
        return { text, y: round(b.top - r.top), size: parseFloat(t.fontSize), line: parseFloat(t.lineHeight) || null, weight: Number(t.fontWeight), family: t.fontFamily, color: t.color, align: t.textAlign };
      }).filter((t) => t.text),
      buttons,
      buttonsStacked: buttons.length > 1 && buttons.every((b, i) => i === 0 || Math.abs(b.y - buttons[i - 1].y) > 8),
    },
  };
}

function remove() {
  for (const e of document.querySelectorAll('[data-window]')) e.remove();
  // A window usually stops the page behind it from scrolling.
  for (const e of [document.documentElement, document.body]) {
    e.style.setProperty('overflow', 'visible', 'important');
    if (getComputedStyle(e).position === 'fixed') e.style.setProperty('position', 'static', 'important');
  }
}

const WAIT = 5000;
const MOST = 4;

/** Waits for late windows, then measures and removes each. */
export async function takeWindows(page) {
  const found = [];
  const until = Date.now() + WAIT;
  while (found.length < MOST) {
    const window = await page.evaluate(topWindow);
    if (!window) {
      if (Date.now() > until || found.some((one) => one.kind === 'site')) break;
      await page.waitForTimeout(250);
      continue;
    }
    if (window.kind === 'site') {
      // It may still be sliding in, and its picture loading.
      await page.waitForTimeout(800);
      Object.assign(window, await page.evaluate(topWindow).then((again) => again ?? {}));
      window.shot = await page.screenshot();
    }
    found.push(window);
    await page.evaluate(remove);
  }
  return found;
}
