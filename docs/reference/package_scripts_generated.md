<!-- GENERATED FILE. Source: docs/scripts/generate_reference.mjs -->

# Package scripts

Generated from root `package.json` (astro-ui-designer-pro 1.0.4).

| Script | Command |
|---|---|
| `start` | `node launch-designer.mjs` |
| `test` | `node tests/run-all.mjs` |
| `sync:designer` | `node scripts/sync_designer_copy.mjs` |
| `check:designer` | `node scripts/sync_designer_copy.mjs --check` |
| `test:visual` | `node tests/visual-smoke.mjs` |
| `test:e2e` | `node tests/browser-e2e.test.mjs` |
| `test:hardening` | `node tests/ui-hardening.test.mjs && node tests/server-security.test.mjs && node tests/embed-origins.test.mjs` |
| `test:css` | `node tests/css-tools.test.mjs` |
| `generate:example` | `node tests/generate-example.mjs` |
| `test:vscode` | `node vscode-extension/test/run-tests.mjs` |
| `package:vscode` | `node vscode-extension/scripts/package-vsix.mjs` |
| `mcp` | `node integrations/hermes/mcp/server.mjs` |
| `mcp:local` | `node integrations/local-llm/mcp/server.mjs` |
| `agent` | `node integrations/local-llm/agent.mjs` |
| `test:hermes` | `node tests/hermes-mcp.test.mjs && node tests/hermes-skill.test.mjs` |
| `hermes:install` | `node integrations/hermes/install.mjs` |
| `test:roundtrip` | `node tests/roundtrip-engine.test.mjs && node tests/roundtrip-adapter-sdk.test.mjs && node tests/roundtrip-neutral-ir.test.mjs && node tests/roundtrip-history.test.mjs && node tests/roundtrip-ui.test.mjs && node tests/roundtrip-node.test.mjs && node tests/roundtrip-conversion.test.mjs && node tests/roundtrip-plugin.test.mjs && node tests/roundtrip-app-bridge.test.mjs && node tests/roundtrip-pwtk.test.mjs && node tests/workspace-roundtrip-files.test.mjs && node tests/roundtrip-qml.test.mjs` |
| `test:drawio` | `node tests/drawio-io.test.mjs && node tests/drawio-app-integration.test.mjs` |
| `test:tooltips` | `node tests/tooltips.test.mjs && node tests/tooltips-app-integration.test.mjs` |
| `test:functional` | `node tests/hotkeys.test.mjs && node tests/page-entities.test.mjs && node tests/tab-functionality.test.mjs` |
| `test:import` | `node tests/project-import-ui.test.mjs && node tests/workspace-roundtrip-files.test.mjs` |
| `test:export-import` | `node tests/export-import-runnability.test.mjs` |
| `test:advanced` | `node tests/manual-canvas-interaction.test.mjs && node tests/advanced-manual-edit.test.mjs && node tests/canvas-layout-interaction.test.mjs && node tests/penpot-live-loop.test.mjs` |
| `test:simulation` | `node tests/simulation.test.mjs && node tests/simulation-ui.test.mjs` |
| `generate:mprog` | `node scripts/generate-mprog-example.mjs` |
| `test:mprog` | `node tests/mprog-design-reference.test.mjs` |
| `desktop` | `electron .` |
| `desktop:smoke` | `electron . --smoke-test` |
| `desktop:pack` | `electron-builder --dir --publish never` |
| `desktop:dist` | `electron-builder --publish never` |
| `docs:generate` | `node docs/scripts/generate_reference.mjs` |
| `docs:check` | `node docs/scripts/check_docs.mjs` |
| `docs:tutorials` | `node docs/scripts/record_tutorials.mjs` |
| `docs:build` | `mkdocs build --strict` |
| `docs:serve` | `mkdocs serve` |
| `version:set` | `node scripts/set_version.mjs` |
| `version:check` | `node scripts/set_version.mjs --check` |
