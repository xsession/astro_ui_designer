# How to hand off designs to developers (Dev mode)

Switch to **Dev** in the mode bar (`F9`, or View → Dev Mode) when a design is ready to build. Dev mode is **read-only**: edits are blocked with a reminder to switch back to Design (`F2`). Only handoff marks can be changed.

## Inspect and measure

- **Click** any element to inspect it. The right dock becomes the **Inspect** panel.
- **Hover** another element to see redline distances to the selection and the hovered element's size. All values are design pixels, independent of zoom.
- The Inspect panel shows:
  - **Layout**: width, height, position in the parent, flex or grid settings, radius, and a **box model** (margin, border, padding, content).
  - **Typography**: font, size, weight, line height, letter spacing, alignment and colour.
  - **Colours** with swatches. A colour that comes from a design token, or equals one, shows the token name.
  - **Tokens used** by the element, with their resolved values.
  - **Code**: authored CSS including breakpoint `@media` overrides and hover/focus states, Tailwind classes (same mapping as the Next.js export), and HTML.
- Click a value to copy it. **Copy** copies the whole code tab.
- The breakpoint picker changes the inspected breakpoint. Side-by-side breakpoints (`Ctrl+Alt+B`) work in Dev mode too.

## Mark ready for dev

Select a page root, section or component and press **Mark ready for dev**. You can add a note for developers, such as a ticket link or "use the existing Card". The mark stores a snapshot of the element and everything inside it.

- Marked elements carry a green **Ready for dev** label on the canvas.
- Later edits turn the label orange (**Changed**). The changed elements get a dashed orange outline, which you can switch off in the panel.
- **Review changes** lists every added, removed, moved or edited element since the mark, with each property's before and after value. Click an element name to jump to it.
- **Mark ready again** accepts the changes as the new baseline. **Clear mark** removes the mark.
- The **Ready for dev** list at the bottom of the panel shows every mark in the project with its status.

Marks are saved in the project file (`project.handoff`), so they travel with it through Git and to colleagues.
