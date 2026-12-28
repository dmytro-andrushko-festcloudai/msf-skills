# Pitfalls of a site built from an address

| What you see | Why | What to do |
| --- | --- | --- |
| A `ProductList` carousel stretches the phone screen sideways | It sits in a column `Stack` inside another `Stack` | Put the list and its title directly in the page content |
| A tall empty band under a banner slider | `aspectRatio` has no effect on library pictures | `customCss: "height: auto;"` on the `Image` |
| Empty places on a screenshot of the reference | Its pictures load late | Look at `images` in `page.json` and in the captured page before leaving a picture out |
| A tile grid is narrower than the column | The parent aligns children to the start | `widthMode: "fixed"`, `width: "100%"` on the `Grid` and its column, then check |
| Groups of questions (or any groups under each other) have different widths, and one jumps when an answer opens | A `Stack` without `widthMode` is as wide as its longest line, and `fill` on the `Accordion` fills only that `Stack` | `widthMode: "fill"` on every `Stack` between the content column and the block |
| "Spacing: 1 to 4 sizes" on push | `calc()` is not a size | Use plain sizes and `maxWidth` with `margin: "0 auto"` |
| The menu drifts away from the logo on a wide screen | It fills the row, while the reference keeps it in the middle | Header items with `anchor: "center"` around the logo: the `split` template |
| "it may refuse automated visitors" on capture | The site blocks scripts, or the address is wrong | Tell the person; do not build from an empty capture |
| "This address cannot be used" | `tel:` and `mailto:` are not allowed in links | Link to `/contact` |
| "nav.social: social links are blocks of the footer" | Social links are not part of the menus | Put them in `footer.social` as `{ icon, href }` |
| Product fields are not where you sent them | You send `title`, the list returns `name` | Compare by `name` |
| The font of the reference looks different on its screenshots | It is declared only with `local()`, so visitors without it see the next family of the list | Copy what is on the screenshot, and name it in the report |
| A link of the menu opens a window over the home page | The site has no page of its own for it | Make it an ordinary page: `popups[0]` holds its texts, `popup-1440.png` its look |
| The reference scrolls sideways at 2560 px | It is broken there | Do not copy it; a centred limit is right |
| Add to cart looks faded in the preview | The draft preview does not sell | Not a theme problem |
