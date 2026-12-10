<!-- GENERATED FILE. Source: docs/scripts/generate_reference.mjs -->

# Commands and default hotkeys

Generated from `commandDefinitions()` in `standalone/js/app.js`. User overrides are project/local preferences and are not listed here.

## Core commands (101)

| Command ID | Category | Label | Default bindings | Description |
|---|---|---|---|---|
| `project.new` | Project | New Project | `Ctrl+N`, `Alt+Shift+N` | Create a new sample designer project. |
| `project.open` | Project | Open Project… | `Ctrl+O` | Open a saved .astro-ui.json project file. |
| `project.save` | Project | Save Project | `Ctrl+S` | Save to the project file. The first save asks where. |
| `project.saveAs` | Project | Save Project As… | `Ctrl+Shift+S` | Save the project to a new file. |
| `project.exportAstro` | Project | Export Astro ZIP | `Ctrl+Shift+E` | — |
| `project.exportPrototype` | Project | Export Prototype (HTML) | `Ctrl+Alt+P` | One self-contained HTML file with every page, interactions, state and images. Opens offline in any browser. |
| `project.settings` | Project | Project Settings | — | — |
| `project.breakpoints` | Project | Manage Breakpoints | — | — |
| `project.exampleMprog` | Project | Load Desktop Tool Example | — | Load the bundled desktop tool project that was converted from a Draw.io diagram. |
| `page.new` | Page | Create Page | `Ctrl+Alt+N` | — |
| `page.edit` | Page | Edit Active Page | — | — |
| `page.duplicate` | Page | Duplicate Active Page | — | — |
| `page.delete` | Page | Delete Active Page | `Ctrl+Shift+Delete` | — |
| `edit.undo` | Edit | Undo | `Ctrl+Z` | — |
| `edit.redo` | Edit | Redo | `Ctrl+Y`, `Ctrl+Shift+Z` | — |
| `edit.cut` | Edit | Cut Node | `Ctrl+X` | — |
| `edit.copy` | Edit | Copy Node | `Ctrl+C` | — |
| `edit.paste` | Edit | Paste Node | `Ctrl+V` | — |
| `edit.duplicate` | Edit | Duplicate Node | `Ctrl+D` | — |
| `edit.find` | Edit | Find in Project | `Ctrl+F` | Search text, props, style values and layer names across every page and component. |
| `edit.replace` | Edit | Find and Replace | `Ctrl+H` | Replace text, props, style values or layer names project-wide as one undoable change. |
| `view.handoff` | View | Dev Mode (Inspect & Handoff) | `F9` | Read-only canvas: inspect specs and code, measure distances, mark ready for dev and review changes. |
| `view.allBreakpoints` | View | Show All Breakpoints Side by Side | `Ctrl+Alt+B` | Render every breakpoint next to the active canvas; click one to edit it. |
| `edit.copyFormat` | Edit | Copy Format | `Ctrl+Shift+C` | Copy the style and effects of the selection. |
| `edit.pasteFormat` | Edit | Paste Format | `Ctrl+Shift+V` | Apply a copied style to the selection (keeps size and position). |
| `edit.quickInsert` | Edit | Quick Insert… | — | Insert a common element at the cursor (double-click empty canvas). |
| `selection.extractComponent` | Selection | Extract as Component… | — | — |
| `view.toggleGrid` | View | Toggle Canvas Grid | — | — |
| `view.toggleSnap` | View | Toggle Snap to Grid | — | — |
| `edit.delete` | Edit | Delete Node | `Delete` | — |
| `layout.wrapRow` | Layout | Wrap in Row | `Ctrl+Alt+R` | — |
| `layout.wrapColumn` | Layout | Wrap in Column | `Ctrl+Alt+C` | — |
| `layout.moveUp` | Layout | Move Node Up | `Alt+ArrowUp` | — |
| `layout.moveDown` | Layout | Move Node Down | `Alt+ArrowDown` | — |
| `layout.infer` | Layout | Infer Selected Layout | — | — |
| `selection.all` | Selection | Select All Canvas Objects | `Ctrl+A` | — |
| `selection.group` | Selection | Group Selection | `Ctrl+G` | — |
| `selection.ungroup` | Selection | Ungroup Selection | `Ctrl+Shift+G` | — |
| `selection.front` | Selection | Bring to Front | `Ctrl+Shift+BracketRight` | — |
| `selection.back` | Selection | Send to Back | `Ctrl+Shift+BracketLeft` | — |
| `selection.forward` | Selection | Bring Forward | `Ctrl+BracketRight` | — |
| `selection.backward` | Selection | Send Backward | `Ctrl+BracketLeft` | — |
| `selection.flipH` | Selection | Flip Horizontal | — | — |
| `selection.flipV` | Selection | Flip Vertical | — | — |
| `selection.lock` | Selection | Toggle Selection Lock | `Ctrl+Shift+L` | — |
| `layout.alignLeft` | Layout | Align Left | — | — |
| `layout.alignHCenter` | Layout | Align Horizontal Centers | — | — |
| `layout.alignRight` | Layout | Align Right | — | — |
| `layout.alignTop` | Layout | Align Top | — | — |
| `layout.alignVCenter` | Layout | Align Vertical Centers | — | — |
| `layout.alignBottom` | Layout | Align Bottom | — | — |
| `layout.distributeH` | Layout | Distribute Horizontally | — | — |
| `layout.distributeV` | Layout | Distribute Vertically | — | — |
| `layout.tidyH` | Layout | Tidy Horizontal Spacing | — | — |
| `layout.tidyV` | Layout | Tidy Vertical Spacing | — | — |
| `view.prototype` | View | Prototype Mode | `F3` | Show interaction wires and named flows over the canvas. |
| `view.design` | View | Design Mode | `F2` | — |
| `view.split` | View | Split Design / Code | `F4` | — |
| `view.code` | View | Code Mode | `F5` | — |
| `view.preview` | View | Preview Mode | `F6` | — |
| `view.lab` | View | Component Lab | `F8` | — |
| `view.simulate` | View | Page / Project Simulation | `F7` | — |
| `view.zoomIn` | View | Zoom In | `Ctrl+Equal` | — |
| `view.zoomOut` | View | Zoom Out | `Ctrl+Minus` | — |
| `view.zoomReset` | View | Reset Zoom | `Ctrl+0` | — |
| `view.fit` | View | Fit Artboard | `Ctrl+Shift+0` | — |
| `view.commandPalette` | View | Command Palette | `Ctrl+Shift+P` | — |
| `view.panelNavigator` | View | Panel Navigator | `Ctrl+Alt+L` | Find any relocatable panel without scrolling a tab strip. |
| `view.focusMode` | View | Toggle Focus Mode | `Ctrl+Shift+F` | Temporarily hide docks and give the canvas the full workspace. |
| `view.themeSystem` | View | Theme: Follow System | — | — |
| `view.themeContrast` | View | Theme: High Contrast | — | — |
| `view.density` | View | Toggle Compact Density | — | Switch between comfortable and compact control sizes. |
| `view.toggleTheme` | View | Toggle Dark / Light Theme | — | Switch the editor chrome between the dark and light theme. |
| `view.guidedMode` | View | Toggle Guided Next Step | `Ctrl+Alt+G` | Show one clear next action in the status bar. |
| `view.resumeRecovery` | View | Resume Last Session | — | Restore the most recent interruption-safe recovery snapshot. |
| `view.hotkeys` | View | Hotkey Editor | `Ctrl+Alt+K` | — |
| `view.toggleBottom` | View | Toggle Bottom Dock | `Ctrl+J` | — |
| `view.docks` | View | Dock Layout Menu | `Ctrl+Shift+D` | — |
| `workspace.importRendered` | Workspace | Import Rendered UI… | — | Run a web app (or connect to it) and capture its rendered interface as editable layers. For UIs built at runtime: custom elements, DOM code, Lit, Angular, jQuery. |
| `workspace.captureWriteback` | Workspace | Write Design Changes to Source… | — | For a captured app: patch the edited CSS rules and texts in its source, after reviewing each file. |
| `workspace.captureScreen` | Workspace | Capture Screen as Page | — | Capture what the running app shows now (Live view) as a new page of editable layers. |
| `workspace.trainFramework` | Workspace | Train a Framework… | — | Teach the designer an unsupported UI framework from example code, map its widgets, and save a shareable import/export plugin. |
| `project.exportTrained` | Project | Export with a Trained Plugin… | — | Write the current page in a framework you trained (Train a Framework). |
| `workspace.learnFramework` | Workspace | Learn a Python Framework… | — | Analyze Python GUI examples and save a reusable importer plugin. For other languages use Train a Framework. |
| `workspace.importExisting` | Workspace | Import Existing Project… | `Ctrl+Shift+I` | Browse a project folder, auto-detect an installed round-trip adapter, and import its UI. |
| `workspace.open` | Workspace | Open Workspace | `Ctrl+Alt+O` | — |
| `workspace.rescan` | Workspace | Rescan Workspace | — | — |
| `sync.sourceToDesign` | Workspace | Sync Source → Design | — | Import the current workspace source into the canvas. |
| `sync.designToSource` | Workspace | Sync Design → Source | — | Export the edited design into the workspace source. |
| `workspace.liveLoop` | Workspace | Live Loop Settings… | — | — |
| `workspace.livePreview` | Workspace | Live Preview | — | — |
| `workspace.connectPreview` | Workspace | Connect Running Preview | — | — |
| `help.startScreen` | Help | Start Screen | — | Templates, recent projects and appearance. |
| `agent.open` | Workspace | Open Design Agent | — | Prompt a local model using the canvas selection and review its draft. |
| `sync.agentLink` | Workspace | Toggle Agent Link | — | Keep the design in step with designer-project.json in the workspace, so a local AI agent can read and edit it through the MCP server. |
| `help.documentation` | Help | Documentation | `F1` | Open the user guide in your browser. |
| `help.tutorials` | Help | Tutorials | — | Step-by-step lessons with videos, from first page to source round-trip. |
| `help.reportIssue` | Help | Report an Issue… | — | Open the issue tracker in your browser. |
| `help.about` | Help | About Universal UI Designer | — | — |
| `workspace.roundtrip` | Workspace | Open Round-trip Studio | `Ctrl+Alt+T` | — |
| `build.validate` | Build | Validate Project | `Ctrl+Alt+V` | — |

