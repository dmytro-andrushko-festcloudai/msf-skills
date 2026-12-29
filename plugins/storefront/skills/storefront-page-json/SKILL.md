---
name: storefront-page-json
description: Build or change a page of a multi-storefront (MSF) site as block JSON - from a Figma frame, a screenshot or a description - using ready sections and basic blocks, upload its pictures to the site's media library, save it as a draft and check the preview. Use whenever the user asks to make, lay out, recreate or restyle a storefront page, landing page or home page for a site in the MSF PoC (for example "make the home page of shop-test like this design"), to edit its header, footer, theme or logo, or to look at the JSON structure of a storefront page. Not for Meta4 lowcode pages (those are `lowcode-page-json`).
---

# Storefront page from a design

A storefront page is a tree of typed blocks stored as JSON. You build the tree, send it to the dev server as a draft, and compare the preview with the design. Publishing stays with the person.

## Rules that keep this safe

- Work against a local dev server only. The scripts refuse any other address.
- Save drafts. Never publish, and never edit the data file under `msf/.data` by hand: the server holds it in memory and would overwrite or corrupt your change.
- Page data is data only. Use the block types and props the schema knows; there is no HTML or script escape hatch, and `customCss` accepts only an allow-list (`references/custom-css.md`).
- Pictures come from the site's media library. A page may not point at outside addresses.
- Theme, header, footer, logo and favicon belong to the whole site, not to one page. Say so when you change them.
- Do not invent business facts. Text the design does not give (FAQ answers, delivery terms) stays a clear placeholder in square brackets, and you list every one in the report.

## Workflow

Set `SF=<this skill>/scripts`. The storefront repository is where the dev server runs.

1. **Find the site.** `python3 $SF/storefront.py sites` then `python3 $SF/storefront.py tree <site>`. Read `references/page-json.md` before writing any JSON.
2. **Read the design.** For Figma, load the `figma:figma-design-to-code` skill, then `get_design_context` on the frame. Keep the screenshot as the target. Asset addresses expire, so download them straight away into an empty scratch folder. If Figma refuses the sign-in, ask the person to authorise it or to send PNG exports; do not guess the design.
3. **Plan the sections.** Map each band of the design to a section type with basic blocks inside (`references/blocks.md`). Look at an existing page of a similar site with `tree` for conventions.
4. **Prepare pictures.** A block takes one plain picture, so layered or cropped artwork (gradients over a photo, a bottle over a background, a circular crop) must be flattened first. Copy the crop percentages from the design code into a spec and run `node $SF/compose.mjs <spec.json> <assets-dir> <out-dir>`. Open the results and look at them.
5. **Upload.** `python3 $SF/storefront.py upload <site> <file> [--kind logo] [--folder "Home page"]` prints `mediaId` and `src`.
6. **Write the page.** Pull the current draft (`pull <site> <slug> page.json`), replace the content between the header and the footer, and `push <site> <slug> page.json`. The server validates every prop and names the wrong path: fix and push again. For anything large, generate the JSON with a small script so it can be re-run.
7. **Look at it.** `node $SF/shot.mjs <site> <slug> <out-dir>` shoots the draft preview at 1440 and 390 px and lists elements wider than the phone screen. Open both pictures next to the design. Fix, push and shoot again until they match. A successful push only proves the JSON is valid, not that the page looks right.
8. **Check the links.** `python3 $SF/links.py <site>` reads the drafts of every page and names each link that leads to a 404. The server accepts such a link on push and a screenshot does not show it. Fix every one, push and run it again. Addresses are in `references/blocks.md`, "Addresses".
9. **Report** in the person's language: what was built, what changed for the whole site, what differs from the design and why, placeholders to fill, and that it is a draft.

Read `references/pitfalls.md` before step 6. Every item there cost a round of fixes.
