#!/usr/bin/env node
// Gives the product lists of a pulled page one of the editor's ready cards.
// Run with the repository's tsx: $STOREFRONT_REPO/poc/node_modules/.bin/tsx cards.mjs page.json cards.json
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const repo = process.env.STOREFRONT_REPO;
const [pageFile, specFile] = process.argv.slice(2);
const stop = (message) => {
  console.error(message);
  process.exit(1);
};
if (!repo || !pageFile || !specFile) stop('Usage: STOREFRONT_REPO=<checkout> tsx cards.mjs page.json cards.json');

const source = (name) => import(pathToFileURL(join(repo, 'poc/packages/block-schema/src', name)).href);
const { CARD_TEMPLATES, cardFrom } = await source('card-templates.ts');
const { validatePage } = await source('validate.ts');

const page = JSON.parse(readFileSync(pageFile, 'utf8'));
const spec = JSON.parse(readFileSync(specFile, 'utf8'));

const lists = [];
const find = (node, top) => {
  if (node.type === 'ProductList') lists.push({ node, top });
  else for (const child of node.props.children ?? []) find(child, top);
};
for (const node of page.content) find(node, node);

const unknownList = Object.keys(spec).filter((id) => id !== '*' && !lists.some(({ node }) => node.props.id === id));
if (unknownList.length) stop(`No product list ${unknownList.join(', ')} on this page; it has ${lists.map(({ node }) => node.props.id).join(', ') || 'none'}`);

const turnsPages = (node) => ['pages', 'more'].includes(node.props.kind) || (node.props.children ?? []).some(turnsPages);

// The search, sorting and page buttons of a list stay; a first card stands above the page buttons.
function placeCard(list, card) {
  const around = list.props.children ?? [];
  const old = around.findIndex((child) => child.type === 'ProductCard');
  const pages = around.findIndex(turnsPages);
  if (old >= 0) console.error(`${list.props.id}: its card was replaced`);
  const at = old >= 0 ? old : pages >= 0 ? pages : around.length;
  list.props.children = around.toSpliced(at, old >= 0 ? 1 : 0, card);
}

const written = new Set();
for (const { node, top } of lists) {
  const said = spec[node.props.id] ?? spec['*'];
  if (!said) continue;
  const { template, addToCart, ...rest } = said;
  if (Object.keys(rest).length) stop(`${node.props.id}: ${Object.keys(rest).join(', ')} is not known; a card takes template and addToCart`);
  if (!CARD_TEMPLATES.includes(template)) stop(`${node.props.id}: template is one of ${CARD_TEMPLATES.join(', ')}`);
  if (template === 'classic' && !addToCart) stop(`${node.props.id}: classic has a button, give its words in addToCart, in the language of the page`);
  placeCard(node, cardFrom(template, node.props.id, { addToCart: addToCart ?? '' }));
  written.add(top);
}

// Only what was written here: the sections go by their editor names, which the server translates on save.
const result = validatePage({ root: page.root, content: [...written] });
if (!result.ok) stop(result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n'));
writeFileSync(pageFile, JSON.stringify(page, null, 2));
console.log(`cards written: ${written.size ? Object.keys(spec).join(', ') : 'none'}`);