## Panel commands (45)

Every relocatable panel is also a command and can receive a custom hotkey.

| Command ID | Category | Panel | Binding |
|---|---|---|---|
| `panel.left.palette` | Panels | Palette | user-assignable |
| `panel.left.project` | Panels | Project | user-assignable |
| `panel.left.components` | Panels | Components | user-assignable |
| `panel.left.assets` | Panels | Assets | user-assignable |
| `panel.left.sources` | Panels | Sources | user-assignable |
| `panel.right.properties` | Inspectors | Properties | user-assignable |
| `panel.right.layout` | Inspectors | Layout | user-assignable |
| `panel.right.actions` | Inspectors | Actions | user-assignable |
| `panel.right.bindings` | Inspectors | Bindings | user-assignable |
| `panel.right.code` | Inspectors | Code | user-assignable |
| `panel.right.variants` | Inspectors | States / Variants | user-assignable |
| `panel.right.data` | Inspectors | Data | user-assignable |
| `panel.right.effects` | Inspectors | Effects | user-assignable |
| `panel.right.composition` | Inspectors | Composition | user-assignable |
| `panel.right.story` | Inspectors | Story | user-assignable |
| `panel.bottom.problems` | Workbenches | Problems | user-assignable |
| `panel.bottom.objects` | Workbenches | Layers | user-assignable |
| `panel.bottom.manual` | Workbenches | Layout Tools | user-assignable |
| `panel.bottom.css` | Workbenches | CSS Tools | user-assignable |
| `panel.bottom.state` | Workbenches | State | user-assignable |
| `panel.bottom.animation` | Workbenches | Animation | user-assignable |
| `panel.bottom.tokens` | Workbenches | Design Tokens | user-assignable |
| `panel.bottom.libraries` | Workbenches | Libraries | user-assignable |
| `panel.bottom.actions` | Workbenches | Connections | user-assignable |
| `panel.bottom.content` | Workbenches | Content | user-assignable |
| `panel.bottom.locales` | Workbenches | Locales | user-assignable |
| `panel.bottom.tests` | Workbenches | Tests | user-assignable |
| `panel.bottom.storybook` | Workbenches | Story Results | user-assignable |
| `panel.bottom.queries` | Workbenches | Queries | user-assignable |
| `panel.bottom.templates` | Workbenches | Templates | user-assignable |
| `panel.bottom.usages` | Workbenches | Usages | user-assignable |
| `panel.bottom.audit` | Workbenches | Audit | user-assignable |
| `panel.bottom.git` | Workbenches | Git | user-assignable |
| `panel.bottom.simulation` | Workbenches | Simulation | user-assignable |
| `panel.bottom.prototype` | Workbenches | Prototype | user-assignable |
| `panel.bottom.events` | Workbenches | Events | user-assignable |
| `panel.bottom.comments` | Workbenches | Comments | user-assignable |
| `panel.bottom.inspect` | Workbenches | Inspect | user-assignable |
| `panel.bottom.interchange` | Workbenches | Interchange | user-assignable |
| `panel.bottom.integrations` | Workbenches | Integrations | user-assignable |
| `panel.bottom.roundtrip` | Workbenches | Round-trip | user-assignable |
| `panel.bottom.hotkeys` | Workbenches | Hotkeys | user-assignable |
| `panel.bottom.history` | Workbenches | History | user-assignable |
| `panel.bottom.workspaces` | Workbenches | Workspaces | user-assignable |
| `panel.bottom.console` | Workbenches | Console | user-assignable |
