import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const run = (...args) => spawnSync('node', [fileURLToPath(new URL('../scripts/compare.mjs', import.meta.url)), ...args], { encoding: 'utf8', env: { ...process.env, STOREFRONT_URL: 'https://shop.example.com' } });

test('our page is taken from a local dev server only', () => {
  const { status, stderr } = run('ref/01-home', 'shop', 'home', 'out');
  assert.equal(status, 1);
  assert.match(stderr, /Only a local dev server is allowed, not shop\.example\.com/);
});

test('says what it needs', () => {
  assert.match(run('ref/01-home').stderr, /Usage: compare\.mjs/);
});
