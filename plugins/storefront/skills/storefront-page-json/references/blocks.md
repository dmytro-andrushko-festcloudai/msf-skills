# Blocks

The schema is the authority: `msf/packages/block-schema/src/` (`primitives.ts`, `sections.ts`, `layout-blocks.ts`, `shop-blocks.ts`, `site-elements.ts`, `list-control.ts`, `category-tile.ts`, `product-blocks.ts`, `zone-templates.ts`, `form-blocks.ts`; what may stand in what is in the `*-rules.ts` files). Read it for any prop not listed here.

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
| `Image` | `src`, `mediaId`, `alt`, `fit`, `aspectRatio`, `widthMode`, `width`, `heightMode`, `height`, `source` (`site.logo` is the logo from Branding) |
| `Icon` | `icon` (a closed list, `icons.ts`), `iconSize`, `color`, `ariaLabel`, `onClick`, `counter: "cart"` with a link to `/cart` shows the number of items |
| `Accordion` | `children` (1 to 30 `AccordionItem`), `allowMultiple` |
| `AccordionItem` | `text` (the question), `children` (the answer: any blocks but another accordion, never empty), `openAtStart`, `color`, `variant`, `weight` |
| `ProductList` | `children` (its card and elements, below), `source` (`all`, `newest`, `recent`), `category` (`all`, `current` on the category page, or the address of a category), `layout` (`grid`, `carousel`), `loop`, `columns`, `gap`, `pageSize`, `emptyText` |
| `CategoryTiles` | `categories` (addresses of categories; empty takes the first ones), `columns`, `children` (one `CategoryTile`, below) |
| `Modal` | `label`, `widthMode: "fixed"` with `width`, `padding`, `bgColor`, `borderRadius`, `backdrop` (colour over the page), `blur`, `closeButton`, `closeOnBackdrop`, `openAtStart` (one per page). Without `closeButton` and `closeOnBackdrop` a button inside must close it: `onClick: { kind: "invoke", target: "<modal id>", method: "close" }` |

## A list and its sample

`ProductList`, `CategoryTiles` and `ProductVariants` hold **one** sample in `children` (`ProductCard`, `CategoryTile`, `ProductOption`), and the site draws it for every record. Never write a card for each product or category. Without a sample the block has a plain look that only the theme styles.

**Around the card of a `ProductList`** stand its elements, each a `ListControl` with a `kind`:

| `kind` | What a visitor gets |
| --- | --- |
| `search` | a search field, its hint is `placeholder` |
| `sort` | sorting |
| `categories` | buttons that open the category pages |
| `count` | "Showing N of M" |
| `pages` or `more` | page buttons or a "Show more" button: one of the two, only in a `grid` |

One of each kind. They stand before or after the card, directly or in a `Stack`, with `Text` and `Divider` allowed too, up to 20 blocks without the card. The card itself is a direct child of the list. An element of the reference that is not here is not shown to visitors, so add each one it has:

```json
{ "type": "ProductList", "props": { "id": "all", "source": "all", "children": [
  { "type": "ListControl", "props": { "id": "all-search", "kind": "search", "widthMode": "fill" } },
  { "type": "ProductCard", "props": { "id": "all-card", "children": [
    { "type": "Text", "props": { "id": "all-name", "text": "Product name", "source": "product.name" } } ] } },
  { "type": "ListControl", "props": { "id": "all-pages", "kind": "pages" } }
] } }
```

**A `CategoryTile`** holds up to 12 of `Image`, `Text`, `Stack` and `Divider`: `Image` with `source: "category.image"`, `Text` with `source: "category.name"` (required) or `category.count`. The whole tile is the link, so nothing inside has an `onClick`.

**A `ProductOption`** (`ProductVariants` of the product page) is the look of every option: `color`, `bgColor`, `borderColor`, `borderRadius`, `padding`, and for the chosen one `activeColor`, `activeBgColor`, `activeBorderColor`.

## Addresses

The `href` of a link to a page of the site. Take an address from this table and the site's own names; never build one from the name of a page or a category.

| Leads to | Address |
| --- | --- |
| the home page | `/` |
| an ordinary page | `/<slug>` |
| all products, the cart, the checkout | `/products`, `/cart`, `/checkout` |
| one category | `/categories/<slug>`; the `category` page is only its template, and `/category/...` answers 404 |
| one product | `/products/<product id>` |

`product`, `category`, `order` and `404` are pages without an address of their own. `CategoryTiles` and `ProductList` take the bare slug of a category, without `/categories/`. `python3 <this skill>/scripts/links.py <site>` checks all of them.

## Product card

A `ProductList` draws every product with one card, the `ProductCard` in its `children`. A shop made by the dev server starts with the `classic` card.

Start from a ready layout, then change its blocks:

```bash
$STOREFRONT_REPO/msf/node_modules/.bin/tsx <this skill>/scripts/cards.mjs page.json cards.json
```

