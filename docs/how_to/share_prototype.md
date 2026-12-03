# How to share a clickable prototype

**Export → Export Prototype (HTML)** (also in the File menu, `Ctrl+Alt+P`) saves the whole project as **one HTML file**. The reviewer double-clicks it, and it opens in any modern browser. It needs no server, no account and no network.

## What is in the file

- **Every page**, rendered as plain HTML with the project CSS: design tokens, breakpoint rules, hover and focus states, and CSS animations.
- **Interactions**, using the same runtime as the Astro and Next.js exports:
  - navigate, set and toggle state, show and hide, overlays, emitted and cross-page events, and animations;
  - state carries across pages, as in the exported site.
- **Images and other assets**, inlined as `data:` URLs.
- **Components**, inlined with their prop values and slot content.

## The viewer

| Control | What it does |
| --- | --- |
| Page picker | Jumps to any page. The address (`#/pricing`) can be bookmarked or sent as a deep link. |
| Fill / Desktop / Tablet / Mobile | Sets the device width. The page reflows with your breakpoint CSS. Wide devices scale down to fit the window. |
| Hotspots | Outlines everything clickable. Clicking an empty area also flashes the hotspots briefly. |
| Restart | Clears all state and returns to the first page. |

The prototype opens on the page that was active in the editor. Browser Back and Forward follow page navigation.

## Limits

- **Inputs are not submitted.** Forms run their actions, but they do not post anywhere.
- **Some elements are placeholders.** Islands and external code components appear as labelled boxes. Repeaters render their template once.
- **Data bindings show initial values.** Bindings to `state.*` show the initial value until an action changes it. Bindings to other data sources show the designer's static text.

## From an agent

The local MCP server and the in-editor agent accept `export` with `target: "prototype"`. This writes `index.html` into the chosen folder inside the project.
