// A menu of the parts of a page: the headings of the page written once more, smaller, in one group. Goes by the words, whatever the page is about.

const wordsOf = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const FEWEST = 3;

/** @returns {{ section: number, texts: object[] } | null} */
export function pageMenuOf(view) {
  const last = view.sections.at(-1);
  // A footer often names the pages and the parts of the site; its links lead elsewhere.
  const footer = last && (last.tag === 'footer' || (view.sections.length > 1 && last.inside?.copyright)) ? view.sections.length - 1 : -1;
  const texts = view.texts.filter((t) => t.section >= 0 && t.section !== footer && wordsOf(t.text));
  const groups = new Map();
  for (const text of texts) {
    if (!texts.some((h) => h !== text && h.size >= text.size * 1.2 && wordsOf(h.text) === wordsOf(text.text))) continue;
    const key = `${text.section} ${text.size}`;
    groups.set(key, [...(groups.get(key) ?? []), text]);
  }
  const [found] = [...groups.values()].filter((g) => new Set(g.map((t) => wordsOf(t.text))).size >= FEWEST).sort((a, b) => b.length - a.length);
  return found ? { section: found[0].section, texts: found } : null;
}
