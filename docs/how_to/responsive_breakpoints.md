# How to work with responsive breakpoints

1. Create/rename breakpoints in Project Settings.
2. Keep shared intent in `style.base`.
3. Switch to a breakpoint before making an override; direct manipulation and Layout Tools write geometry to the active breakpoint layer.
4. Prefer semantic Row/Grid/Container rules over per-breakpoint absolute positions.
5. Use container queries for component-level responsiveness where viewport breakpoints are too global.
6. Run responsive audits at representative widths before export.
7. Remove redundant overrides when a breakpoint value becomes identical to base.

## Compare every breakpoint side by side

**View → Show All Breakpoints Side by Side** (`Ctrl+Alt+B`) renders every breakpoint next to the canvas:

- The breakpoint you are editing is labelled **editing**. The others are live previews of the same page.
- The boards keep the order of the breakpoint list, so they do not move when you switch breakpoints.
- Click a preview to make that breakpoint active. If you click an element, it is also selected, so the next edit goes into that breakpoint's override layer.
- **Fit** sizes all boards together to fit the canvas.
- The view is remembered between sessions. Run the command again to turn it off.

## Find and replace across the project

**Edit → Find in Project** (`Ctrl+F`) and **Edit → Find and Replace** (`Ctrl+H`) open a panel over the canvas. The panel does not block the editor.

- **Scopes**: Text (text, labels, placeholders, alt text), Props (other string props such as `href`), Styles (CSS values at every breakpoint) and Layer names. Tick **This document** to search only the open page or component.
- **Options**: match case (`Aa`), whole word and regular expressions (`.*`). In regex mode the replacement can use `$1` groups. In plain mode `$` is inserted as typed.
- Results are grouped by page and component. Click a result, or press `Enter` / `Shift+Enter`, to jump to it. A style match also switches to its breakpoint.
- **All** replaces every match. **Replace** replaces only the checked results. Each is one undo step.
- Style replacement is useful for tokenising values, for example replacing `16px` with `var(--space-4)` in Styles scope.

