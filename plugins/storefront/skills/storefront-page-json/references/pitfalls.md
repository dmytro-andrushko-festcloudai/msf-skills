# Pitfalls

| What you see | Why | What to do |
| --- | --- | --- |
| Library pictures are stretched tall; `aspectRatio` has no effect | The `<img>` carries the file's own `height` attribute | Set `heightMode: "fixed"` and `height` together with `widthMode: "fixed"` and `width` |
| A row of pictures keeps their natural size | `width` is ignored unless `widthMode` is `fixed` | Set the mode with the size |
| The page scrolls sideways on a phone | A long word in a large heading | `font-size: clamp(44px, 10vw, 88px);` |
| Row of items wraps on desktop | Their widths plus gaps exceed the column | Add the widths up before pushing |
| Links under a card are underlined or recoloured | The card is an `<a>` | `text-decoration: none;` on the linking `Stack`, colour on the `Text` |
| "Invalid option" or "Unrecognized key" on push | A prop name guessed from another system | Read the schema; `Button` uses `text`, not `label` |
| Product cards look empty | The site's products have no photos | Say so; do not fake product cards with pictures |
| The design has something no block can do (brand font, wishlist heart, sale badge) | Closed lists by design | Use the closest option and name the gap in the report |
| Your draft is back to an older version after someone pressed Save or Publish | The editor was open with an earlier copy and wrote it over | Ask the person to reload the editor before and after you push; if it happened, compare revisions and push the good one again as a draft |
