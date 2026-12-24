# Blocks

The schema is the authority: `poc/packages/block-schema/src/` (`primitives.ts`, `sections.ts`, `layout-blocks.ts`, `shop-blocks.ts`, `site-elements.ts`, `zone-templates.ts`, `site-nav.ts`, `form-blocks.ts`). Read it for any prop not listed here.

## Sections

Every band of a page is a `Section`: a `Stack` with `as: "section"` and a `displayName` (`Hero`, `Features`, `Questions`) by which the owner finds it among the layers. What it is depends on the blocks inside.

The ready sections of the editor (`SECTION_PRESETS` in `sections.ts`) are only starting layouts. Their names are never written in a page.

## Common

| Block | Props you will use |
| --- | --- |
| `Stack` | `direction`, `gap`, `wrap`, `padding`, `margin`, `widthMode`, `width`, `maxWidth`, `minHeight`, `horizontalAlign`, `verticalAlign`, `bgColor`, `backgroundImage`, `overlay`, `borderRadius`, `onClick`, `customCss` |
| `Grid` | `columns` (1 to 12), `gap` |
| `Text` | `text`, `variant` (`h1`, `h2`, `h3`, `body`, ...), `align` (`start`, `center`, `end`), `customCss` |
| `Button` | `text`, `variant` (`primary`, `secondary`, `outline`), `size` (`sm`, `md`, `lg`), `onClick` |
| `Link` | `text`, `onClick`, `variant` and `weight` as in `Text`. Without a `variant` it is drawn in the browser's serif font |
| `Image` | `src`, `mediaId`, `alt`, `fit`, `aspectRatio`, `widthMode`, `width`, `heightMode`, `height` |
| `Accordion` | `items: [{ question, answer }]`, `allowMultiple` |
| `ProductList` | `children` (its card, below), `source` (`newest`), `category`, `layout` (`carousel`), `loop`, `columns`, `pageSize`, `chips`, `search`, `sort`, `pagination`, `loadMore`, `showSummary` |
| `Modal` | `label`, `widthMode: "fixed"` with `width`, `padding`, `bgColor`, `borderRadius`, `backdrop` (colour over the page), `blur`, `closeButton`, `closeOnBackdrop`, `openAtStart` (one per page). Without `closeButton` and `closeOnBackdrop` a button inside must close it: `onClick: { kind: "invoke", target: "<modal id>", method: "close" }` |
| `SiteLogo` | `logoHeight` (16 to 96); the picture comes from Branding |
| `NavMenu` | `menu` (`main`, `footer`, `legal`), `part` (`all`, `first`, `second`), `display` (`row`, `columns`), `collapse` (`tablet`, `laptop`), `align` (`start`, `center`), `gap` (space between links), `children` (one `MenuLink`) |
| `MenuLink` | the look of every link of its menu: `padding`, `color`, `bgColor`, `borderColor`, `borderRadius`, `variant` and `weight` as in `Text`, `customCss`; only inside `NavMenu`, one per menu |
| `CartLink` | `icon` (`cart`, `bag`, `basket`, `tote`); header only |

## Product card

A `ProductList` draws every product with one card: the only block in its `children`, a `ProductCard`. A list without it keeps an older card that only the theme styles. A shop made by the dev server starts with the `classic` card.

Start from a ready layout, then change its blocks:

```bash
$STOREFRONT_REPO/poc/node_modules/.bin/tsx <this skill>/scripts/cards.mjs page.json cards.json
```

`cards.json` names lists by their id, or `*` for every list of the page: `{ "home-new-products": { "template": "compact" }, "*": { "template": "classic", "addToCart": "Додати в кошик" } }`. It replaces the card a list had and says so.

| Layout | What it is |
| --- | --- |
| `classic` | frame, photo with a heart, name, price, a wide button (its words are `addToCart`) |
| `compact` | photo, then a band of the primary colour with name, price and a round cart icon |
| `minimal` | no frame and no button: photo, name, price |

A card holds up to 20 of `Stack`, `Image`, `Text`, `Badge`, `Icon`, `Button` and `Divider`, moved, removed and added freely:

| Element | Block |
| --- | --- |
| photo | `Image` with `source: "product.image"`, `aspectRatio`, `widthMode: "fill"` |
| name, price, old price, description, article, stock | `Text` with `source`: `product.name` (links to the product), `product.price`, `product.compareAtPrice`, `product.description`, `product.sku`, `product.stockStatus` |
| sale or sold-out mark, discount | `Badge` with `source`: `product.sale`, `product.soldOut`, `product.discount` |
| cart, heart | `Button` or `Icon` with `onClick: { "kind": "addToCart" }` or `{ "kind": "toggleWishlist" }`; the icon is `cart`, `bag`, `basket`, `tote` or `heart` |
| over a corner of the photo | `corner` on a `Badge` or `Icon`: `topLeft`, `topRight`, `bottomLeft`, `bottomRight` |

- A visible `product.name`, or `openProduct` on an `Image`, `Button` or `Icon`, is required.
- Never type a price, a name or a discount by hand. An old price, a sale mark, "choose an option" and "out of stock" appear by themselves for the products they fit, so keep them even when the reference shows none.
- A button for `addToCart` needs no special text for a product with options or without stock.
- The colours, sizes and spacing of the reference go into the fields, the rest into `customCss` of the card and its blocks. A long name is shown in full: it cannot be cut to two lines.
- Block ids must stay unique on the page: begin a new one with the id of its list.

