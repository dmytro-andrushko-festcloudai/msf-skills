// Reads a reference site: screenshots, text styles, colours, pictures, links and the font files it loads.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '../../storefront-page-json/scripts/playwright.mjs';

const [out, ...urls] = process.argv.slice(2);
if (!out || !urls.length) throw new Error('Usage: capture.mjs <out-dir> <url> [url ...]');
mkdirSync(join(out, 'fonts'), { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
const fonts = new Map();
const faces = new Map();

for (const [index, url] of urls.entries()) {
  const path = new URL(url).pathname.replace(/\W+/g, '-').replace(/^-|-$/g, '') || 'home';
  const dir = join(out, `${String(index + 1).padStart(2, '0')}-${path}`.slice(0, 60));
  mkdirSync(dir, { recursive: true });
  for (const [device, width] of [['desktop', 1440], ['mobile', 390]]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.on('response', async (response) => {
      if (response.request().resourceType() !== 'font' || fonts.has(response.url())) return;
      const name = `${fonts.size + 1}-${new URL(response.url()).pathname.split('/').pop()}`.slice(0, 80);
      fonts.set(response.url(), name);
      try {
        writeFileSync(join(out, 'fonts', name), await response.body());
      } catch {
        fonts.delete(response.url());
      }
    });
    await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch((e) => console.log(`${url}: ${e.message.split('\n')[0]}`));
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < height; y += 600) {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await page.waitForTimeout(120);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(dir, `${device}.png`), fullPage: true });
    if (device === 'desktop') {
      const data = await page.evaluate(() => {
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
          if (!visible(e)) continue;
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
      });
      for (const face of data.faces) faces.set(JSON.stringify(face), face);
      writeFileSync(join(dir, 'page.json'), JSON.stringify(data, null, 2));
      console.log(`${dir}: ${data.text.length} texts, ${data.images.length} pictures, ${data.links.length} links`);
    }
    await page.close();
  }
}
writeFileSync(join(out, 'fonts.json'), JSON.stringify({ files: Object.fromEntries(fonts), faces: [...faces.values()] }, null, 2));
console.log(`fonts: ${fonts.size} files`);
await browser.close();
