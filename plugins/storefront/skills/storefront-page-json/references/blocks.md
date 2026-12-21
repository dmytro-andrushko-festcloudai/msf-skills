# Blocks

The schema is the authority: `poc/packages/block-schema/src/` (`primitives.ts`, `sections.ts`, `layout-blocks.ts`, `shop-blocks.ts`, `site-parts.ts`, `form-blocks.ts`). Read it for any prop not listed here.

## Sections

`HeroSection`, `FeaturesSection`, `SplitSection`, `StepsSection`, `StatsSection`, `BentoSection`, `GallerySection`, `LogosSection`, `TestimonialsSection`, `PricingSection`, `FaqSection`, `NewsletterSection`, `CategoriesSection`, `BlogSection`, `CtaSection`, `TextSection`, `ContactSection`.

A section is a `Stack` with `as: "section"` under another name. The name tells the editor what it is.

## Common

| Block | Props you will use |
| --- | --- |
| `Stack` | `direction`, `gap`, `wrap`, `padding`, `margin`, `widthMode`, `width`, `maxWidth`, `minHeight`, `horizontalAlign`, `verticalAlign`, `bgColor`, `backgroundImage`, `overlay`, `borderRadius`, `href`, `customCss` |
| `Grid` | `columns` (1 to 12), `gap` |
| `Text` | `text`, `variant` (`h1`, `h2`, `h3`, `body`, ...), `align` (`start`, `center`, `end`), `customCss` |
| `Button` | `text`, `variant` (`primary`, `secondary`, `outline`), `size` (`sm`, `md`, `lg`), `href` |
| `Image` | `src`, `mediaId`, `alt`, `fit`, `aspectRatio`, `widthMode`, `width`, `heightMode`, `height` |
| `Accordion` | `items: [{ question, answer }]`, `allowMultiple` |
| `ProductList` | `source` (`newest`), `category`, `layout` (`carousel`), `loop`, `columns`, `pageSize`, `chips`, `search`, `sort`, `pagination`, `loadMore`, `showSummary` |
| `SiteHeader` | `layout` (`classic`, `centered`, `split`, `minimal`), `items`, `logoSrc`, `logoAlt`, `logoHeight` (16 to 96), `overlay` (`off`, `home`, `all`), `textColor`, `afterScroll`, `showCart`, `cta` |
| `SiteFooter` | `layout`, `columns: [{ title, links }]`, `social` (only `instagram`, `tiktok`, `facebook`, `linkedin`), `legalLinks`, `copyright`, `showContacts` |

## Patterns

- **Centred content column:** `widthMode: "fill"`, `maxWidth: "1200px"`, `margin: "0 auto"`. `maxWidth` alone leaves it on the left. Inside a centring section use `widthMode: "fixed"`, `width: "100%"` with the same two props.
- **Banner:** a section with `backgroundImage`, `minHeight`, `verticalAlign: "center"`, and a `bgColor` close to the picture for the moment before it loads.
- **Clickable card:** a `Stack` with `href`, `backgroundImage` and `customCss: "text-decoration: none;"`.