`cards.json` names lists by their id, or `*` for every list of the page: `{ "home-new-products": { "template": "compact" }, "*": { "template": "classic", "addToCart": "Додати в кошик" } }`. It replaces the card a list had and says so; the search, sorting and page buttons stay.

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

They are ordinary blocks inside the `site-header` and `site-footer` containers:

| Part | Block |
| --- | --- |
| logo | `Image` with `source: "site.logo"`, `alt: ""`, a fixed `height` and a link to `/`; the picture comes from Branding |
| menu of the header | `Menu` (`gap`, `collapse`: `tablet` or `laptop`) with `Link` and `Submenu` in `children`; only in the header, at most two, 12 items together |
| item that opens a list | `Submenu` (`text`, `color`, `variant`, `weight`) with 1 to 8 `Link` in `children`. It has no address of its own: a page of the group goes first among its links |
| links of the footer | a `Stack` with `Link` blocks, the heading of a column is a `Text`. There is no `Menu` in a footer |
| cart | `Icon` with `counter: "cart"` and a link to `/cart`, or an `Image` with the same two for the reference's own picture |

A name of a menu item has up to 40 characters, and an item can only open a page or an address.

### Laying them out

Start from a template, the same ones as "Change layout" in the editor, then rearrange its blocks until they stand as in the design ("Own arrangement" below). A template gives the working parts: the menu with its button on a phone, the logo, the cart. `scripts/zones.mjs` writes it into a pulled page and refuses a value the schema does not know:

```bash
$STOREFRONT_REPO/msf/node_modules/.bin/tsx <this skill>/scripts/zones.mjs page.json zones.json
```

```json
{
  "header": { "template": "classic", "cartIcon": "bag", "languages": false, "logoHeight": 40,
    "button": { "text": "Book", "href": "/contact" }, "row": { "maxWidth": "1248px" }, "settings": { "headerScroll": "sticky" } },
  "footer": { "template": "columns", "about": "...", "copyright": "© 2026 Brand", "contacts": true,
    "social": [{ "icon": "instagram", "href": "https://instagram.com/name" }],
    "menus": { "footer": { "gap": "24px", "link": { "padding": "4px 0" } } } },
  "nav": {
    "main": [{ "label": "Shop", "children": [{ "label": "All", "href": "/products" }, { "label": "New", "href": "/new" }] }, { "label": "About", "href": "/about" }],
    "footer": [{ "label": "Help", "children": [{ "label": "Questions", "href": "/faq" }] }], "legal": [{ "label": "Terms", "href": "/terms" }] }
}
```

| Header template | What stands where |
| --- | --- |
| `groupedLeft` | logo and menu on the left, actions on the right |
| `classic` | logo left, menu in the middle, actions right |
| `split` | first half of the menu, logo in the middle, second half and actions |
| `centeredNav` | like `classic` with the menu centred on the page |

Footer templates: `wide` (logo, menu row, contacts side by side), `columns` (menu in columns), `simple` (everything centred). Leave out `cartIcon` for no cart and `button` for no button.

`nav` holds the words and addresses: `main` for the header, `footer` and `legal` for the footer. The script turns them into blocks, an item with `children` into a `Submenu` in the header and into a column with a heading in the footer. Name the template of a zone together with its links. Left out, the links already there stay, also when the template changes.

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

**Social links** of `footer.social` are written as `Icon` blocks of one colour (`instagram`, `tiktok`, `facebook`, `linkedin`, `mail`, `phone`). That is right only when the design has plain icons too: see "Icons and pictures" below. Left out, the blocks already there stay.

**The look of the menu links** goes in `menus` of the zone: `main` for the header, `footer` and `legal` for the footer, each `{ "gap": "24px", "link": { ... } }`. `link` takes `color`, `variant`, `weight`, `padding`, `margin`, `bgColor`, `borderColor`, `borderRadius` and `customCss`, and goes on every link of the menu; a `Submenu` takes the first three. Left out, the look already there stays. One link can look different: change its block after `zones.mjs`.

An address in a header or footer is a page of the site or `https://`.

### Own arrangement

Inside `site-header` and `site-footer` stand ordinary blocks, so any arrangement of rows and columns can be made. The templates are not a limit.

1. **Read the design as rows, then columns.** For each zone write down: how many rows (a thin bar with a phone above the menu, a line of small print below), what stands in each column from left to right, how the columns are aligned, what is between them (a line, a background).
2. **Lay out the closest template** with `zones.mjs`, for its menu, logo and cart.
3. **Rearrange `children`** in your script: a `Stack` with `direction: "row"` for a row, a `Stack` for each column. Move the blocks of the template with their ids and settings, add what is missing (`Text`, `Link`, `Image`, `Icon`, `Button`, `Divider`), remove what the design does not have.
4. **Set the small screens** in `adaptive` or `@tablet`/`@mobile`: columns go under each other, and their alignment often changes to the centre.

Run `zones.mjs` before the rearranging, never after: it writes the whole zone again and drops what no template knows.

