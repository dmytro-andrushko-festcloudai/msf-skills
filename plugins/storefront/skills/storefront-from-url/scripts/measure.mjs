// Measures a page in numbers, the same way on the reference and on our preview.

/** Runs inside the page, so it can use nothing from this file. */
function snapshot() {
  const view = innerWidth;
  const round = (n) => Math.round(n);
  const clean = (text) => text.replace(/\s+/g, ' ').trim();
  const visible = (e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  };
  const box = (r) => ({ x: round(r.left), y: round(r.top + scrollY), width: round(r.width), height: round(r.height) });
  const kids = (e) => [...e.children].filter((c) => !c.matches('script, style, noscript, template') && visible(c));
  const ownText = (e) => clean([...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' '));
  const clear = (color) => /^(transparent|rgba\(.*, 0\))$/.test(color);
  const floats = (e) => ['fixed', 'sticky'].includes(getComputedStyle(e).position);
  const pictureOf = (e) => getComputedStyle(e).backgroundImage.includes('url(');

  const bars = [...document.querySelectorAll('header, [role=banner], nav, [class*=header i], [class*=navbar i], [class*=app-bar i], [class*=appbar i]')]
    .filter((e) => {
      const r = e.getBoundingClientRect();
      return visible(e) && r.top < 200 && r.height >= 30 && r.height < 320 && r.width >= view * 0.6;
    })
    .map((e) => ({ e, parts: e.querySelectorAll('a, button, img, svg').length }))
    .sort((a, b) => b.parts - a.parts || a.e.getBoundingClientRect().height - b.e.getBoundingClientRect().height);
  const headerElement = bars[0]?.e;

  function headerItems(root) {
    const items = [];
    const walk = (e) => {
      if (!visible(e)) return;
      const text = ownText(e);
      const picture = e.matches('img, svg, picture');
      const label = e.getAttribute('aria-label') ?? '';
      const leaf = picture || text || (e.matches('a, button') && !clean(e.textContent) && !e.querySelector('img'));
      if (!leaf) return [...e.children].forEach(walk);
      items.push({ kind: picture ? 'picture' : text ? 'text' : 'button', text: text || e.getAttribute('alt') || label || e.closest('[aria-label]')?.getAttribute('aria-label') || '', ...box(e.getBoundingClientRect()) });
    };
    [...root.children].forEach(walk);
    return items.sort((a, b) => a.x - b.x);
  }

  const outside = (e) => e === headerElement || (headerElement && headerElement.contains(e)) || floats(e);
  const isBand = (e) => {
    const r = e.getBoundingClientRect();
    return !outside(e) && r.height >= 40 && r.width >= Math.min(view * 0.6, 800);
  };
  const oneUnderAnother = (elements) => {
    const rects = elements.map((e) => e.getBoundingClientRect());
    return rects.every((r, i) => i === 0 || r.top >= rects[i - 1].bottom - 2);
  };
  const isSection = (e) => e.matches('section, footer, article');
  function bandsOf(e) {
    const bands = kids(e).filter(isBand);
    if (bands.length === 0) return [];
    return bands.flatMap((band) => {
      if (isSection(band)) return [band];
      const tall = kids(band).filter((c) => !outside(c) && c.getBoundingClientRect().height >= 40);
      const inner = oneUnderAnother(tall) ? tall.filter(isBand) : [];
      const holdsSections = band.matches('main') || band.querySelector('section, footer') || band.getBoundingClientRect().height > innerHeight * 1.8;
      return holdsSections && inner.length > 0 ? bandsOf(band) : [band];
    });
  }
  const sectionElements = bandsOf(document.body);
  const sectionOf = (e) => sectionElements.findIndex((s) => s.contains(e));

  // Where the content of a section stands: through wrappers and stacked blocks down to the rows and texts.
  function contentOf(e) {
    const r = e.getBoundingClientRect();
    const s = getComputedStyle(e);
    const whole = [Math.max(0, r.left + parseFloat(s.paddingLeft)), Math.min(view, r.right - parseFloat(s.paddingRight))];
    // A column with a limit of its own, narrower than the screen and in its middle.
    const limited = r.width < view - 16 && Math.abs(r.left + r.width / 2 - view / 2) <= 2;
    if (ownText(e) || limited) return whole;
    const parts = kids(e).filter((c) => !(getComputedStyle(c).position === 'absolute' && !clean(c.textContent)));
    if (parts.length === 0) return whole;
    if (!oneUnderAnother(parts)) return whole;
    const inner = parts.map(contentOf);
    return [Math.min(...inner.map((i) => i[0])), Math.max(...inner.map((i) => i[1]))];
  }

  function backgroundOf(e) {
    const r = e.getBoundingClientRect();
    const covering = [e, ...e.querySelectorAll('*')].filter((c) => {
      const b = c.getBoundingClientRect();
      return visible(c) && b.width >= r.width * 0.95 && b.height >= r.height * 0.9;
    });
    const picture = covering.some((c) => c.matches('img, video, picture') || pictureOf(c));
    const colored = covering.find((c) => !clear(getComputedStyle(c).backgroundColor));
    return { background: colored ? getComputedStyle(colored).backgroundColor : null, picture };
  }

  const texts = [];
  const images = [];
  const buttons = [];
  const grids = [];
  for (const e of document.querySelectorAll('body *')) {
    if (e.matches('script, style, noscript, template') || !visible(e)) continue;
    const s = getComputedStyle(e);
    const rect = box(e.getBoundingClientRect());
    const section = sectionOf(e);
    const text = ownText(e);
    if (text) {
      const range = document.createRange();
      range.selectNodeContents(e);
      const lines = [...range.getClientRects()].filter((r) => r.width > 1).map((r) => r.bottom);
      const size = parseFloat(s.fontSize);
      const line = s.lineHeight === 'normal' ? round(size * 1.2) : parseFloat(s.lineHeight);
      texts.push({
        text: text.slice(0, 300), ...box(range.getBoundingClientRect()), section,
        lines: lines.sort((a, b) => a - b).filter((y, i) => i === 0 || y - lines[i - 1] > line * 0.5).length,
        size, line, weight: Number(s.fontWeight), family: s.fontFamily, transform: s.textTransform, spacing: parseFloat(s.letterSpacing) || 0, color: s.color, align: s.textAlign,
      });
    }
    if (e.matches('img') || pictureOf(e)) {
      images.push({ src: e.currentSrc || e.src || s.backgroundImage.match(/url\("?(.*?)"?\)/)?.[1], alt: e.alt ?? '', ...rect, section, radius: s.borderTopLeftRadius, fit: e.matches('img') ? s.objectFit : s.backgroundSize });
    }
    if (e.matches('button, [role=button], a') && (!clear(s.backgroundColor) || parseFloat(s.borderTopWidth) > 0) && rect.height >= 24 && clean(e.textContent)) {
      buttons.push({ text: clean(e.textContent).slice(0, 80), ...rect, section, radius: s.borderTopLeftRadius, border: parseFloat(s.borderTopWidth) > 0 ? `${s.borderTopWidth} ${s.borderTopColor}` : null, background: clear(s.backgroundColor) ? null : s.backgroundColor, color: s.color, size: parseFloat(s.fontSize), weight: Number(s.fontWeight) });
    }
    const cells = section >= 0 ? kids(e).map((c) => c.getBoundingClientRect()) : [];
    if (cells.length >= 3 && cells.every((c) => c.width >= 80 && c.height >= 60 && Math.abs(c.width - cells[0].width) <= 4)) {
      const row = cells.filter((c) => Math.abs(c.top - cells[0].top) <= 4);
      const shown = row.filter((c) => c.left >= -4 && c.right <= view + 4);
      grids.push({ section, columns: Math.max(1, shown.length), items: cells.length, itemWidth: round(cells[0].width), gap: row.length > 1 ? round(row[1].left - row[0].right) : round(cells[1].top - cells[0].bottom), scrolls: shown.length < row.length, ...rect });
    }
  }

  return {
    width: view,
    height: innerHeight,
    pageHeight: document.documentElement.scrollHeight,
    overflow: document.documentElement.scrollWidth > view + 1,
    header: headerElement ? { ...box(headerElement.getBoundingClientRect()), items: headerItems(headerElement) } : null,
    sections: sectionElements.map((e, index) => {
      const r = e.getBoundingClientRect();
      const [left, right] = contentOf(e);
      const inside = texts.filter((t) => t.section === index);
      const largest = inside.reduce((best, t) => (!best || t.size > best.size + 1 ? t : best), null);
      const style = getComputedStyle(e);
      return {
        title: (largest?.text ?? '').slice(0, 80), tag: e.tagName.toLowerCase(), y: round(r.top + scrollY), height: round(r.height),
        ...backgroundOf(e), content: { x: round(left), width: round(right - left) }, padding: [round(parseFloat(style.paddingTop)), round(parseFloat(style.paddingBottom))],
      };
    }),
    texts, images, buttons, grids,
  };
}

