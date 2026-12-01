# Penpot-informed prototype and live round-trip workflow

This project uses public Penpot user-guide behavior as clean-room UX reference.
The implementation does not copy Penpot source code or private data formats.

## Interaction model

Penpot presents prototyping as a visible connection from a hotspot to a board:

`trigger → action → destination/overlay → animation`

The designer stores that tuple in `node.design.interactions`. Supported triggers
are click, mouse enter, mouse leave, and after delay. Actions cover navigate,
open/toggle/close overlay, previous screen, and open URL. Each connection also
keeps animation and overlay metadata, so simulation, the canvas, and exported
interchange can use the same intent.

## Multi-page representation

- Pages remain independent document tabs and source export units.
- `project.design.flows` stores named starting points (`startPageId`), allowing
  multiple user journeys over the same page set.
- `prototypeEdges()` resolves page, same-page node, and external destinations
  into one graph for the Prototype workbench, canvas wires, and diagnostics.
- Prototype mode draws colored wires, hotspot dots, destination labels, and a
  flow badge without changing the design canvas geometry.
- Each named flow exposes a preview button in the Prototype workbench. Preview
  selects the flow's start page and opens Simulation, so the authored journey
  can be tested immediately without switching tabs to find a separate launch
  control.

## Live import ↔ export cycle

The Round-trip bridge now exposes:

- `refreshWorkspaceNow()` — source workspace → visual model;
- `exportToWorkspace()` — visual model → generated backend files;
- `syncNow('auto'|'source-to-design'|'design-to-source')`;
- `setLiveLoop({enabled,mode,debounceMs})`.

In Code/Split mode, `Refresh Canvas` first commits the current editor buffer and
then runs the same source-to-design refresh. Snapshot/browser workspaces use the
local neutral parser, while rooted workspaces keep the AST-backed adapter path;
both preserve page identity and nested route boundaries.

`bidirectional-auto` waits for a short debounce after design edits, writes only
non-conflicting generated files, and pauses when source and design are both
dirty. The existing AST/source-mapping history remains available for reviewed
patches. A conflict is reported rather than overwriting a hand-edited source.

## UX decisions carried forward

- Keep low-frequency controls in a dockable workbench, but make Prototype mode
  a first-class editor mode so connections are visible where they are authored.
- Keep named flows separate from page tabs; page order is not a user journey.
- Use a single connection graph for visual wires, simulation hotspots, and
  source/interchange diagnostics to prevent divergent representations.
- Keep a manual-review path even when auto sync is enabled.
