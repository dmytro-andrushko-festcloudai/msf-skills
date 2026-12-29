# msf-skills

Claude Code skills for the multi-storefront (MSF).

| Plugin | Skill | What it does |
| --- | --- | --- |
| `storefront` | `storefront-page-json` | Builds a site page from a design as block JSON and saves it as a draft |
| `storefront` | `storefront-from-url` | Recreates the site at a given address: theme, header and footer, pages and products, as drafts |

## Install from a local folder

```
/plugin marketplace add <path to this folder>
/plugin install storefront@msf-skills
```

## Requirements

- A `meta4` checkout with the storefront dependencies installed (`npm run msf:install`) and the dev server running (`npm run msf:dev`, port 3100 by default).
- Python 3 and Google Chrome.
- The Figma MCP server, signed in, when the source is a Figma frame.

The scripts talk only to a local dev server and save drafts. They never publish.