/** @param {import('playwright').Page} page */
export const measure = (page) => page.evaluate(snapshot);

const NEAR = 8;

/** What keeps its place when the screen gets wider: the middle, an edge or both edges. */
export function anchorOf(narrow, wide) {
  const near = (a, b) => Math.abs(a - b) <= NEAR;
  const rightOf = (box) => box.view - box.x - box.width;
  const middleOf = (box) => box.x + box.width / 2 - box.view / 2;
  const left = near(narrow.x, wide.x);
  const right = near(rightOf(narrow), rightOf(wide));
  if (left && right) return 'stretch';
  if (left || right) return 'edge';
  return near(middleOf(narrow), middleOf(wide)) ? 'center' : 'stretch';
}

const viewOf = (snapshot, box) => ({ x: box.x, width: box.width, view: snapshot.width });

/** The rules of a layout that one width cannot show, from the 1440 and 2560 px measurements. */
export function layoutOf(views, tall) {
  const usual = views[1440];
  const wide = views[2560];
  const left = [...(wide.header?.items ?? [])];
  const items = (usual.header?.items ?? []).map((item) => {
    const at = left.findIndex((other) => other.kind === item.kind && other.text === item.text);
    const pair = at < 0 ? undefined : left.splice(at, 1)[0];
    return { ...item, anchor: pair ? anchorOf(viewOf(usual, item), viewOf(wide, pair)) : null };
  });
  // A section may be told apart by its title only; one without a pair is reported, not guessed.
  const pairs = (sections) => {
    const free = [...sections];
    return usual.sections.map((section) => {
      const at = free.findIndex((other) => other.title === section.title);
      return at < 0 ? undefined : free.splice(at, 1)[0];
    });
  };
  const wider = pairs(wide.sections);
  const taller = tall ? pairs(tall.sections) : [];
  return {
    header: usual.header && { ...usual.header, items },
    sections: usual.sections.map((section, index) => {
      const pair = wider[index];
      const anchor = pair ? anchorOf(viewOf(usual, section.content), viewOf(wide, pair.content)) : null;
      const grown = taller[index] ? taller[index].height - section.height : 0;
      return { ...section, anchor, ...(anchor === 'center' ? { maxWidth: pair.content.width } : {}), fullScreen: tall ? Math.abs(grown - (tall.height - usual.height)) <= NEAR : null };
    }),
  };
}