## Header and footer

They are ordinary blocks inside the `site-header` and `site-footer` containers. `SiteLogo`, `NavMenu` and `CartLink` are accepted only there, and a header has one menu (two halves `first` and `second` count as one). There is no `SiteHeader` or `SiteFooter` block.

### Laying them out

Do not write a header or footer by hand: take a template, the same ones as "Change layout" in the editor. `scripts/zones.mjs` writes them into a pulled page and refuses a value the schema does not know:

```bash
$STOREFRONT_REPO/poc/node_modules/.bin/tsx <this skill>/scripts/zones.mjs page.json zones.json
```

```json
{
  "header": { "template": "classic", "cartIcon": "bag", "languages": false, "logoHeight": 40,
    "button": { "text": "Book", "href": "/contact" }, "row": { "maxWidth": "1248px" }, "settings": { "headerScroll": "sticky" } },
  "footer": { "template": "columns", "about": "...", "copyright": "© 2026 Brand", "contacts": true,
    "social": [{ "icon": "instagram", "href": "https://instagram.com/name" }],
    "menus": { "footer": { "gap": "24px", "link": { "padding": "4px 0" } } } },
  "nav": { "main": [{ "label": "Shop", "href": "/products" }] }
}
```

| Header template | What stands where |
| --- | --- |
| `groupedLeft` | logo and menu on the left, actions on the right |
| `classic` | logo left, menu in the middle, actions right |
| `split` | first half of the menu, logo in the middle, second half and actions |
| `centeredNav` | like `classic` with the menu centred on the page |

Footer templates: `wide` (logo, menu row, contacts side by side), `columns` (menu in columns), `simple` (everything centred). Leave out `cartIcon` for no cart and `button` for no button.

`row` sets the bar inside the header: `maxWidth` (it then stands in the middle), `padding`, `gap`, `minHeight`. Padding is for the desktop only; smaller screens keep the room for their menu button. Leave `maxWidth` out when the languages or the cart stand at the edges of the screen, because it would pull them in too.

A footer takes `row` too: `maxWidth` limits all its rows and the line between them, `gap` is between the parts of the first row. Its background, padding and gap between the rows go in `settings` (`bgColor`, `padding`, `gap`).

`settings` of the header, all closed lists; leaving `settings` out gives the second column, meant for a dark picture under the menu:

| Setting | Values | Without `settings` | For a plain light header |
| --- | --- | --- | --- |
| `headerScroll` | `static`, `sticky`, `autoHide` | `autoHide` | `sticky` |
| `headerOverlay` | `off`, `home`, `all` (over the first section) | `all` | leave out |
| `headerTextColor` | `light`, `dark` | `light` | leave out |
| `headerAfterScroll` | `solid`, `transparent`, `fade` (only with an overlay) | `fade` | leave out |

`bgColor` is also accepted there. The script replaces the whole zone and lists on stderr any block it had that no template has a place for.

**Social links** are ordinary `Icon` blocks (or `Image` blocks for the reference's own pictures) with an `onClick` link, in the `Stack` `site-footer-social`. `footer.social` of `zones.mjs` writes the icons (`instagram`, `tiktok`, `facebook`, `linkedin`, `mail`, `phone`); for another network upload its picture and pass an `Image` block with an `alt`. A linked icon needs `ariaLabel`, a linked picture `alt`. Left out, the blocks already there stay.

**The look of the menu links** goes in `menus` of the zone: `main` for the header, `footer` and `legal` for the footer, each `{ "gap": "24px", "link": { ...MenuLink fields } }`. Left out, the look already there stays.

The menus belong to the site, not to a block:

```json
"root": { "props": { "siteNav": {
  "main": [{ "label": "Shop", "href": "/catalog", "children": [{ "label": "New", "href": "/new" }] }],
  "footer": [], "legal": []
} } }
```

An address is a page of the site or `https://`. Start from the blocks `pull` returns and change only what the design needs.

## Patterns

- **Centred content column:** `widthMode: "fill"`, `maxWidth: "1200px"`, `margin: "0 auto"`. `maxWidth` alone leaves it on the left. Inside a centring section use `widthMode: "fixed"`, `width: "100%"` with the same two props.
- **Banner:** a section with `backgroundImage`, `minHeight`, `verticalAlign: "center"`, and a `bgColor` close to the picture for the moment before it loads.
- **Slide that is a link:** a `Stack` with the `onClick` and the `Image` inside it. An `Image` with its own `onClick` keeps its natural width in a `Carousel`.
- **Other pictures on a phone:** two `Carousel`s (or `Image`s), one with `hidden: true` in `adaptive.mobile`, the other `hidden: true` with `hidden: false` there.
- **Popup with a picture from edge to edge:** a `Modal` with `padding: "0"`, an `Image` first, then a `Stack` with the padding, the texts and the buttons. For buttons under each other on a phone give their row `adaptive: { "mobile": { "direction": "column" } }`.
- **Look with no field for it** (shadow, gradient, hover, own sizes on a phone, uneven columns, overlap): `customCss`, with recipes in `custom-css.md`.
- **Clickable card:** a `Stack` with `onClick: { "kind": "link", "href": "/products" }`, `backgroundImage` and `customCss: "text-decoration: none;"`.
