# From a difference to its fix

`compare.mjs` prints `where | what | reference -> ours`. Tolerances: 8px across, 24px in height, 1px in a font size, the number of lines exactly.

| Difference | Fix |
| --- | --- |
| header: a link or the logo `from the left` | `row.maxWidth` and `row.padding` in `zones.json`; a wrong side of the logo means another template. All links off by a growing step is the space between them: `menus.main.gap` |
| header: links missing at 768 | Below 1024px our menu is a menu button: a known limit |
| header: `when scrolling`, `over the first section` | `headerScroll`, `headerOverlay` in `settings` |
| `content from the left`, `width of the content` | `maxWidth` with `margin: "0 auto"` on the content column, `padding` of the section |
| `page menu: ...` | "Page menu" in `blocks.md` of `storefront-page-json`; the content column gets the width of both parts |
| `width of the narrowest question` | `widthMode: "fill"` on the `Accordion` and on every `Stack` around it up to the content column |
| `height` of a section | Its `padding` and `gap` first, then `minHeight`. A list of products differs mostly by its card: see the next row |
| a product card looks different: order of its parts, a band, a frame, the button | The blocks of its `ProductCard` (`blocks.md`, "Product card"), on every list at once |
| `columns`, `gap between columns` | `columns` and `gap` of the `Grid` or `ProductList`, in `adaptive` for 768 and 390 |
| `lines of` a text | The width of its column (`maxWidth`), then its size at that width. With another font the same width can break differently |
| `size of`, `line height of`, `weight of`, `letters of` | At every width: the theme. At one width: `customCss` with `@tablet` or `@mobile` |
| `colour of`, `background` | The field `color` or `bgColor`, a colour of the theme where there is one |
| `picture behind` | `backgroundImage` of the section |
| `width of` or `height of` a picture | Both modes `fixed` with the sizes and `fit: "cover"`, in `adaptive` for other widths |
| `text ... there -> missing` | Copy it, unless it belongs to a service of the reference (a payment badge, a counter) |
| `text ... nothing -> there` | Remove it, or say why it stays |
| `section ... there -> missing` | Build it, or name the block we lack |
| `cart with a product`: `place of the number`, `outside the icon` | The number stands in the top right corner of the box of the cart icon. A circle drawn by `customCss` fills that box and hides it: give the `Icon` a right `margin`, so the box is wider than the circle |
| `under the pointer: ...` | `customCss` with `&:hover` on that block. The cart icon also fades by itself; `opacity` there cannot be turned off, say so in the report |
| `header: ...` or `footer: ...` `picture in colour`, `picture that opens the same address` | An `Image` of the picture the capture cut out, with the same link ("Icons and pictures" in `blocks.md`) |
| header or footer: texts in another place, a column missing | Rearrange the blocks of the zone ("Own arrangement" in `blocks.md`), do not look for another template |
| `window` | The fields of the `Modal` |
| footer texts and links | The fields or `customCss` of the `Link` and `Text` blocks inside `site-footer`, all links at once by `menus.footer.link`; its blocks can be moved and new ones added after `zones.mjs` |

A difference at 768 only usually means `adaptive.tablet` was never set: compare that width before the phone.
