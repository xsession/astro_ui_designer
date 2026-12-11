# Global tooltips

Universal UI Designer uses one tooltip layer for contextual help across the workbench.

## Covered surfaces

- Toolbar and workbench controls; menu commands use their visible labels and keyboard shortcuts.
- Main toolbar commands, including compact alignment icons such as `L`, `HC`, `VC`, `DH`, and `DV`.
- All 40 relocatable dock tabs.
- Palette components generated from the component registry.
- Floating-dock L/R/B/home controls and dock context-menu commands.
- Dock splitters, document tabs, and draggable/reorderable workbench sections.
- Source editor, live-preview, Component Lab and responsive breakpoint controls.
- Dynamically generated controls with useful descriptions, including icon buttons and explicitly documented fields.

## Behavior

Hovering an eligible control shows useful help after a 900 ms pause. A keyboard navigation focus shows it immediately; a mouse click dismisses it. Menu items, canvas content, ordinary labelled fields and buttons whose help would repeat their visible label do not generate hover popups. The tooltip stays inside the viewport and closes on pointer exit, focus loss or Escape. Native titles on enabled controls are moved to the custom tooltip to prevent two popups; disabled controls retain their native title.

## Architecture

`standalone/js/tooltips.js` exports explicit metadata plus semantic fallback rules. `installTooltipSystem()` is called once after docking is initialized. A `MutationObserver` annotates newly created menu and workbench controls so feature modules do not need manual tooltip setup.

To add special help for a new static command, add its element ID to `STATIC_CONTROL_TOOLTIPS`. New dock panels should add a description to `DOCK_PANEL_TOOLTIPS`. Palette items, dock actions, icon buttons and layout/style action datasets can supply contextual help automatically.
