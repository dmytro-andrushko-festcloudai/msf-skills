// Flattens layered artwork into single pictures. Spec: { "<name>": { "width", "height", "type": "png" | "jpeg", "html" } },
// where html positions <img src="file-in-assets-dir"> absolutely, with the crop percentages of the design.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from './playwright.mjs';

const [spec, assets, out] = process.argv.slice(2);
if (!out) throw new Error('Usage: compose.mjs <spec.json> <assets-dir> <out-dir>');
mkdirSync(out, { recursive: true });
const base = pathToFileURL(resolve(assets) + '/').href;

const browser = await chromium.launch({ channel: 'chrome' });
for (const [name, { width, height, type = 'png', html }] of Object.entries(JSON.parse(readFileSync(spec, 'utf8')))) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, javaScriptEnabled: false });
  const file = join(resolve(out), `${name}.html`);
  writeFileSync(file, `<!doctype html><base href="${base}"><body style="margin:0;width:${width}px;height:${height}px;position:relative;overflow:hidden">${html}`);
  await page.goto(pathToFileURL(file).href);
  const target = join(out, `${name}.${type === 'jpeg' ? 'jpg' : 'png'}`);
  await page.screenshot({ path: target, type, omitBackground: type === 'png', ...(type === 'jpeg' ? { quality: 86 } : {}) });
  console.log(target);
  await page.close();
}
await browser.close();
