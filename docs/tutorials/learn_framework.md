# Learn a framework from Python examples

> For any language, with widget mapping, export and sharing, use the newer [Train a Framework](../how_to/train_framework.md). This page describes the original Python-only learner.

This exercise creates a reusable declarative importer from source examples. It does not create an executable adapter or run the examples.

1. Open the example project folder with **Sync → Open Workspace**.
2. Choose **Sync → Learn a Python Framework…**.
3. Enter its Python import module, such as `pyqtgraph` or `PyQt5`, and an optional display name.
4. Choose **Analyze workspace**. Review the observed classes, methods and limitations.
5. Choose **Save plugin**. The plugin is activated and stored in local browser or desktop storage.
6. Import the project and choose the learned adapter and the Python entry file when reviewing the import.
7. Use **Download** in the learning dialog to save the JSON plugin, or import it on another installation.

The learner examines up to 200 Python files and imports common assigned constructors, simple parent links, observed `add…` methods and literal text. It is not a general framework implementation: layouts, custom drawing, callbacks, live preview and source writes remain unsupported. Reimport to refresh source changes.

For example, the PyQtGraph plotting example can supply a list of plot titles to the canvas. Its real Qt plotting window still renders separately:

![The original PyQtGraph plotting example running in Qt](../assets/images/pyqtgraph_native.png)
