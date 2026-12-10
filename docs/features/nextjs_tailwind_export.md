# Next.js + Tailwind export, code components, design-system lint and Git PRs

These four features close the remaining P1 items from the [competitor gap report](../archive/reports/designer_competitor_feature_gaps.md).

## Next.js export

**File → Export → Export Next.js + Tailwind ZIP** (`project.exportNext`) writes a Next.js App Router project:

| File | Contents |
| --- | --- |
| `app/page.tsx`, `app/<route>/page.tsx` | One server component per page, with `metadata` from the page SEO fields |
| `app/layout.tsx` | Root layout; imports `globals.css` and mounts `<UiRuntime />` |
| `app/globals.css` | `@import "tailwindcss"` plus the design tokens and base styles in `@layer base` |
| `components/<Name>.tsx` | One component per designer component, with typed props, defaults and `{children}` for the slot |
| `lib/ui-runtime.ts` | The same runtime the Astro export uses: actions, shared state, cross-page events, animations |
| `components/UiRuntime.tsx` | A client component that loads the runtime once |

- **Tailwind mode** (the default) converts every style to Tailwind v4 utilities.
  - Known values map to named utilities (`p-6`, `flex-col`, `rounded-full`, `grid-cols-3`).
  - Other values use arbitrary values (`text-[52px]`, `bg-[var(--color-surface)]`).
  - Tablet and mobile styles become `max-[960px]:` and `max-[640px]:` variants.
  - Shorthands that have no faithful utility (`border*`, `transform`, `filter`, `transition`, `outline`) stay in `style={{…}}`.
- **Plain-CSS mode** (`project.exportNextCss`) keeps the per-element rules of the Astro export in `globals.css` instead.
- Every element keeps its `ui-<id>` class and `data-ui-id`. Actions, bindings and visibility rules are written as `data-ui-*` attributes, the same as in the Astro export. As a result, behaviour, shared state and cross-page events work unchanged.
- The local MCP server and the in-editor agent accept `export` with `target: "next"` or `"next-css"` (and `"prototype"` for the [shareable prototype](../how_to/share_prototype.md)).

## Code Component Mapping

**File → Export → Code Component Mapping…** maps a designer element type (for example `<button>`) or a designer component to a real React component in your codebase:

- **Import path**: a package, an alias (`@/components/ui/button`) or a path relative to the project root (`./components/Pill`). Relative paths are rewritten for nested routes.
- **Component name** and **export kind**: `import { Button }` or `import Button`.
- **Prop mapping**: one `designer=component` pair per line. `text=children` renders the element text as children; booleans become bare attributes, and numbers become `{n}`.
- **Styling**: pass the generated `className` and inline style, or not.

The mappings are stored in `project.codeComponents`. The Next.js export imports each mapped component once per page and renders it in place of plain HTML.

## Design-system lint

The Problems panel now checks every style value against the active theme's tokens:

| Code | Severity | Meaning | Fix |
| --- | --- | --- | --- |
| DS001 | warning | The value equals a token, or a colour matches a token colour | **Fix** → `var(--token)` |
| DS002 | info | A raw colour that is not a token | Add a token, or use an existing one |
| DS003 | info | Spacing or radius that is off the token scale | **Snap to token** → nearest `var(--space-*)` / `var(--radius-*)` |

**Use tokens (n)** in the Problems toolbar applies every DS001 fix as one undoable change.

## Git branches, push and pull requests

The Git panel has a branch bar: switch branches, see ahead/behind counts, and see the upstream and remote. It also gains three buttons:

- **New branch** validates the name with `git check-ref-format` and then runs `git switch -c`.
- **Push** runs `git push -u origin <branch>`. It asks for confirmation before pushing the default branch.
- **Create PR** pushes first, then runs `gh pr create` with a title, body, base and draft option. Then it shows a toast with an *Open* link.
  - It needs the GitHub CLI (`gh`) to be installed and authenticated.
  - If `gh` is missing, the error says so.

All routes (`/api/git/branches`, `branch`, `switch`, `push`, `pr`) sit behind the launcher's token, Host and Origin checks.
