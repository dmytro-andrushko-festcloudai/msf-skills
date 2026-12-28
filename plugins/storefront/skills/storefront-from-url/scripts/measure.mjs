// Measures a page in numbers, the same way on the reference and on our preview.
import { kindOf } from './kinds.mjs';
import { pageMenuOf } from './menu.mjs';

/** Runs inside the page, so it can use nothing from this file. */
function snapshot() {
  const view = innerWidth;
  const round = (n) => Math.round(n);
  const clean = (text) => text.replace(/\s+/g, ' ').trim();
  const visible = (e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  };
  // Words for a screen reader only stand in a box of one pixel.
  const unseen = (e) => {
    for (let c = e; c && c !== document.body; c = c.parentElement) {
      const r = c.getBoundingClientRect();
      const s = getComputedStyle(c);
      if ((r.width <= 1 && r.height <= 1 && s.overflow !== 'visible') || /^rect\((0px|1px),? /.test(s.clip)) return true;
    }
    return false;
  };
  const box = (r) => ({ x: round(r.left), y: round(r.top + scrollY), width: round(r.width), height: round(r.height) });
  const kids = (e) => [...e.children].filter((c) => !c.matches('script, style, noscript, template') && visible(c));
  const ownText = (e) => clean([...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' '));
  const clear = (color) => /^(transparent|rgba\(.*, 0\))$/.test(color);
  // Newer colour notations are not accepted by the fields of a block, so they are drawn and read back.
  const pixel = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = (color) => {
    if (/^(rgba?\(|transparent)/.test(color)) return color;
    pixel.clearRect(0, 0, 1, 1);
    pixel.fillStyle = color;
    pixel.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = pixel.getImageData(0, 0, 1, 1).data;
    return a === 255 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${Math.round((a / 255) * 100) / 100})`;
  };
  // The longest value and the functions customCss accepts.
  const usable = (value) => value.length <= 200 && /^[#a-z0-9.%,()\-\s/]*$/i.test(value) && [...value.matchAll(/([a-z-]+)\(/gi)].every((m) => /^(rgba?|hsla?|calc|min|max|clamp|(linear|radial)-gradient|translate[xyz]?|scale[xy]?|rotate[xyz]?|skew[xy]?)$/i.test(m[1]));

  const hoverRules = [];
  for (const sheet of document.styleSheets) {
    const collect = (rules) => {
      for (const rule of rules) {
        if (rule.selectorText?.includes(':hover')) hoverRules.push(rule);
        else if (rule instanceof CSSMediaRule ? matchMedia(rule.conditionText).matches : rule.cssRules && !rule.selectorText) collect(rule.cssRules);
      }
    };
    try {
      collect(sheet.cssRules);
    } catch {
      // The rules of a sheet from another site cannot be read.
    }
  }
  const HOVER = ['background-color', 'color', 'border-color', 'box-shadow', 'transform', 'opacity', 'text-decoration'];
  function hoverOf(e) {
    const found = {};
    for (const rule of hoverRules) {
      const own = rule.selectorText.split(',').map((one) => one.trim()).filter((one) => /:hover$/.test(one) && one.indexOf(':hover') === one.length - 6);
      if (!own.some((one) => { try { return e.matches(one.slice(0, -6) || '*'); } catch { return false; } })) continue;
      for (const name of HOVER) {
        let value = rule.style.getPropertyValue(name).replace(/var\((--[\w-]+)[^()]*\)/g, (whole, variable) => getComputedStyle(e).getPropertyValue(variable).trim() || whole);
        if (/color$/.test(name) && value && CSS.supports('color', value) && !/^(inherit|initial|unset|currentcolor|var)/i.test(value)) value = rgb(probe(value));
        if (value && usable(value) && !/^(inherit|initial|unset|none 0)/.test(value)) found[name] = value;
      }
    }
    const lines = Object.entries(found).map(([name, value]) => `${name}: ${value};`);
    return lines.length ? `&:hover { ${lines.join(' ')} }` : '';
  }
  function probe(color) {
    const e = document.createElement('i');
    e.style.color = color;
    document.body.append(e);
    const value = getComputedStyle(e).color;
    e.remove();
    return value;
  }

  /** The looks a block has no field for, as custom CSS. */
  function cssOf(e) {
    const s = getComputedStyle(e);
    const css = [];
    const add = (name, value) => usable(value) && css.push(`${name}: ${value};`);
    if (s.boxShadow !== 'none') add('box-shadow', s.boxShadow);
    if (/^(linear|radial)-gradient/.test(s.backgroundImage)) add('background-image', s.backgroundImage);
    if (Number(s.opacity) < 1) add('opacity', String(Math.round(s.opacity * 1000) / 1000));
    const turn = s.transform.match(/^matrix\(([^,]+), ([^,]+),/);
    if (turn) {
      const degrees = Math.round((Math.atan2(Number(turn[2]), Number(turn[1])) * 1800) / Math.PI) / 10;
      if (degrees) add('transform', `rotate(${degrees}deg)`);
    }
    const sides = ['Top', 'Right', 'Bottom', 'Left'].map((side) => ({ side: side.toLowerCase(), width: parseFloat(s[`border${side}Width`]), style: s[`border${side}Style`], color: rgb(s[`border${side}Color`]) }));
    if (new Set(sides.map((b) => b.width > 0)).size === 2) for (const b of sides) if (b.width > 0) add(`border-${b.side}`, `${b.width}px ${b.style} ${b.color}`);
    const hover = hoverOf(e);
    if (hover) css.push(hover);
    return css.join(' ');
  }
  /** Looks that neither a field nor custom CSS can give. */
  const lackOf = (e) => {
    const s = getComputedStyle(e);
    return [['filter', s.filter !== 'none'], ['clip-path', s.clipPath !== 'none'], ['mask', s.maskImage !== 'none'], ['blend', s.mixBlendMode !== 'normal']].filter(([, has]) => has).map(([name]) => name);
  };

  const floats = (e) => ['fixed', 'sticky'].includes(getComputedStyle(e).position);
  const pictureOf = (e) => getComputedStyle(e).backgroundImage.includes('url(');

  const bars = [...document.querySelectorAll('header, [role=banner], nav, [class*=header i], [class*=navbar i], [class*=app-bar i], [class*=appbar i]')]
    .filter((e) => {
      const r = e.getBoundingClientRect();
      return visible(e) && r.top < 200 && r.height >= 30 && r.height < 320 && r.width >= Math.min(view * 0.6, 800);
    })
    .map((e) => ({ e, parts: e.querySelectorAll('a, button, img, svg').length }))
    .sort((a, b) => b.parts - a.parts || a.e.getBoundingClientRect().height - b.e.getBoundingClientRect().height);
  // A site may have no tag or name for it: then it is the first bar with links or a logo and nothing much taller.
  const unnamed = () => [...document.querySelectorAll('body div, body table')].find((e) => {
    const r = e.getBoundingClientRect();
    return visible(e) && r.top < 60 && r.height >= 30 && r.height < 200 && r.width >= Math.min(view * 0.6, 800) && e.querySelectorAll('a').length + e.querySelectorAll('img, svg').length >= 2;
  });
  const headerElement = bars[0]?.e ?? unnamed();

  function headerItems(root) {
    const items = [];
    const walk = (e) => {
      // A wrapper without a box of its own measures nothing, but what is in it is seen.
      if (getComputedStyle(e).display === 'contents') return [...e.children].forEach(walk);
      if (!visible(e) || unseen(e)) return;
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

  /** The innermost box around everything in the header. */
  function rowOf(root) {
    let row = root;
    while (!ownText(row) && !row.matches('a, button, svg') && kids(row).length === 1) row = kids(row)[0];
    const { x, width } = box((row.matches('a, button, img, svg') ? root : row).getBoundingClientRect());
    return { x, width };
  }

  const bar = headerElement?.getBoundingClientRect();
  // Three or more are a menu of the page.
  const isSkipLink = (e) => {
    const links = e.querySelectorAll('a');
    return links.length > 0 && links.length < 3 && [...links].every((a) => a.getAttribute('href')?.startsWith('#')) && clean([...links].map((a) => a.textContent).join('')) === clean(e.textContent) && e.getBoundingClientRect().height < 80;
  };
  // A wrapper of the header is the header; a layer with nothing written on it is decoration.
  const outside = (e) => {
    if (e === headerElement || headerElement?.contains(e) || floats(e) || isSkipLink(e)) return true;
    const r = e.getBoundingClientRect();
    if (bar && e.contains(headerElement) && r.height < bar.height * 1.6) return true;
    return getComputedStyle(e).position === 'absolute' && !clean(e.textContent);
  };
  const isBand = (e) => {
    const r = e.getBoundingClientRect();
    return !outside(e) && r.height >= 40 && r.width >= Math.min(view * 0.6, 800);
  };
  // Neighbours may overlap a little: a negative margin, a slanted edge.
  const oneUnderAnother = (elements, share = 0) => {
    const rects = elements.map((e) => e.getBoundingClientRect()).sort((a, b) => a.top - b.top);
    return rects.every((r, i) => i === 0 || r.top >= rects[i - 1].bottom - 2 - share * Math.min(r.height, rects[i - 1].height));
  };
  const isSection = (e) => e.matches('section, footer, article');
  // Real sections stay sections however far one climbs over the other.
  const sectionsInTurn = (elements) => elements.length > 1 && elements.every((e, i) => e.matches('section') && (i === 0 || e.getBoundingClientRect().top >= elements[i - 1].getBoundingClientRect().top + 40));
  // Cards of one kind under each other, as a row of them stands on a phone, are one section.
  const sameCards = (elements) => elements.length >= 3 && elements.every((e) => !isSection(e) && e.tagName === elements[0].tagName && e.className === elements[0].className && Math.abs(e.getBoundingClientRect().height - elements[0].getBoundingClientRect().height) <= 4);
  function bandsOf(e) {
    const bands = kids(e).filter(isBand);
    if (bands.length === 0) return [];
    return bands.flatMap((band) => {
      const tall = kids(band).filter((c) => !outside(c) && c.getBoundingClientRect().height >= 40);
      const inner = !sameCards(tall) && (oneUnderAnother(tall, 0.25) || sectionsInTurn(tall)) ? tall.filter(isBand) : [];
      const long = band.getBoundingClientRect().height > innerHeight * 1.8;
      if (isSection(band)) return long && inner.length > 1 ? bandsOf(band) : [band];
      const holdsSections = band.matches('main') || band.querySelector('section, footer') || long;
      return holdsSections && inner.length > 0 ? bandsOf(band) : [band];
    });
  }
  const sectionElements = bandsOf(document.body);
  const sectionOf = (e) => sectionElements.findIndex((s) => s.contains(e));

  /** The room a cell without a look of its own leaves around its content. */
  function roomOf(e) {
    const s = getComputedStyle(e);
    const bare = clear(s.backgroundColor) && !pictureOf(e) && s.boxShadow === 'none' && parseFloat(s.borderTopWidth) === 0;
    return bare ? [parseFloat(s.paddingLeft), parseFloat(s.paddingRight)] : [0, 0];
  }

  // Where the content of a section stands: through wrappers and stacked blocks down to the rows and texts.
  function contentOf(e) {
    const r = e.getBoundingClientRect();
    const s = getComputedStyle(e);
    const whole = [Math.max(0, r.left + parseFloat(s.paddingLeft)), Math.min(view, r.right - parseFloat(s.paddingRight))];
    // A column with a limit of its own, narrower than the screen and in its middle.
    const limited = r.width < view - 16 && Math.abs(r.left + r.width / 2 - view / 2) <= 2;
    if (ownText(e)) return whole;
    const parts = kids(e).filter((c) => !(getComputedStyle(c).position === 'absolute' && !clean(c.textContent)));
    if (parts.length === 0) return whole;
    const stacked = oneUnderAnother(parts);
    if (limited && stacked) return whole;
    if (!stacked) {
      const rooms = parts.map(roomOf);
      return [whole[0] + Math.min(...rooms.map((room) => room[0])), whole[1] - Math.min(...rooms.map((room) => room[1]))];
    }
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
    return { background: colored ? rgb(getComputedStyle(colored).backgroundColor) : null, picture };
  }

  function cardOf(e) {
    // The look of a card is often on a wrapper inside the cell.
    const full = [e, ...e.querySelectorAll('*')].filter((c) => c.getBoundingClientRect().width >= e.getBoundingClientRect().width * 0.95);
    const styled = full.find((c) => !clear(getComputedStyle(c).backgroundColor) || getComputedStyle(c).boxShadow !== 'none' || parseFloat(getComputedStyle(c).borderTopWidth) > 0) ?? e;
    const s = getComputedStyle(styled);
    return { background: clear(s.backgroundColor) ? null : rgb(s.backgroundColor), radius: parseFloat(s.borderTopLeftRadius) || 0, border: parseFloat(s.borderTopWidth) > 0 ? `${s.borderTopWidth} ${rgb(s.borderTopColor)}` : null, padding: [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map(parseFloat), css: cssOf(styled) };
  }

  /** Slides stand in one row or on one place, each about as large as the section; the hidden ones count too. */
  function slidesOf(e) {
    const r = e.getBoundingClientRect();
    let most = 0;
    for (const holder of [e, ...e.querySelectorAll('*')]) {
      if (holder.children.length < 2) continue;
      const large = [...holder.children].filter((c) => {
        const b = c.getBoundingClientRect();
        return b.width >= r.width * 0.9 && b.height >= r.height * 0.6;
      });
      if (large.length < 2 || large.some((c) => Math.abs(c.getBoundingClientRect().top - large[0].getBoundingClientRect().top) > 4)) continue;
      const row = new Set(large.map((c) => Math.round(c.getBoundingClientRect().left))).size === large.length;
      if (!large.every((c) => clean(c.textContent) || (row && (pictureOf(c) || c.querySelector('img, video'))))) continue;
      // An endless slider repeats its slides at both ends.
      const different = new Set(large.map((c) => `${clean(c.textContent)} ${c.querySelector('img')?.src ?? ''}`)).size;
      most = Math.max(most, different);
    }
    return most;
  }

  /** Slides that wait hidden for their turn have no size: they are known by the one shown among its equals. */
  function waitingSlides(e) {
    const r = e.getBoundingClientRect();
    for (const holder of [e, ...e.querySelectorAll('*')]) {
      const all = [...holder.children].filter((c) => !c.matches('script, style, noscript, template'));
      const shown = all.filter(visible);
      if (all.length < 2 || shown.length !== 1 || all.some((c) => c.tagName !== all[0].tagName || c.matches('[role=tabpanel]'))) continue;
      const b = shown[0].getBoundingClientRect();
      if (b.width < r.width * 0.9 || b.height < r.height * 0.6 || !all.every((c) => c.querySelector('img, video, h1, h2, h3') || pictureOf(c))) continue;
      return all;
    }
    return [];
  }
  const slidePicturesOf = (slides) => slides.map((c) => {
    const picture = c.matches('img') ? c : c.querySelector('img');
    const painted = [c, ...c.querySelectorAll('*')].find(pictureOf);
    return { src: picture ? picture.currentSrc || picture.src : painted ? getComputedStyle(painted).backgroundImage.match(/url\("?(.*?)"?\)/)?.[1] : '', alt: picture?.alt ?? '', href: (c.closest('a') ?? c.querySelector('a[href]'))?.href ?? '' };
  }).filter((p) => p.src);

  const PRICE = /(?:[$€£₴¥]\s?\d|\d[\d\s.,]*\s?(?:[$€£₴¥]|грн|uah|usd|eur|zł|pln|kč|руб))/i;
  // The number, the cents and the currency may be separate elements.
  const isPrice = (e) => clean(e.textContent).length < 30 && PRICE.test(clean(e.textContent));

  /** What there is in a section, for telling its kind. */
  function insideOf(e) {
    const all = [...e.querySelectorAll('*')].filter(visible);
    const count = (selector) => all.filter((c) => c.matches(selector)).length;
    const r = e.getBoundingClientRect();
    const pictures = all.filter((c) => c.matches('img, picture > img, video') || pictureOf(c)).map((c) => c.getBoundingClientRect());
    const row = [e, ...all].map((c) => kids(c)).find((cells) => {
      if (cells.length !== 2) return false;
      const [a, b] = cells.map((c) => c.getBoundingClientRect());
      return a.right <= b.left + 4 && Math.min(a.width, b.width) >= r.width * 0.15 && Math.min(a.height, b.height) >= 100 && a.top < b.bottom && b.top < a.bottom;
    });
    const showsPicture = (c) => c.matches('img, video') || pictureOf(c) || c.querySelector('img, video');
    return {
      expanders: count('details, [aria-expanded][aria-controls], h2 [aria-expanded], h3 [aria-expanded], h4 [aria-expanded]'),
      fields: count('input:not([type=hidden], [type=search], [type=checkbox], [type=radio], [type=submit]), textarea, select'),
      emailOnly: count('input[type=email]') === 1 && count('input:not([type=hidden], [type=submit], [type=checkbox]), textarea, select') === 1,
      prices: all.filter((c) => isPrice(c) && ![...c.children].some(isPrice)).length,
      numbers: all.filter((c) => /^[+~<>]?\d[\d\s.,]*\s?[+%kmкм]?$/i.test(ownText(c)) && parseFloat(getComputedStyle(c).fontSize) >= 32).length,
      frames: [...e.querySelectorAll('iframe')].filter(visible).map((f) => { try { return new URL(f.src).hostname; } catch { return ''; } }).filter(Boolean),
      map: count('.gm-style, .leaflet-container, .mapboxgl-map') > 0,
      video: count('video') > 0,
      logos: pictures.length >= 4 && pictures.every((p) => p.width <= 260 && p.height <= 140),
      pictures: pictures.length,
      split: Boolean(row) && showsPicture(row[0]) !== showsPicture(row[1]),
      links: count('a[href]'),
      buttons: count('button, [role=button], a[class*=btn i], a[class*=button i]'),
      copyright: /©|\bcopyright\b/i.test(e.textContent),
      table: count('table') > 0,
      tabs: count('[role=tablist]') > 0,
      canvas: count('canvas') > 0,
      lacks: [...new Set(all.filter((c) => c.getBoundingClientRect().width * c.getBoundingClientRect().height >= 10000).flatMap(lackOf))],
    };
  }

  const texts = [];
  const images = [];
  const buttons = [];
  // An outline is a border or an inner shadow without blur.
  const outlineOf = (s) => {
    if (parseFloat(s.borderTopWidth) > 0) return `${s.borderTopWidth} ${rgb(s.borderTopColor)}`;
    const [, color, size] = s.boxShadow.match(/^(rgba?\([^)]*\)) 0px 0px 0px (\d+(?:\.\d+)?px) inset$/) ?? [];
    return color && !clear(color) ? `${size} ${rgb(color)}` : null;
  };
  const grids = [];
  // The row of a question: up from the button, which may be only its sign, while nothing else is written in it.
  const questionRow = (button) => {
    const words = (e) => clean(e.innerText);
    let row = button;
    while (!/\p{L}/u.test(words(row)) && row.parentElement) row = row.parentElement;
    while (row.parentElement && words(row.parentElement) === words(row)) row = row.parentElement;
    return row;
  };
  const staysOnScreen = (e) => {
    for (let c = e; c && c !== document.body; c = c.parentElement) if (getComputedStyle(c).position === 'sticky') return true;
    return false;
  };
  const questions = [...document.querySelectorAll('summary, [aria-expanded][aria-controls], h2 [aria-expanded], h3 [aria-expanded], h4 [aria-expanded]')]
    .filter((e) => visible(e) && sectionOf(e) >= 0)
    .map((e) => ({ text: clean(questionRow(e).innerText).slice(0, 300), width: round(questionRow(e).getBoundingClientRect().width), section: sectionOf(e) }));
  for (const e of document.querySelectorAll('body *')) {
    if (e.matches('script, style, noscript, template') || e.closest('.gm-style, .leaflet-container, .mapboxgl-map') || !visible(e) || unseen(e)) continue;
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
        size, line, weight: Number(s.fontWeight), family: s.fontFamily, transform: s.textTransform, spacing: parseFloat(s.letterSpacing) || 0, color: rgb(s.color), align: s.textAlign, italic: s.fontStyle === 'italic', ...(staysOnScreen(e) ? { sticky: true } : {}),
      });
    }
    if (e.matches('img') || pictureOf(e)) {
      images.push({ src: e.currentSrc || e.src || s.backgroundImage.match(/url\("?(.*?)"?\)/)?.[1], alt: e.alt ?? '', ...rect, section, radius: s.borderTopLeftRadius, fit: e.matches('img') ? s.objectFit : s.backgroundSize, css: cssOf(e) });
    }
    if (e.matches('button, [role=button], a') && (!clear(s.backgroundColor) || outlineOf(s)) && rect.height >= 24 && clean(e.textContent)) {
      buttons.push({ text: clean(e.textContent).slice(0, 80), ...rect, section, radius: s.borderTopLeftRadius, border: outlineOf(s), background: clear(s.backgroundColor) ? null : rgb(s.backgroundColor), color: rgb(s.color), size: parseFloat(s.fontSize), weight: Number(s.fontWeight), css: cssOf(e) });
    }
    const cells = section >= 0 ? kids(e).map((c) => {
      const r = c.getBoundingClientRect();
      const [before, after] = roomOf(c);
      return { left: r.left + before, right: r.right - after, width: r.width - before - after, top: r.top, bottom: r.bottom, height: r.height };
    }) : [];
    if (cells.length >= 2 && cells.every((c) => c.width >= 80 && c.height >= 60 && Math.abs(c.width - cells[0].width) <= 4) && (cells.length > 2 || cells[1].top < cells[0].bottom)) {
      const row = cells.filter((c) => Math.abs(c.top - cells[0].top) <= 4);
      const shown = row.filter((c) => c.left >= -4 && c.right <= view + 4);
      grids.push({ section, columns: Math.max(1, shown.length), items: cells.length, itemWidth: round(cells[0].width), gap: row.length > 1 ? round(row[1].left - row[0].right) : round(cells[1].top - cells[0].bottom), scrolls: shown.length < row.length, card: cardOf(kids(e)[0]), ...rect });
    }
  }

  return {
    width: view,
    height: innerHeight,
    pageHeight: document.documentElement.scrollHeight,
    background: backgroundOf(document.body).background,
    overflow: document.documentElement.scrollWidth > view + 1,
    header: headerElement ? { ...box(headerElement.getBoundingClientRect()), row: rowOf(headerElement), items: headerItems(headerElement) } : null,
    sections: sectionElements.map((e, index) => {
      const r = e.getBoundingClientRect();
      const [left, right] = contentOf(e);
      const inside = texts.filter((t) => t.section === index && t.x < view && t.x + t.width > 0);
      const largest = inside.reduce((best, t) => (!best || t.size > best.size + 1 ? t : best), null);
      const style = getComputedStyle(e);
      const waiting = waitingSlides(e);
      return {
        title: (largest?.text ?? '').slice(0, 80), tag: e.tagName.toLowerCase(), y: round(r.top + scrollY), height: round(r.height),
        ...backgroundOf(e), content: { x: round(left), width: round(right - left) }, css: cssOf(e), slides: Math.max(slidesOf(e), waiting.length), ...(waiting.length ? { slidePictures: slidePicturesOf(waiting) } : {}), inside: insideOf(e), padding: [round(parseFloat(style.paddingTop)), round(parseFloat(style.paddingBottom))],
      };
    }),
    texts, images, buttons, grids, questions,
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
  const wide = views[2560] ?? usual;
  const left = [...(wide.header?.items ?? [])];
  const row = usual.header?.row;
  const wideRow = wide.header?.row;
  // A row that grows up to a limit carries its parts along, so they are placed by the row and not by the screen.
  const limited = Boolean(row && wideRow) && wideRow.width - row.width > NEAR && anchorOf(viewOf(usual, row), viewOf(wide, wideRow)) === 'center';
  const inRow = (snapshot, item) => (limited ? { x: item.x - snapshot.header.row.x, width: item.width, view: snapshot.header.row.width } : viewOf(snapshot, item));
  const items = (usual.header?.items ?? []).map((item) => {
    const at = left.findIndex((other) => other.kind === item.kind && other.text === item.text);
    const pair = at < 0 ? undefined : left.splice(at, 1)[0];
    return { ...item, anchor: pair ? anchorOf(inRow(usual, item), inRow(wide, pair)) : null };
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
  const menu = pageMenuOf(usual);
  return {
    pageMenu: menu && { items: menu.texts.map((t) => t.text), section: menu.section, sticky: menu.texts.some((t) => t.sticky) },
    header: usual.header && { ...usual.header, ...(limited ? { maxWidth: wideRow.width } : {}), items },
    sections: usual.sections.map(({ inside, ...section }, index) => {
      const pair = wider[index];
      const anchor = pair ? anchorOf(viewOf(usual, section.content), viewOf(wide, pair.content)) : null;
      const grown = taller[index] ? taller[index].height - section.height : 0;
      const facts = { ...section, inside, pageMenu: menu?.section === index, first: usual.sections.slice(0, index).every((s) => s.height < 100), last: index === usual.sections.length - 1, view: usual, grids: usual.grids.filter((g) => g.section === index), texts: usual.texts.filter((t) => t.section === index && t.x < usual.width && t.x + t.width > 0) };
      return { ...section, ...kindOf(facts), anchor, ...(anchor === 'center' ? { maxWidth: pair.content.width } : {}), fullScreen: tall ? Math.abs(grown - (tall.height - usual.height)) <= NEAR : null };
    }),
  };
}
