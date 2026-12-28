# Pitfalls

| What you see | Why | What to do |
| --- | --- | --- |
| Library pictures are stretched tall; `aspectRatio` has no effect | The `<img>` carries the file's own `height` attribute | `customCss: "height: auto;"` on every library `Image` without a fixed height; then its own proportions or `aspectRatio` work |
| A row of pictures keeps their natural size | `width` is ignored unless `widthMode` is `fixed` | Set the mode with the size |
| A centred `Text` or a small `Stack` sits at the left | It is only as wide as its words | `widthMode: "fixed"`, `width: "100%"` on it and on its column |
| Headings look too thick | The font has one weight and the browser fakes the bold | `weight: "regular"` on the `Text` |
| "Unrecognized key" for a field the schema in the repository has | The dev server runs since before that field was added | Ask the person to restart it; do not stop it yourself |
| The page scrolls sideways on a phone | A long word in a large heading | `font-size: clamp(44px, 10vw, 88px);` |
| Row of items wraps on desktop | Their widths plus gaps exceed the column | Add the widths up before pushing |
| "This page was open in an older editor" on push | A `Stack` or `Button` with `href` | `onClick: { "kind": "link", "href": "/products" }` |
| Links under a card are underlined or recoloured | The card is an `<a>` | `text-decoration: none;` on the linking `Stack`, colour on the `Text` |
| "Invalid option" or "Unrecognized key" on push | A prop name guessed from another system | Read the schema; `Button` uses `text`, not `label` |
| "Unrecognized key: siteNav", or an unknown `SiteLogo`, `NavMenu`, `CartLink` in a page you only pulled | The page was saved before menus became blocks, or the dev server runs since before that | Lay out the header and footer again with `zones.mjs`, naming all links in `nav`, and delete `root.props.siteNav`. If a site made just now has them, ask the person to restart the server |
| "Unrecognized key" for `chips`, `search`, `sort`, `pagination`, `loadMore`, `showSummary` of a list, `showCount` of tiles or `items` of an accordion | They are blocks inside now | `ListControl`, a `Text` with `category.count`, `AccordionItem` (`blocks.md`) |
| The old header or footer is back after another page was pushed | Every page file carries the shared header and footer, and that one was pulled before you changed them | Lay them out on one page, push it, and only then pull the next page |
| Product cards look empty | The site's products have no photos | Say so; do not fake product cards with pictures |
| The design has something no block can do (brand font, wishlist heart, sale badge) | Closed lists by design | Use the closest option and name the gap in the report |
| Your draft is back to an older version after someone pressed Save or Publish | The editor was open with an earlier copy and wrote it over | Ask the person to reload the editor before and after you push; if it happened, compare revisions and push the good one again as a draft |
