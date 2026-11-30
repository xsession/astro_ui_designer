---
name: universal-ui-designer
description: Build and edit Universal UI Designer projects (pages, components, styles, cross-page events) through the local MCP tools, then simulate and export to Astro/React/Vue/Svelte/HTML. Use when asked to create or change a UI, page, form, navigation flow or interaction in a designer-project.json.
---

# Universal UI Designer — working with the MCP tools

You edit a **design project file** through tools. You never write HTML by hand; you add nodes, set styles and wire behaviour, then export.

## Always follow this loop

1. `catalog` once — learn the component types (`*` means it can hold children).
2. `outline` (optionally `{"page":"Home"}`) — get the real ids. **Copy ids exactly**; never invent them.
3. Make changes. Prefer **one `batch` call** for a whole section instead of many single calls.
4. `outline` again to confirm, then `check`. Fix every ERROR.
5. If there is behaviour, `simulate` it.
6. `export` only when asked.

If a tool returns `Error:`, read the suggestion in the message and retry **once** with the corrected value. If something went wrong, call `undo`.

## Building with `batch` (preferred)

```json
{"ops":[
  {"op":"add","type":"section","as":"hero","style":{"padding":"48px","display":"flex","flexDirection":"column","gap":"16px"}},
  {"op":"add","parent":"$hero","type":"heading","text":"Join the beta","level":1},
  {"op":"add","parent":"$hero","type":"button","text":"Sign up","as":"cta"},
  {"op":"wire","id":"$cta","when":"click","do":"navigate","to":"Thanks"}
]}
```

- `"as":"name"` names a new node; later ops use `"$name"`.
- Without `parent`, nodes go into the page root (use `"page":"About"` to choose the page).
- A batch is all-or-nothing: if one op fails, nothing is saved; fix that op and resend the whole batch.

## Layout and style rules

- Containers: `section`, `container`, `row` (horizontal), `column` (vertical), `grid`, `card`, `header`, `footer`, `nav`, `form`.
- Style is CSS with camelCase or kebab-case keys: `{"display":"grid","gridTemplateColumns":"repeat(3, 1fr)","gap":"24px"}`.
- Use design tokens when they exist: `var(--color-primary)`, `var(--radius-md)`, `var(--space-4)`.
- Responsive overrides: `update` with `"breakpoint":"tablet"` or `"mobile"`.

## Behaviour (wire)

| Goal | wire arguments |
|---|---|
| Go to another page | `{"id":BTN,"when":"click","do":"navigate","to":"Cart?from=shop"}` |
| Save a value | `{"id":INPUT,"when":"input","do":"setState","value":"email={{event.value}}"}` |
| Run something when a page opens | `{"id":PAGE_ROOT,"when":"pageEnter","do":"setText","target":TITLE,"value":"Hi {{query.name}}"}` |
| Tell another page something | sender: `{"do":"emit","value":"cart-added","payload":"sku=A1","deliver":"next"}` + receiver on that page: `{"when":"on:cart-added","do":"setText","target":LINE,"value":"{{event.sku}}"}` |
| Show/hide | `{"do":"show","target":ID}` / `{"do":"hide","target":ID}` |

- `deliver`: `here` (current page), `next` (after the next navigation), `both`.
- Shared state (`variable` tool, `setState`) survives page changes.
- See `references/events.md` for the full event model.

## Common mistakes to avoid

- Adding children to a non-container (heading, text, button, image, input). Add to their parent instead.
- Using a page name where a node id is required, or vice versa. `outline` shows both.
- Forgetting `deliver:"next"` when the listener is on the page you navigate to.
- Writing `setState` values without `name=value`.
- Calling `export` before `check` reports 0 errors.

More recipes: `references/recipes.md`.
