# Pitfalls of a site built from an address

| What you see | Why | What to do |
| --- | --- | --- |
| A `ProductList` carousel stretches the phone screen sideways | It sits in a column `Stack` inside another `Stack` | Put the list and its title directly in the page content |
| A tall empty band under a banner slider | `aspectRatio` has no effect on library pictures | `heightMode: "fixed"` and `height` per device on the `Image` |
| A tile grid is narrower than the column | The parent aligns children to the start | `widthMode: "fixed"`, `width: "100%"` on the `Grid` and its column, then check |
| "Spacing: 1 to 4 sizes" on push | `calc()` is not a size | Use plain sizes and `maxWidth` with `margin: "0 auto"` |
| "This address cannot be used" | `tel:` and `mailto:` are not allowed in links | Link to `/contact` |
| "Unrecognized key: network" | Footer social items are `{ icon, href }` | Use `icon` |
| Product fields are not where you sent them | You send `title`, the list returns `name` | Compare by `name` |
| Add to cart looks faded in the preview | The draft preview does not sell | Not a theme problem |
