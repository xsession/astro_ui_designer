# End-to-end tests

`tests/e2e/scenarios.js` holds the browser scenarios: a plain script that runs **inside the real designer page** and drives it through `window.AstroUIDesigner` and the DOM. There is one copy, and it can run in two ways.

| Way | How |
|---|---|
| Headless Chrome (CI) | `npm run test:e2e`. It starts `launch-designer.mjs` on a free port with `ASTRO_UI_DESIGNER_E2E=1`, opens Chrome/Chromium over the DevTools protocol, runs every scenario at 1440 px, then re-runs the width-sensitive ones at 1024 px (`E2E_WIDTHS=1440,1024`). |
| Any browser, by hand | Start the launcher with `ASTRO_UI_DESIGNER_E2E=1`, open `/?nostart`, load the script from the console (`document.head.append(Object.assign(document.createElement('script'),{src:'/__e2e/scenarios.js'}))`), then run `await __AUD_E2E.run()` or `await __AUD_E2E.run(['layers'])`. |

The scenario file is served only when `ASTRO_UI_DESIGNER_E2E=1`; otherwise `/__e2e/*` returns 404 (checked by `server-security.test.mjs`).

The browser is `$CHROME_PATH` or the first of chromium / google-chrome / microsoft-edge / brave found on `PATH`. With no browser, the suite prints *skipped* and exits 0. Set `REQUIRE_BROWSER=1` in CI to make a missing browser fail the run.

## Scenarios

boot · security · menus · panels · commands · groupFlow · alignFlow · layers · history · dialogs · autoLayout · fields · palette · startScreen · responsive · pageEvents · themes

Each scenario starts from a fresh sample project. Together they cover:

- the API token and its rejections;
- every command reachable from exactly one menu, plus menubar keyboard use;
- all dock panels rendering for both root and leaf selections;
- a sweep of every command, with no uncaught errors;
- flow-safe group and align;
- Layers: hide, rename, filter and drag;
- merged undo steps and the Undo toast;
- accessible dialogs;
- auto-layout controls, unit and token fields, and palette prefixes;
- the start screen;
- the cross-page event flow: emit on one page, navigate by page, then `pageEnter` and `{{query.*}}`/`{{event.*}}` on the next page, plus the Events panel;
- toolbar and dock overflow at the current width;
- chrome text contrast in the dark, light and high-contrast themes.

## Legacy CDP suites

`tests/cdp-harness.mjs` and the `*-browser.test.mjs` / `shell-controls` / `gui-browser` / `ux-regression` suites target an older shell: they inject modules as blob URLs from a fixed list and call API methods that no longer exist (`reset`, `insert`, …). They are kept for reference and are not part of `npm test`. New browser coverage belongs in `tests/e2e/scenarios.js`.
