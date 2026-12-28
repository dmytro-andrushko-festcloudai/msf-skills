// What a section of any site is, and which of our blocks takes its place. Goes by what is in it, never by class names or words of one site.

/** Tried in order: the first that fits wins, so the telling signs come before the loose ones. Every kind but the footer is a Section holding `blocks`. */
const KINDS = [
  ['footer', (s) => s.last && (s.tag === 'footer' || s.inside.copyright || (s.height < s.view.height && s.inside.fields < 2 && !s.grids.length)), []],
  ['announcement', (s) => s.first && s.height < 100 && s.texts.every((t) => t.size < 24), ['Text']],
  ['faq', (s) => s.inside.expanders >= 2 && s.inside.prices < 3, ['Text', 'Accordion']],
  ['products', (s) => s.inside.prices >= 3 && s.inside.links >= 3 && s.inside.prices >= (s.grids[0]?.items ?? 3) / 2, ['Text', 'ProductList']],
  ['newsletter', (s) => s.inside.emailOnly, ['Text', 'Form']],
  ['form', (s) => s.inside.fields >= 2, ['Text', 'Form']],
  ['hero', (s) => s.first && (s.height >= s.view.height * 0.4 || s.picture) && (s.picture || s.slides > 1 || s.texts.some((t) => t.size >= 32)), ['Text', 'Button']],
  ['stats', (s) => s.inside.numbers >= 3, ['Grid', 'Stack', 'Text']],
  ['logos', (s) => s.inside.logos && s.texts.length <= 2, ['Text', 'Grid', 'Image']],
  ['gallery', (s) => s.inside.pictures >= 3 && s.texts.length <= 2, ['Text', 'Grid', 'Image']],
  ['split', (s) => s.inside.split && !s.grids.some((g) => g.items >= 3), ['Grid', 'Image', 'Stack', 'Text', 'Button']],
  ['cards', (s) => s.grids.some((g) => g.items >= 2), ['Text', 'Grid', 'Stack', 'Image']],
  ['embed', (s) => s.inside.map || s.inside.frames.length > 0 || s.inside.video, ['Iframe']],
  ['cta', (s) => s.inside.buttons >= 1 && s.texts.length <= 5, ['Text', 'Button']],
  ['text', () => true, ['Text']],
];

const NOTES = {
  footer: 'site-footer by zones.mjs',
  embed: 'only a host the block allows, otherwise an Image with a link',
};

export function kindOf(section) {
  const [kind, , usual] = KINDS.find(([, fits]) => fits(section));
  const { inside } = section;
  const slides = section.slides > 1 || section.grids.some((g) => g.scrolls);
  let blocks = usual;
  if (slides && kind === 'hero') blocks = ['Carousel', 'Stack', ...usual];
  else if (slides) blocks = usual.map((block) => (block === 'Grid' ? 'Carousel' : block));
  const list = kind === 'products' && slides ? blocks.join(', ').replace('ProductList', 'ProductList (layout: carousel)') : blocks.join(', ');
  const use = [list && `Section: ${list}`, NOTES[kind], section.pageMenu && 'page menu: Stack (nav) of Links that scroll'].filter(Boolean).join('; ');
  const missing = [['table', inside.table], ['tabs', inside.tabs], ['drawing or animation', inside.canvas]].filter(([, has]) => has).map(([name]) => name).concat(inside.lacks);
  return { kind, blocks, use, missing };
}
