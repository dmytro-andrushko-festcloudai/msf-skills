// Makes the downloaded pictures of a reference small enough for the media library: WebP, and a PNG favicon.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from '../../storefront-page-json/scripts/playwright.mjs';
import { pictureNames } from './picture-names.mjs';

const [from, to] = process.argv.slice(2);
if (!to) throw new Error('Usage: pictures.mjs <downloaded-dir> <out-dir>   (a file called favicon.* becomes favicon.png)');
const MIME = { '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.avif': 'image/avif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const WIDEST = 2560;

mkdirSync(to, { recursive: true });
const files = readdirSync(from).filter((name) => MIME[extname(name).toLowerCase()]).sort();
const names = pictureNames(files);
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
for (const [index, name] of files.entries()) {
  const icon = names[index] === 'favicon';
  const vector = extname(name).toLowerCase() === '.svg';
  const src = `data:${MIME[extname(name).toLowerCase()]};base64,${readFileSync(join(from, name)).toString('base64')}`;
  const [data, width, height] = await page.evaluate(async ({ src, icon, vector, widest }) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    let { naturalWidth: w, naturalHeight: h } = image;
    // A drawing has no size of its own worth keeping: it is drawn sharp enough for twice its usual place.
    const target = icon ? 128 : vector ? Math.max(w, 600) : Math.min(w, widest);
    [w, h] = [target, icon ? target : Math.round((h * target) / w)];
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    canvas.getContext('2d').drawImage(image, 0, 0, w, h);
    return [canvas.toDataURL(icon ? 'image/png' : 'image/webp', 0.86), w, h];
  }, { src, icon, vector, widest: WIDEST });
  const out = `${names[index]}.${icon ? 'png' : 'webp'}`;
  writeFileSync(join(to, out), Buffer.from(data.split(',')[1], 'base64'));
  console.log(`${name} -> ${out} ${width}x${height}`);
}
await browser.close();
