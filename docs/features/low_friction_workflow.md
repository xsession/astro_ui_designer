# Low-friction workflow and cognitive accessibility

This is a product-design accommodation, not a clinical intervention or a
claim that every ADHD user works the same way. The goal is to reduce avoidable
friction while preserving the dense engineering surface, relocatable panels,
source control and expert shortcuts.

## Research basis

- W3C cognitive accessibility guidance recommends clear purpose, familiar
  hierarchy, clear controls, search, chunking, feedback, undo, predictable
  behavior, short critical paths, reduced interruptions and personalization:
  <https://www.w3.org/WAI/WCAG2/supplemental/>.
- W3C identifies ADHD among cognitive and learning disabilities and highlights
  navigation, memory, attention, comprehension, input assistance and adaptable
  presentation as relevant concerns:
  <https://www.w3.org/WAI/cognitive/>.
- Microsoft's Inclusive Design for Cognition work emphasizes co-design with
  neurodivergent users and removing small friction points that cause people to
  abandon a task:
  <https://www.microsoft.com/en-us/garage/wall-of-fame/inclusive-design-for-cognition/>.
- A 2026 Chalmers/University of Gothenburg user-centered study reported
  activation paralysis, hyperfocus/difficulty switching, working-memory gaps,
  sensory overload and setup/discoverability friction as important design
  considerations. It recommends low-friction capture, small actionable steps,
  gentle feedback and optional support rather than rigid or guilt-inducing
  workflows:
  <https://odr.chalmers.se/server/api/core/bitstreams/d60ef9bd-44e6-4ed5-b574-ec99dee1fd3d/content>.

## Product translation

| Need | Editor behavior |
| --- | --- |
| Start without planning | Palette, Import and Command Palette stay discoverable; the status bar offers one executable **Next** step. |
| Keep orientation | Status shows mode → page → selection, while the existing document tabs and persistent dock layout remain intact. |
| Know what just happened | The status context keeps a compact `Last: …` action with a full tooltip, so an interruption does not erase the immediate feedback trail. |
| Reduce switching cost | **Guide: On** routes the next action to the relevant panel, source editor, Problems, Prototype or Simulation control. |
| Avoid memory dependence | The next action is derived from current mode, dirty state, problems and source state; no extra checklist is required. |
| Preserve agency | Guided steps can be disabled and the setting persists locally. Expert users can keep using the command palette, editable hotkeys and relocatable panels. |
| Recover safely | Undo/redo, recovery snapshots, source mapping history, conflict review and visible modified/saved state remain authoritative. |
| Re-enter after interruption | A recent recovery snapshot is offered as the same single **Next** action (`Resume last session`), restoring document, selection, breakpoint, mode and zoom without an unsolicited modal. |
| Avoid command memory | The command palette remembers the last eight commands, puts them first when opened, and supports Up/Down/Home/End plus Enter keyboard navigation. |
| Avoid sensory overload | Focus mode remains available; guided mode is compact and does not add a new dock, modal or notification stream. |
| Keyboard confidence | All native controls expose a consistent `:focus-visible` ring, while the command palette exposes active-result semantics for keyboard users. |

## Current guided-step logic

1. A recoverable interruption snapshot exists → Resume last session.
2. Problems present → open Problems.
3. Code/Split source changed → Refresh Canvas.
4. Code/Split source clean → focus the source editor.
5. Prototype → open Prototype for interaction/flow authoring.
6. Simulation → focus Restart/hotspot controls.
7. Preview → focus Live Preview.
8. Unsaved design → Save.
9. Otherwise → activate Properties for styling or Palette for insertion.

The button is intentionally a single next action, not a mandatory wizard. The
user can ignore it, use a shortcut, or turn it off with **Guide: Off** / the
editable `Ctrl+Alt+G` command.

## Validation

- Static mode-surface and button wiring tests cover the Guide and Next controls.
- The visual smoke suite checks that the shell still loads.
- Standalone and VS Code designer assets remain byte-identical.
- The full aggregate suite must pass before packaging.

Future research should use short task-based co-design sessions with the actual
user rather than assuming that one ADHD profile represents everyone. Measure
time-to-first-action, abandoned task rate, mode-switch count, recovery success
and subjective overload; do not optimize only for clicks or completion speed.
