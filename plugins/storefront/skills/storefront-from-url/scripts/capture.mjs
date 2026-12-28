// Reads a reference site: measurements and screenshots at four widths, popups, header behaviour, colours, links and the font files it loads.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '../../storefront-page-json/scripts/playwright.mjs';
import { refusePrivate } from './address.mjs';
import { fontKind } from './fonts.mjs';
import { pool } from './pool.mjs';
import { statesOf } from './states.mjs';
import { visit } from './visit.mjs';

// Somebody's site is being read: not more than this many of its pages at a time.
const PAGES_AT_ONCE = 3;
const [out, ...urls] = process.argv.slice(2);
if (!out || !urls.length) throw new Error('Usage: capture.mjs <out-dir> <url> [url ...]');
for (const url of urls) await refusePrivate(url);
mkdirSync(join(out, 'fonts'), { recursive: true });

/** Runs inside the page. */
function facts() {
  const visible = (e) => {
    const r = e.getBoundingClientRect();
    const s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && Number(s.opacity) > 0;
  };
  const text = [];
  const colors = {};
  const count = (group, value, weight) => {
    if (value === 'rgba(0, 0, 0, 0)') return;
    (colors[group] ??= {})[value] = (colors[group][value] ?? 0) + Math.round(weight);
  };
  for (const e of document.querySelectorAll('body *')) {
    if (!visible(e) || e.closest('.gm-style, .leaflet-container, .mapboxgl-map')) continue;
    const s = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    count('background', s.backgroundColor, r.width * r.height);
    if (e.matches('button, [class*=btn], [class*=button]')) count('button', s.backgroundColor, 1);
    const own = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim();
    if (!own) continue;
    count('text', s.color, own.length);
    const size = parseFloat(s.fontSize);
    text.push({
      tag: (e.closest('h1,h2,h3,h4,h5,h6') ?? e).tagName.toLowerCase(),
      family: s.fontFamily,
      size,
      line: s.lineHeight === 'normal' ? Math.round(size * 1.2) : parseFloat(s.lineHeight),
      weight: Number(s.fontWeight),
      transform: s.textTransform,
      spacing: parseFloat(s.letterSpacing) || 0,
      color: s.color,
      chars: own.length,
      value: own.slice(0, 300),
    });
  }
  const faces = [];
  for (const sheet of document.styleSheets) {
    let rules = [];
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of rules) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const get = (name) => rule.style.getPropertyValue(name);
      faces.push({ family: get('font-family'), weight: get('font-weight'), style: get('font-style'), range: get('unicode-range'), src: get('src').slice(0, 400) });
    }
  }
  return {
    url: location.href,
    title: document.title,
    description: document.querySelector('meta[name=description]')?.content ?? '',
    bodyBackground: getComputedStyle(document.body).backgroundColor,
    text,
    colors,
    faces,
    icons: [...document.querySelectorAll('link[rel~=icon], link[rel=apple-touch-icon], link[rel=apple-touch-icon-precomposed]')]
      .map((l) => ({ href: l.href, rel: l.rel, sizes: l.getAttribute('sizes') ?? '', type: l.type }))
      .concat({ href: new URL('/favicon.ico', location.href).href, rel: 'default', sizes: '', type: '' }),
    links: [...document.querySelectorAll('a[href]')].map((a) => ({ href: a.href, text: a.textContent.trim().slice(0, 80) })),
    images: [...document.images].filter(visible).map((i) => ({ src: i.currentSrc || i.src, alt: i.alt, width: Math.round(i.getBoundingClientRect().width), height: Math.round(i.getBoundingClientRect().height) })),
  };
}

const browser = await chromium.launch({ channel: 'chrome' });
const fonts = new Map();
const faces = new Map();
const failed = [];
let fontCount = 0;

async function keepFont(response) {
  if (response.request().resourceType() !== 'font' || fonts.has(response.url())) return;
  const name = `${++fontCount}-${new URL(response.url()).pathname.split('/').pop()}`.slice(0, 80);
  fonts.set(response.url(), name);
  const data = await response.body().catch(() => null);
  if (data && fontKind(data)) writeFileSync(join(out, 'fonts', name), data);
  else fonts.delete(response.url());
}

