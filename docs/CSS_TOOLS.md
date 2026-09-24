# CSS Tools workflow

CSS Tools is the compact style workbench for the selected node. It edits the
active breakpoint and pseudo-state directly, so the same declarations are
visible in Design, Code, Split and generated Astro output.

## Fast path

1. Select a node and open **CSS Tools** from the bottom workbench.
2. Choose **Base**, **Hover**, **Focus**, **Focus visible**, **Active** or
   **Disabled**.
3. Use a quick builder for common intent, then refine the generated values in
   the declaration list.
4. Use **Copy CSS** or **Code/Split → Refresh Canvas** to inspect the
   source-to-canvas result.

## Presets

| Preset | Declarations | Intended use |
| --- | --- | --- |
| Flex row | `display`, `flex-direction`, `align-items`, `gap` | Toolbar or inline control groups |
| Grid cards | `display`, `grid-template-columns`, `gap` | Repeated card layouts |
| Card surface | `border-radius`, `box-shadow` | Elevation and containment |
| Lift interaction | `transform`, `transition` | Hover/focus affordance base |
| Soft filter | `filter` | Light contrast/saturation treatment |

Presets only write normal CSS properties. They do not replace custom CSS,
source mappings, component actions or responsive rules outside the active
breakpoint/state. Apply a preset first, then edit the declarations or add a
CSS variable when the project needs a design-specific value.

The utility functions are covered by `tests/css-tools.test.mjs` and are mirrored
into the VS Code webview designer.
