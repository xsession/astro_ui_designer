# Install and start

This tutorial starts the local designer and explains how to open the desktop window or the VS Code version.

## Requirements

- Node.js 22 or newer and npm.
- A modern Chrome- or Chromium-based browser for browser mode.
- Python with Tkinter and a graphical display only when using Tkinter live preview.

## Start in a browser

1. Open a terminal in the project folder and install dependencies:

   ```sh
   npm install
   ```

2. Start the designer:

   === "Linux / macOS"

       ```sh
       ./start_designer.sh
       ```

   === "Windows"

       ```bat
       start_designer.bat
       ```

3. The host opens the application and prints its URL, normally `http://127.0.0.1:8766`. If no browser opens, visit that address manually.
4. Stop the host with `Ctrl+C` in the terminal.

Pass `--no-browser` to start the host without opening a window. `--help` lists the starter options. `npm start` is an alternative browser launcher.

## Start the desktop app

After `npm install`, run `./start_designer.sh --desktop` or `start_designer.bat --desktop`. Alternatively use `npm run desktop`. The desktop host uses port `18766`. Set `ASTRO_UI_DESIGNER_DESKTOP_PORT` before launch if that port is occupied; keep the chosen port stable to retain the desktop origin's local storage.

`npm run desktop:pack` creates an unpacked application under `release/`, and `npm run desktop:dist` builds packages for the current platform. CI artifacts are unsigned unless a separate signing setup is added.

## VS Code

Build the extension with `npm run package:vscode`, install the generated VSIX from `vscode-extension/dist/`, then run **Astro UI Designer: Open Designer** from the Command Palette.

Next: [make your first edit](first_design.md).
