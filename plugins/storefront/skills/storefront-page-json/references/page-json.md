# Page JSON

```json
{
  "data": {
    "root": { "props": { "title": "Home" } },
    "content": [
      { "type": "Stack", "props": { "id": "site-header", "as": "header", "children": [] } },
      { "type": "Section", "props": { "id": "hero", "displayName": "Hero", "as": "section", "children": [] } },
      { "type": "Stack", "props": { "id": "site-footer", "as": "footer", "children": [] } }
    ]
  }
}
```

- A block is `{ type, props }`. Children are in `props.children`. Every block has a unique `props.id`; keep ids when editing.
- `site-header` and `site-footer` are shared by all pages of a site in one language. `pull` returns them composed into the page, and saving a page saves them too. Send them back unchanged unless you mean to change them. Their menus and links are blocks inside them (see `blocks.md`).
- Per-device values go in `props.adaptive`: `{ "tablet": { "columns": 2 }, "mobile": { "columns": 1 } }`.
- The draft has revisions; the editor can restore an earlier one.

## Theme

`PATCH /api/stores/<id>` with the whole theme (no merging):

```json
{ "theme": { "colors": { "primary": { "source": "#b8c635" }, "secondary": { "source": "#af1f24" }, "accent": { "source": "#977241" } },
  "neutrals": { "bg": "#fff7e7", "surface": "#f5e6ce", "text": "#540708" }, "fonts": { "heading": "Lora", "body": "Open Sans" } } }
```

Fonts are a closed list, `THEME_FONTS` in `block-schema/src/theme-rules.ts`, plus the site's own uploaded ones as `own:<id>`. A text style can have its own: `"type": { "h3": { "size": 24, "line": 30, "font": "Montserrat" } }`. At most four different fonts per site.

## Site logo and favicon

`{ "settings": { "branding": { "logo": { "mediaId": "...", "src": "...", "alt": "..." } } } }` with a picture of kind `logo`. The `Image` with `source: "site.logo"` in the header and footer shows it.

The browser tab icon sits beside it: `"favicon": { "mediaId": "...", "src": "..." }`, a PNG up to 1 MB uploaded with `--kind favicon`. A key left out stays as it is. Set it whenever you set the logo of a new site.
