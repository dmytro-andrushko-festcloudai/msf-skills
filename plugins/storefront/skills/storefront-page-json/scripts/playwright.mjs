// The skill has no dependencies of its own: Playwright comes from the storefront checkout.
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

function find(from) {
  for (let dir = resolve(from); ; dir = dirname(dir)) {
    for (const candidate of [join(dir, 'node_modules/playwright/index.mjs'), join(dir, 'poc/node_modules/playwright/index.mjs')]) {
      if (existsSync(candidate)) return candidate;
    }
    if (dirname(dir) === dir) throw new Error('Playwright not found: run from the storefront repository, or set STOREFRONT_REPO');
  }
}

export const { chromium } = await import(pathToFileURL(find(process.env.STOREFRONT_REPO ?? process.cwd())).href);
