# Import an existing project

Use this workflow for a project supported by an installed adapter.

1. Choose **Sync → Import Existing Project…** or press `Ctrl+Shift+I`.
2. Select a project folder. The host scans supported files and proposes an adapter and entry file.
3. Review the adapter, entry file, supported capabilities and any skipped files. Change the adapter or entry file if necessary.
4. Import the project. Inspect the canvas and source mappings in Round-trip Studio.
5. For a supported mapped change, edit a node, choose the source review action, inspect the proposed diff and apply it. If the file changed on disk, reimport or reconcile instead of applying an outdated plan.

A live workspace can write supported, reviewed edits. A file snapshot opened without the local host is a copy and does not automatically update the original folder. Coverage varies by framework and by source pattern; check the [backend reference](../reference/roundtrip_backends_generated.md).

To inspect runtime-only content, use [live preview](../theory/live_previews.md). For an unsupported Python GUI, try [learning a framework](learn_framework.md); the result is a static importer rather than a live adapter.
