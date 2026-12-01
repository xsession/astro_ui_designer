# Live previews

A live preview connects the canvas to a running application. It is useful for inspecting dynamic content that a static importer cannot reconstruct. A preview is not itself proof that every displayed value can be mapped to a source edit.

## Web applications

A connected web preview uses a local bridge to display the application and identify supported elements. Mapped literals, some generated content and supported runtime expressions can be reviewed before source changes are applied. Menus, dialogs, tooltips and computed data depend on the target framework and mapping coverage.

Use the running preview to open a menu or dialog, then activate **Select element** and choose the item to edit. Selection mode intercepts the selection gesture so an open menu is not dismissed; normal application interaction resumes after selection. Preview-only values can be reset and do not change application data. A supported source edit can be reviewed before applying it, while values without a reliable source mapping remain preview-only or require choosing a matching literal.

For managed previews, the standalone host waits for the development server's reported local frontend URL, which allows projects such as Chrono to use their configured port. If the server does not report a `Local:` URL, start it separately and use **Tools → Connect running preview…**.

![A connected project in the designer](../assets/images/imported_web_preview.png)

## Tkinter applications

The Tkinter bridge starts the selected Python application and keeps its GUI and callbacks in that process. The canvas reconstructs common widgets and simple layout; button and menu actions, variables and supported dialogs can interact with the real process. Selecting a uniquely mapped widget can support reviewed text edits.

Canvas rectangles, ovals, lines, polygons and text are represented, along with scales and listboxes. A selected canvas item's text or fill can be changed **in the running process only**. Canvas images, embedded windows, complex layouts and arbitrary native widgets are not fully represented. A graphical display and Python with Tkinter are required.

![A running Tkinter canvas item being edited](../assets/images/tkinter_canvas_edit.png)

## Qt Widgets and learned plugins

The built-in Qt adapter targets Qt Quick/QML. Python Qt Widgets projects can be analyzed by a learned plugin for an approximate **static** import, but their running graphics and behavior are not reproduced by that plugin. The [framework tutorial](../tutorials/learn_framework.md) explains the boundary.
