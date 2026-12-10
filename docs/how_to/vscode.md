# Use the VS Code extension

1. Run `npm run package:vscode` from the repository root.
2. In VS Code, choose **Extensions: Install from VSIX…** and select the package under `vscode-extension/dist/`.
3. Open a workspace, then run **Universal UI Designer: Open Designer** from the Command Palette.
4. Use **Universal UI Designer: Open Current Astro File** to open the active file in the designer.

The webview uses the extension host for workspace access. Supported imports and reviewed source edits still depend on the selected adapter. See [Import a project](../tutorials/import_project.md).