const shortly = (section) => `${section.title.slice(0, 40) || '(no title)'} [${section.kind} -> ${section.use}${section.missing.length ? `; not possible: ${section.missing.join(', ')}` : ''}]: ${section.fullScreen ? 'as tall as the screen' : `${section.height}px`}, ${section.anchor === 'center' ? `content up to ${section.maxWidth}px` : section.anchor ?? 'not matched'}`;

async function capture(url, index) {
  const lines = [];
  const path = new URL(url).pathname.replace(/\W+/g, '-').replace(/^-|-$/g, '') || 'home';
  const dir = join(out, `${String(index + 1).padStart(2, '0')}-${path}`.slice(0, 60));
  let seen;
  try {
    seen = await visit(browser, url, { publicOnly: true, onResponse: keepFont, extra: (page) => page.evaluate(facts) });
  } catch (error) {
    failed.push(url);
    console.error(`${url}: ${error.message.split('\n')[0]}`);
    return lines;
  }
  // Looked at apart from the measuring: a filled cart would change what is measured.
  const { shots: stateShots, ...states } = await statesOf(browser, url).catch((error) => {
    console.error(`${url}: the cart and the pointer were not looked at: ${error.message.split('\n')[0]}`);
    return { shots: {} };
  });
  mkdirSync(dir, { recursive: true });
  Object.assign(seen.shots, stateShots);
  for (const [name, png] of Object.entries(seen.shots)) writeFileSync(join(dir, `${name}.png`), png);
  const { extra: data, views, layout, popups, headerStates } = seen;
  // The same text on the smaller screens tells its sizes there.
  for (const text of data.text) {
    text.sizes = {};
    for (const width of [768, 390]) {
      const same = views[width].texts.find((t) => t.text === text.value.replace(/\s+/g, ' ') && t.family === text.family);
      if (same) text.sizes[width] = [same.size, same.line];
    }
  }
  for (const face of data.faces) faces.set(JSON.stringify(face), face);
  writeFileSync(join(dir, 'page.json'), JSON.stringify({ ...data, layout, popups, headerStates, states, views }, null, 2));

  lines.push(`${dir}: ${data.text.length} texts, ${data.images.length} pictures, ${data.links.length} links`);
  if (layout.header) lines.push(`  header ${layout.header.height}px, ${headerStates.behaviour.headerScroll}${headerStates.behaviour.overFirstSection ? ', over the first section' : ''}: ${layout.header.items.map((i) => `${i.text || i.kind} ${i.anchor ?? '?'}`).join(', ')}`);
  for (const section of layout.sections) lines.push(`  ${shortly(section)}`);
  if (states.cart) lines.push(states.cart.badge ? `  cart with a product: the number ${states.cart.badge.width}px, ${Math.round(states.cart.badge.outside * 100)}% of it outside the icon (cart-filled.png)` : '  no number appeared on the cart');
  for (const [name, changes] of Object.entries(states.hover ?? {})) if (Object.keys(changes).length) lines.push(`  under the pointer, ${name}: ${Object.entries(changes).map(([p, v]) => `${p}: ${v}`).join('; ')}`);
  for (const picture of states.pictures ?? []) lines.push(`  picture ${picture.file}.png: ${picture.width}x${picture.height}${picture.coloured ? ', in colour' : ''}${picture.href ? `, opens ${picture.href}` : ''}`);
  for (const popup of popups) lines.push(popup.kind === 'cookies' ? '  cookie notice: do not copy' : `  popup ${popup.views[1440].width}x${popup.views[1440].height}`);
  for (const view of Object.values(views)) if (view.overflow) lines.push(`  scrolls sideways at ${view.width}px`);
  return lines;
}

for (const lines of await pool(urls, PAGES_AT_ONCE, capture)) for (const line of lines) console.log(line);
writeFileSync(join(out, 'fonts.json'), JSON.stringify({ files: Object.fromEntries(fonts), faces: [...faces.values()] }, null, 2));
console.log(`fonts: ${fonts.size} files`);
await browser.close();
if (failed.length) process.exitCode = 1;
