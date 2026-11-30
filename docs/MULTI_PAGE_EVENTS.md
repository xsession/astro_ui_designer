# Multi-page interaction through events

Pages talk to each other through four building blocks. The **simulator** (Simulate mode, MCP simulation tools) and the **exported Astro runtime** (`src/scripts/ui-runtime.ts`) share the same rules (`standalone/js/page-events.js`), so a prototype behaves like the shipped site.

| Building block | Configure in the Actions panel | What happens |
|---|---|---|
| **Navigate to a page** | *Do:* `navigate`, *To page:* pick a page, *Query / hash:* `?tab=2` | Stored as the page id and resolved to the page's current route at export time, so renaming a route never breaks links. |
| **Page hooks** | *When:* `Page enter` / `Page leave` (usually on the page itself) | Enter runs after the page loads; leave runs before a navigate action and when the browser hides the page. |
| **Custom events** | Sender: *Do:* `emit`, *Event name*, *Payload*, *Deliver to*. Receiver: *When:* `On "name"` | Delivered to every listener on the chosen page(s); listeners read the payload as `{{event.key}}`. |
| **Shared state** | `setState` / `toggleState`, bindings, `{{state.x}}` | One state for the whole app: kept for the browser session in the export, and for the whole session in the simulator. |

## Delivery

| Deliver to | Meaning |
|---|---|
| This page | Listeners on the current page run immediately. |
| Next page | The event is queued and delivered right after the next page's `Page enter` actions. |
| This page and next page | Both. |

Order on arrival: **Page enter actions → queued events** (oldest first). Delivery stops after 8 nested events (an event whose listener emits it again), so loops can't freeze the page.

## Values available to listener actions

- `{{event.<key>}}` — payload keys. Page enter also gets `from` (the previous route), `route`, and the URL query. Page leave gets `to`.
- `{{query.<key>}}` — the current page's URL query.
- `{{state.<key>}}` — shared state.

All three also work in conditions (*Only if*), e.g. `event.qty == 2`.

## Example: Shop → Cart

| Page | When | Do |
|---|---|---|
| Shop · Buy button | click | emit `cart-added`, payload `sku=A1; qty={{state.qty}}`, deliver *this page and next page* |
| Shop · Buy button | click | navigate to **Cart**, query `?from=shop` |
| Shop · page | On "cart-added" | setText Toast → `Added {{event.sku}}` |
| Cart · page | Page enter | setText Title → `Arrived from {{event.from}} via {{query.from}}` |
| Cart · page | On "cart-added" | setText Line → `{{event.qty}} × {{event.sku}}` |
| Cart · page | Page leave | setState `leftCart=true` |

I ran this exact project through the simulator (`tests/page-events.test.mjs`). I also exported it, type-stripped the generated runtime, and clicked through it in a real browser. Results:

- **Title:** "Arrived from / via shop".
- **Line:** "2 × A1".
- **Shared state:** `lastSku=A1` was still there on the Cart page.
- **Back to Shop:** `leftCart=true` was set.

## The Events panel

Bottom dock → **Flow → Events** shows:

- every custom event, who emits it (page · element · trigger · delivery) and who listens;
- all page-to-page navigations;
- the page hooks;
- problems.

Click any item to jump to that element on its page. The same problems appear in **Problems**:

| Code | Meaning |
|---|---|
| `EVENT_NO_LISTENER` | Something emits an event that nothing listens for. |
| `EVENT_NEVER_EMITTED` | A page listens for an event that nothing emits. |
| `EVENT_OTHER_PAGE` (info) | The listeners are on another page, but delivery is "this page". |
| `NAVIGATE_MISSING_PAGE` | Navigation to a page that was deleted. |

## Runtime storage keys (export)

`sessionStorage`: `aud:state` (shared state), `aud:pending-events` (queued events, the last 20 at most), `aud:last-route` (source of `{{event.from}}`).
