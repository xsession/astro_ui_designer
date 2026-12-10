# UI/UX deep-search notes — 2.21 continuation

Date: 2026-09-23

This is a clean-room synthesis for Astro UI Designer. It is not a copy of any product UI. The goal is to keep the dense engineering-IDE character while making high-frequency work discoverable and reversible.

## Sources reviewed

- [Penpot assets and libraries](https://help.penpot.app/user-guide/design-systems/assets/)
- [Figma auto layout](https://help.figma.com/hc/en-us/articles/360040451373-Guide-to-auto-layout)
- [Penpot design tokens](https://help.penpot.app/user-guide/design-systems/design-tokens/)
- [Figma variables, collections and modes](https://help.figma.com/hc/en-us/articles/14506821864087-Overview-of-variables-collections-and-modes)
- [VS Code webview lifecycle](https://github.com/microsoft/vscode-docs/blob/main/api/extension-guides/webview.md)

## Findings translated into this project

### 1. Libraries should behave like an instrument panel

Penpot's library workflow combines search, category filtering, grid/list views, sorting, favorites and recent usage. The continuation implements the same interaction model for the offline palette/style/asset catalog while retaining this project's deterministic local data and one-click application.

Implemented:

- All / Favorites / Recent scopes.
- Name, category and recently-used sorting.
- Grid/list view controls for Assets and Libraries.
- Category filters that are derived from the actual catalog, including imported custom entries.
- A non-nested asset-card structure so add and favorite actions remain independent and keyboard reachable.

### 2. Responsive design needs explicit layout intent

Figma's auto layout model distinguishes vertical, horizontal and grid flows, then separates spacing (padding/gap) from resizing intent (hug, fill, fixed, min and max). Astro UI Designer already stores flow, grid and min/max CSS values; the next implementation priority is to expose those concepts in the inspector as clear, contextual controls instead of one large undifferentiated property list.

### 3. Tokens need context, not only values

Penpot and Figma both treat tokens/variables as reusable values that can change by context: theme, breakpoint, language or platform. The current theme token editor already preserves raw CSS values and DTCG import/export. The next safe increment is to make active theme/context visible beside fields, then add alias/reference suggestions without destroying literal CSS authored by the user.

### 4. Standalone and VS Code are one product

The VS Code webview must be treated as a lifecycle-managed editor surface: keep source and catalog state in the project model, avoid browser-only assumptions, and preserve parity byte-for-byte where the UI is shared. Every new catalog control is mirrored and covered by the same static and runtime smoke tests.

## Follow-up backlog

1. Add context-aware token alias suggestions to numeric/color/CSS fields.
2. Add explicit auto-layout mode presets: vertical, horizontal, wrap and grid with hug/fill/fixed controls.
3. Add multi-select and drag-to-group for custom catalog entries.
4. Add a compact command-history strip showing the last reversible mutation.
5. Add visual regression checkpoints for Code/Split, asset list view and library filtering at narrow widths.
