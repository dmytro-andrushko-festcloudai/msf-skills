# Custom CSS

Most blocks take `customCss`: a string of declarations and a few rules. It carries the details the fields have no place for, and most of a distinctive design fits in it.

**Order of choice:** a field of the block, then a theme style, then `customCss`, then the report as "not possible". A value set by a field is not repeated in `customCss`: the owner changes the field and nothing happens.

## What it accepts

The authority is `poc/packages/block-schema/src/custom-css.ts`.

| Part | Allowed |
| --- | --- |
| Selectors | the block itself (plain declarations or `&`), `&:hover`, `&:focus-visible`, `&:active`, `& > *`, `& p`, `& a`, `& img`, `& h1`, `& h2`, `& h3`, `& span` |
| Screens | `@tablet { }` (up to 1024 px), `@mobile { }` (up to 640 px), with declarations or the rules above inside |
| Size and place | `width`, `height` and their `min-`/`max-`, `margin`, `padding`, `position` (`relative`, `absolute`, `sticky`), `top`/`right`/`bottom`/`left`, `z-index` 0 to 10, `aspect-ratio`, `overflow` |
| Layout | `display`, `flex` and its parts, `gap`, `grid-template-columns`, `grid-template-rows`, `grid-column`, `grid-row`, `align-*`, `justify-content` |
| Text | `font-size`, `line-height`, `font-weight`, `font-style`, `letter-spacing`, `text-transform`, `text-align`, `text-decoration`, `font-family` only as `var(--font-heading)`, `var(--font-body)` or a style such as `var(--font-h3)` |
| Look | `color`, `background-color`, `background-image` with `linear-gradient` or `radial-gradient`, `border` and its sides, `border-radius`, `box-shadow`, `opacity`, `transform`, `transition`, `object-fit`, `cursor` |
| Variables | `var(--color-...)`, `var(--space-...)`, `var(--radius-...)` |

Refused: `url()`, quotes, `filter`, `backdrop-filter`, `clip-path`, `mask`, `animation`, `::before`, other selectors, a value longer than 200 characters. Pictures go in `backgroundImage` or an `Image`.

## Recipes

A style of text that has its own sizes on each screen:

```css
font-size: 92px; line-height: 88px; letter-spacing: -1px; text-transform: uppercase;
@tablet { font-size: 64px; line-height: 64px; }
@mobile { font-size: 44px; line-height: 46px; }
```

A card that rises under the pointer (`Stack`):

```css
box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1); transition: transform 0.2s, box-shadow 0.2s;
&:hover { transform: translateY(-4px); box-shadow: 0 12px 24px rgba(0, 0, 0, 0.16); }
```

A picture that grows inside its frame (on the `Image`; the `Stack` around it gets `overflow: hidden;`):

```css
transition: transform 0.4s;
&:hover { transform: scale(1.05); }
```

Uneven columns that become one on a phone (`Grid`):

```css
grid-template-columns: 2fr 1fr 1fr;
@tablet { grid-template-columns: 1fr 1fr; }
@mobile { grid-template-columns: 1fr; }
```

A row that scrolls sideways on a phone only (`Stack` in a row):

```css
@mobile { flex-wrap: nowrap; overflow-x: auto; & > * { flex: 0 0 80%; } }
```

A block that climbs over the section above it:

```css
position: relative; z-index: 2; margin-top: -80px;
@mobile { margin-top: -32px; }
```

A shade behind text on a photo, a sticker, a line on one side:

```css
background-image: linear-gradient(90deg, rgba(0, 0, 0, 0.7) 0%, rgba(0, 0, 0, 0) 70%);
```

```css
position: absolute; top: 16px; right: 16px; transform: rotate(-8deg); border-radius: 999px;
```

```css
border-left: 1px solid var(--color-primary); padding-left: 48px;
```
