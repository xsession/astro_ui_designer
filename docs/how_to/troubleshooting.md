# How to troubleshoot common failures

## Import says no adapter was detected

Check that supported source files are inside the selected directory and not only under ignored build/vendor directories. Use the import review dialog to override backend/entry file if detection is ambiguous.

## Visual source patch is stale

The source fingerprint changed after the plan was created. Reload/rescan the source, rebuild the plan and review again.

## A component will not move

Check Design mode, lock state and whether an editable control inside the component received the pointer event. Use the move affordance or Layout Tools. Flow items remain in flow until movement actually requires explicit coordinates.

## Preview does not start

The host can only launch a preview command if the target project dependencies/runtime are installed. Check the Console/Git/Problems panels and run the underlying framework command manually for its full error.

## QML generates but does not run

The structural adapter cannot substitute for a Qt 6 installation. Verify `Qt6Config.cmake`, CMake kit, QML imports and runtime modules with your Qt toolchain.

## MCP client receives invalid JSON

Ensure no wrapper writes banners/logs to stdout. stdio MCP stdout must be protocol data; diagnostics belong on stderr.

## The browser shows "This designer session is locked"

The address was opened without this start's token. Use the link the launcher printed (`http://127.0.0.1:8766/?token=…`), or paste the token into the field on the locked page. The token changes each time the host starts, so an old bookmark or a tab from a previous start stops working; that is intended.

## A saved project will not open

The message names the reason. "Not valid JSON" means the file is damaged or is not a project file. "No pages were found" means it is another kind of file: open source folders with **File → Import Existing Project…** and Draw.io or other design files in the **Interchange** panel. "Saved by a newer version" means the designer has to be updated first; the file is not changed.