| In the design | How |
| --- | --- |
| Menu at the right, beside the cart | Move `site-header-menu` into the group `site-header-actions`, before the cart |
| Two rows in the header | A second row `Stack` in `site-header`, above or below `site-header-row` |
| Links on both sides of the logo | Two `Menu` blocks (the `split` template) |
| Phone, opening hours or a note in the header | `Text`; the phone is a `Text` with `source: "site.phone"`, which is a link by itself (`text-decoration: none;` when the design has no line) |
| Columns of the same width with the middle one exactly in the centre | The same fixed `width` on the outer columns and `justify-content: space-between` on the row |
| A heading over a column | A bold `Text` first in its `Stack` |
| A line above a zone or between rows | `border-top` or `border-bottom` in `customCss` of the row, or a `Divider` |
| A search sign | A picture that opens `/products`, where the list has a search field; `alt` says so. A search field itself works only in a product list |

What the schema refuses there: `Menu` outside the header, more than two menus or 12 items, `Form` in the header (a footer may have one, for a subscription), and in both `Carousel`, `ProductList`, `CategoryTiles`, `List`, `Modal`, `Iframe`; `overflow` and `position` on the rows of the header. Up to 120 blocks in a zone. Keep the ids `site-header` and `site-footer`, the cart with `counter: "cart"`, and the links to the terms and the privacy policy of a shop even when the design has none.

### Icons and pictures

Decide for every sign on its own, the social networks, the cart, a phone, a place mark, a payment logo:

| The sign in the design | Block |
| --- | --- |
| Plain, of one colour, and its shape is in the list of `icons.ts` | `Icon` with `icon`, `iconSize`, `color` |
| The same in a circle or a square | `Icon` with `bgColor`, `borderRadius` and `padding` |
| In colour (Instagram's gradient, Facebook's blue), drawn in its own way, or not in the list | `Image` of the uploaded picture, both sizes fixed as in the design |
| The cart drawn in its own way | `Image` with `counter: "cart"` and a link to `/cart` |

- Never replace a coloured sign with a plain icon because it is easier: people notice it first.
- A linked `Icon` needs `ariaLabel`, a linked `Image` needs `alt`: the name of the network, not "icon".
- An address outside the site opens with `newTab: true`.
- The number of the cart stands in the top right corner of the box of the icon. With `bgColor` on the icon give it a right `margin` of about 10px, or the number lies inside the circle and cannot be read.
- A picture in a coloured circle: the circle cuts the corners of the picture when `padding` makes room around it. Give the file itself transparent margins and leave `padding` out.
- A hover goes in `customCss` with `&:hover`.

## Patterns

- **Centred content column:** `widthMode: "fill"`, `maxWidth: "1200px"`, `margin: "0 auto"`. `maxWidth` alone leaves it on the left. Inside a centring section use `widthMode: "fixed"`, `width: "100%"` with the same two props.
- **Block as wide as its column:** `widthMode: "fill"` on the block and on every `Stack` between it and the column. A `Stack` without `widthMode` is only as wide as its content, so groups under each other (a title and an `Accordion`) come out with different widths.
- **Banner:** a section with `backgroundImage`, `minHeight`, `verticalAlign: "center"`, and a `bgColor` close to the picture for the moment before it loads.
- **Page menu** (links to the parts of the same page: contents of a document, topics, groups of questions): give each part a `Stack` with its own `id`. In the content column put a row (`direction: "row"`, `gap`) of two: a `Stack` with `as: "nav"`, `widthMode: "fixed"`, `width`, holding a `Link` for each part with `onClick: { "kind": "scroll", "id": "<id of the part>" }`; and a `Stack` with `widthMode: "fill"` holding the parts.
  - Stays on the screen: `customCss: "position: sticky; top: 120px; @tablet { position: relative; top: 0; }"` on the menu, `top` below a header that stays.
  - Tablet and phone: `adaptive.tablet` with `direction: "column"` on the row and `widthMode: "fill"` on the menu.
  - Above the parts instead of beside them: the menu is a row with `wrap: true`.
  - No block marks the link of the part being read; colour the links on `&:hover` and say so in the report.
- **Slide that is a link:** a `Stack` with the `onClick` and the `Image` inside it. An `Image` with its own `onClick` keeps its natural width in a `Carousel`.
- **Other pictures on a phone:** two `Carousel`s (or `Image`s), one with `hidden: true` in `adaptive.mobile`, the other `hidden: true` with `hidden: false` there.
- **Popup with a picture from edge to edge:** a `Modal` with `padding: "0"`, an `Image` first, then a `Stack` with the padding, the texts and the buttons. For buttons under each other on a phone give their row `adaptive: { "mobile": { "direction": "column" } }`.
- **Look with no field for it** (shadow, gradient, hover, own sizes on a phone, uneven columns, overlap): `customCss`, with recipes in `custom-css.md`.
- **Clickable card:** a `Stack` with `onClick: { "kind": "link", "href": "/products" }`, `backgroundImage` and `customCss: "text-decoration: none;"`.
