#!/usr/bin/env node
// Lays out the header and footer of a pulled page with the editor's own templates.
// Run with the repository's tsx: $STOREFRONT_REPO/poc/node_modules/.bin/tsx zones.mjs page.json zones.json
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const repo = process.env.STOREFRONT_REPO;
const [pageFile, specFile] = process.argv.slice(2);
const stop = (message) => {
  console.error(message);
  process.exit(1);
};
if (!repo || !pageFile || !specFile) stop('Usage: STOREFRONT_REPO=<checkout> tsx zones.mjs page.json zones.json');

const source = (name) => import(pathToFileURL(join(repo, 'poc/packages/block-schema/src', name)).href);
const { HEADER_TEMPLATES, FOOTER_TEMPLATES, headerFrom, footerFrom, zoneContentOf } = await source('zone-templates.ts');
const { validatePage } = await source('validate.ts');

const page = JSON.parse(readFileSync(pageFile, 'utf8'));
const spec = JSON.parse(readFileSync(specFile, 'utf8'));

const ROW = { header: ['maxWidth', 'padding', 'gap', 'minHeight'], footer: ['maxWidth', 'gap'] };

function setRow(zone, part, { maxWidth, ...first }) {
  const known = ROW[part];
  const unknown = Object.keys(first).filter((key) => !known.includes(key));
  if (unknown.length) stop(`${part}.row: ${unknown.join(', ')} is not known; a ${part} takes ${known.join(', ')}`);
  Object.assign(zone.props.children[0].props, first);
  if (maxWidth) for (const band of zone.props.children) Object.assign(band.props, { maxWidth, margin: '0 auto', widthMode: 'fixed', width: '100%' });
  return zone;
}

const NAMES = { instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', linkedin: 'LinkedIn', mail: 'E-mail', phone: 'Phone' };

// A social link is an ordinary icon (or a whole block of the page, passed as it is).
const socialBlock = (item, i) => (item.type ? item : {
  type: 'Icon',
  props: { id: `site-footer-social-${i + 1}`, icon: item.icon, ariaLabel: item.label ?? NAMES[item.icon] ?? item.icon, onClick: { kind: 'link', href: item.href, newTab: true } },
});

function build(part, make, templates, old) {
  const { template, settings, cartIcon, button, row, ...said } = spec[part];
  if (!templates.includes(template)) stop(`${part}.template: one of ${templates.join(', ')}`);
  const content = {
    languages: false,
    contacts: false,
    logoHeight: 40,
    ...(old?.content.social ? { social: old.content.social } : {}),
    ...said,
    ...(said.social ? { social: said.social.map(socialBlock) } : {}),
    ...(old?.content.menus || said.menus ? { menus: { ...old?.content.menus, ...said.menus } } : {}),
    ...(cartIcon ? { cart: { icon: cartIcon } } : {}),
    ...(button ? { button: { text: button.text, ...(button.href ? { onClick: { kind: 'link', href: button.href } } : {}) } } : {}),
  };
  try {
    const zone = make(template, content, settings);
    return row ? setRow(zone, part, row) : zone;
  } catch (error) {
    stop(`${part}: ${error.message}`);
  }
}

const zoneId = (part) => `site-${part}`;
for (const [part, make, templates] of [['header', headerFrom, HEADER_TEMPLATES], ['footer', footerFrom, FOOTER_TEMPLATES]]) {
  if (!spec[part]) continue;
  const at = page.content.findIndex((node) => node.props.id === zoneId(part));
  const old = at >= 0 ? zoneContentOf(page.content[at]) : undefined;
  const zone = build(part, make, templates, old);
  if (old) {
    for (const lost of old.own) console.error(`${part}: no place in a template, removed: ${lost.type} ${lost.props.id}`);
    page.content[at] = zone;
  } else if (part === 'header') page.content.unshift(zone);
  else page.content.push(zone);
}
if (spec.nav?.social) stop('nav.social: social links are blocks of the footer, put them in footer.social');
if (spec.nav) page.root.props.siteNav = { main: [], footer: [], legal: [], ...page.root.props.siteNav, ...spec.nav };

// Only what was written here: the sections go by their editor names, which the server translates on save.
const written = page.content.filter((node) => Object.keys(spec).includes(node.props.id.replace('site-', '')));
const result = validatePage({ root: page.root, content: written });
if (!result.ok) stop(result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n'));
writeFileSync(pageFile, JSON.stringify(page, null, 2));
console.log('header and footer written');
