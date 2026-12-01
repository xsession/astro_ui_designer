# System overview

The designer separates the visual editing surface, a structured project model, source adapters, and the host that accesses files. This division lets the same interface run in a browser window, an Electron window, or a VS Code webview.

![System context diagram](../c4/diagrams/system_context.svg)

## Main parts

1. **Designer UI** renders the canvas, palette, inspector and workbenches. Selection, undo, pages and responsive styles are stored in the project model.
2. **Project model** holds pages and reusable components as node trees, with styles, properties, actions and source identities.
3. **Round-trip adapters** detect supported inputs, import source into a neutral representation and, where implemented, plan changes back to source.
4. **Host** provides local workspace, Git, model-provider and preview services. The standalone host is a Node process bound to loopback by default; the VS Code extension provides a message bridge to its workspace.
5. **Preview** displays either a generated view or a connected running application. It has different capabilities from source import.

The Electron app starts the same standalone host as a child process. Its desktop window uses a sandboxed renderer, and the host shuts down when the window closes. The default desktop host port is `18766`; the browser host defaults to `8766`.

## Project data and source

A visual project and its imported source files are related but distinct. A design change affects the model first. Source-backed changes need an adapter that can identify the intended source and construct a safe edit; generating a new export is a separate operation. See [source and round-trip editing](source_round_trip.md).

The older [arc42 architecture](../architecture/index.md) and [C4 views](../c4/index.md) provide additional detail; some describe earlier releases and should be read alongside the current code.
