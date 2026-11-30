# Event model (pages talking to each other)

| Trigger (`when`) | Fires |
|---|---|
| `click`, `input`, `change`, `submit`, `focus`, `blur`, `mouseenter`, `mouseleave` | on that element |
| `pageEnter` | when the page opens; put it on the **page root** |
| `pageLeave` | before navigating away |
| `on:<name>` | when some action emits `<name>` |

| Action (`do`) | Needs |
|---|---|
| `navigate` | `to`: page name or route; may end with `?key=value` |
| `emit` | `value`: event name; `payload`: `"k=v; k2={{state.x}}"`; `deliver`: `here` / `next` / `both` |
| `setState` | `value`: `"name=value"` (values may use templates) |
| `toggleState` | `value`: variable name |
| `setText` | `target` node id, `value` text |
| `show` / `hide` / `toggleClass` / `scrollTo` | `target` node id |
| `previous` | — (go back) |

Templates usable in `value`, `payload` and `condition`:
- `{{state.x}}` shared state (kept across pages)
- `{{event.x}}` payload of the event; on `pageEnter` also `from` (previous route) and `route`; on `input`/`change` the field value is `{{event.value}}`
- `{{query.x}}` URL query of the current page

Order when a page opens: its `pageEnter` actions run first, then queued (`deliver: next`) events.

Check the wiring with `events` (who emits / who listens) and `check` (warns about events nobody listens to).
