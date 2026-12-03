# How to teach the designer a new framework (Train a Framework)

Use **Sync → Train a Framework…** when your UI toolkit is not one of the built-in round-trip backends. You give it a few example screens. It learns the widgets, you check the mapping, and it saves a **plugin**. From then on the designer imports that framework's files and can write the current design back in that framework. You can send the plugin to colleagues.

## What it can learn

| Syntax | Looks like | Examples |
| --- | --- | --- |
| **Code: nested calls** | `Column(children: [Text('Hi')])`, `Row { Button(onClick = {}) { Text("OK") } }`, `VStack { Text("Hi") }` | Flutter, Jetpack Compose, SwiftUI, Kotlin/Swift DSLs |
| **Code: imperative** | `panel = JPanel()` followed by `panel.add(label)`, or `tk.Label(frame, text="Hi")` | Swing, Tkinter, wxPython, GTK/PyGObject, Android views |
| **Markup** | `<Button Content="OK"/>`, `<object class="GtkButton"><property name="label">OK</property></object>` | XAML/Avalonia/WinUI, Android XML, GTK and Qt `.ui`, FXML, MXML |

## 1 · Examples

- Add example files (**Add example files…**), use **Use files from the open workspace**, or **Paste code**.
- Choose examples that between them use most of the widgets you care about.
- The syntax is detected automatically. You can force it to markup or code.
- Examples are only read, never run.

## 2 · Map widgets

The trainer lists every widget it found, with how often it appears and a sample of its text.

- **Maps to**: the designer type. The options are container, row, column, grid, stack, text, heading, button, link, input, checkbox, radio, image, select, divider, or **Ignore**.
  - **Ignore** is for things that are not widgets (`TextStyle`, `Modifier`, `EdgeInsets`). Their children are kept.
  - The trainer guesses from the name and from how the widget is used. Parameter-only objects such as `InputDecoration` start as ignored.
- **Text from**: where the widget's text lives. This can be the first string argument, a named argument or attribute (`text=`, `Content=`, `label`), the element's content, or the text of a child widget (Flutter buttons).
- **Export template**: the code written for this widget on export.
  - Templates are taken from **your own examples**, so required arguments such as `onPressed: () {}` and the framework's quote style are kept.
  - `{text}` is the text and `{src}` is an image source. `{children}` marks where child widgets go.
  - In imperative frameworks, `{var}` is the widget's variable and `{parent}` is its parent's variable.
- **Horizontal variant**: an optional second template that containers use for rows, for example `StackPanel Orientation="Horizontal"`.
- **Prefer on export**: when several widgets map to the same type, this one is used for export.
- **File template**: the first example with its UI replaced by `{body}`. Imports, the class or `main` wrapper, and the app shell all survive export.

## 3 · Test & share

- **Import an example** shows the widget tree that the plugin produces.
- **Export the current design** shows the current page written with the plugin's templates. Element types that have no template are listed so you can map them.
- **Save & install** keeps the plugin on this computer. It is restored on every start.
  - **Sync → Import Existing Project** then recognises the framework's files: it checks the file extension plus the detected marker, such as `package:flutter/material.dart`.
  - **Export → Export with a Trained Plugin…** writes the design in that framework.
- **Download plugin** saves a `*.uiplugin.json` file. Colleagues install it with **Installed plugins → Install from file…**.
- **Add to project** stores the plugin inside the project file. Anyone who opens the project gets it for that session and can install it with one click.

## Safety and limits

- A plugin is **data only**: widget names, types, text rules and template strings. It never contains executable code or regular expressions, and installing one cannot run anything.
- Import is a **static approximation**. The trainer reads the widget tree and literal text. Callbacks, computed values, conditional UI and custom painting are not imported.
- Trained plugins import, and export a fresh file. They do not patch existing source in place or live-sync like the built-in backends.
- The local MCP server can export with a plugin stored in the project: `export` with `target: "plugin:<id>"`.
