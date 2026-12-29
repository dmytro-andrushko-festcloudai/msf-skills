#!/usr/bin/env node
// Lays out the header and footer of a pulled page with the editor's own templates.
// Run with the repository's tsx: $STOREFRONT_REPO/msf/node_modules/.bin/tsx zones.mjs page.json zones.json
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

const source = (name) => import(pathToFileURL(join(repo, 'msf/packages/block-schema/src', name)).href);
const { HEADER_TEMPLATES, FOOTER_TEMPLATES, headerFrom, footerFrom, zoneContentOf } = await source('zone-templates.ts');
const { CART_PROPS, LOGO_PROPS } = await source('site-elements.ts');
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

const MENUS = { header: ['main'], footer: ['footer', 'legal'] };
const LINK_LOOK = ['color', 'variant', 'weight', 'padding', 'margin', 'bgColor', 'borderColor', 'borderRadius', 'customCss'];
const SUBMENU_LOOK = ['color', 'variant', 'weight'];

const pick = (props, keys) => Object.fromEntries(Object.entries(props ?? {}).filter(([key]) => keys.includes(key)));
const linkBlock = (id, { label, href }, look) => ({ type: 'Link', props: { id, ...look, text: label, onClick: { kind: 'link', href } } });

// A header holds its groups as submenus, a footer as columns under a heading.
function itemBlock(part, id, item, look) {
  if (!item.children?.length) return linkBlock(id, item, look);
  if (item.href && !item.children.some(({ href }) => href === item.href)) console.error(`${part}: "${item.label}" only opens its list, so ${item.href} is not linked; add it as the first link of the list`);
  const links = item.children.map((child, i) => linkBlock(`${id}-${i + 1}`, child, look));
  if (part === 'header') return { type: 'Submenu', props: { id, ...pick(look, SUBMENU_LOOK), text: item.label, children: links } };
  const heading = { type: 'Text', props: { id: `${id}-title`, text: item.label, variant: 'body-sm', weight: 'semibold' } };
  return { type: 'Stack', props: { id, direction: 'column', gap: '8px', children: [heading, ...links] } };
}

const relook = (node, look) => {
  const own = node.type === 'Link' ? look : node.type === 'Submenu' ? pick(look, SUBMENU_LOOK) : {};
  const children = node.props.children?.map((child) => relook(child, look));
  return { ...node, props: { ...node.props, ...own, ...(children ? { children } : {}) } };
};

const firstLink = (nodes) => nodes.reduce((found, node) => found ?? (node.type === 'Link' ? node : firstLink(node.props.children ?? [])), undefined);

// The words of a menu come from nav and its look from menus; what was not said stays as the page had it.
function menuOf(part, name, items, said, old) {
  if (!items && !said) return old;
  const unknown = Object.keys(said ?? {}).filter((key) => !['gap', 'link'].includes(key));
  if (unknown.length) stop(`${part}.menus.${name}: ${unknown.join(', ')} is not known; a menu takes gap, link`);
  const unfit = Object.keys(said?.link ?? {}).filter((key) => !LINK_LOOK.includes(key));
  if (unfit.length) stop(`${part}.menus.${name}.link: ${unfit.join(', ')} is not known; a link takes ${LINK_LOOK.join(', ')}`);
  const look = { ...pick(firstLink(old?.links ?? [])?.props, LINK_LOOK), ...said?.link };
  const links = items
    ? items.map((item, i) => itemBlock(part, `site-${part}-${name}-${i + 1}`, item, look))
    : (old?.links ?? []).map((node) => relook(node, said?.link ?? {}));
  const row = { ...old?.look, ...(said?.gap ? { gap: said.gap } : {}) };
  return { links, ...(Object.keys(row).length ? { look: row } : {}) };
}

function build(part, make, templates, old) {
  const { template, settings, cartIcon, button, row, logoHeight, menus, social, ...said } = spec[part];
  if (!templates.includes(template)) stop(`${part}.template: one of ${templates.join(', ')}`);
  const strange = Object.keys(menus ?? {}).filter((name) => !MENUS[part].includes(name));
  if (strange.length) stop(`${part}.menus: ${strange.join(', ')} is not known; a ${part} has ${MENUS[part].join(', ')}`);
  const content = { languages: false, contacts: false, ...old?.content, ...said };
  const logo = logoHeight ? { ...(content.logo ?? LOGO_PROPS), heightMode: 'fixed', height: `${logoHeight}px` } : content.logo;
  if (logo) content.logo = logo;
  if (social) content.social = social.map(socialBlock);
  if (part === 'header') {
    if (cartIcon) content.cart = { type: 'Icon', props: { ...(content.cart?.type === 'Icon' ? content.cart.props : CART_PROPS), icon: cartIcon } };
    else delete content.cart;
    if (button) content.button = { text: button.text, ...(button.href ? { onClick: { kind: 'link', href: button.href } } : {}) };
    else delete content.button;
  }
  for (const name of MENUS[part]) {
    const key = { main: 'menu', footer: 'links', legal: 'legal' }[name];
    const menu = menuOf(part, name, spec.nav?.[name], menus?.[name], old?.content[key]);
    if (menu) content[key] = menu;
  }
  try {
    const zone = make(template, content, settings);
    return row ? setRow(zone, part, row) : zone;
  } catch (error) {
    stop(`${part}: ${error.message}`);
  }
}

const strangeNav = Object.keys(spec.nav ?? {}).filter((name) => name !== 'social' && !Object.values(MENUS).flat().includes(name));
if (spec.nav?.social) stop('nav.social: social links are blocks of the footer, put them in footer.social');
if (strangeNav.length) stop(`nav: ${strangeNav.join(', ')} is not known; nav takes main, footer, legal`);
for (const [part, names] of Object.entries(MENUS)) {
  if (!spec[part] && names.some((name) => spec.nav?.[name])) stop(`nav.${names.join(', nav.')}: the links are blocks of the ${part}, so say its template in ${part}`);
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

// Only what was written here: the sections go by their editor names, which the server translates on save.
const written = page.content.filter((node) => Object.keys(spec).includes(node.props.id.replace('site-', '')));
const result = validatePage({ root: page.root, content: written });
if (!result.ok) stop(result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n'));
writeFileSync(pageFile, JSON.stringify(page, null, 2));
console.log('header and footer written');
