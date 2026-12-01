import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';import path from 'node:path';
const here=path.dirname(fileURLToPath(import.meta.url));
const tests=[
  'tk-preview.test.mjs','preview-proxy.test.mjs','preview-override.test.mjs','preview-runtime-plan.test.mjs','preview-generated.test.mjs','preview-literals.test.mjs','model.test.mjs','roundtrip-app-bridge.test.mjs','roundtrip-plugin.test.mjs','roundtrip-conversion.test.mjs','roundtrip-node.test.mjs','roundtrip-ui.test.mjs','roundtrip-history.test.mjs','roundtrip-neutral-ir.test.mjs','roundtrip-adapter-sdk.test.mjs','roundtrip-engine.test.mjs','css-tools.test.mjs',
  'drawio-io.test.mjs','drawio-app-integration.test.mjs','runtime-modules.test.mjs','dock-layout.test.mjs','dock-ui-integration.test.mjs','tooltips.test.mjs','tooltips-app-integration.test.mjs','component-lab-integration.test.mjs','hotkeys.test.mjs','page-entities.test.mjs','tab-functionality.test.mjs','roundtrip-pwtk.test.mjs','roundtrip-qml.test.mjs','workspace-roundtrip-files.test.mjs','project-import-ui.test.mjs',
  'manual-canvas-interaction.test.mjs','advanced-manual-edit.test.mjs','canvas-layout-interaction.test.mjs','penpot-live-loop.test.mjs','simulation.test.mjs','simulation-ui.test.mjs','ui-density.test.mjs','mprog-design-reference.test.mjs','design-library.test.mjs','mode-surfaces.test.mjs','adhd-workflow.test.mjs','button-audit.test.mjs','export-import-runnability.test.mjs','ui-hardening.test.mjs','server-security.test.mjs','history.test.mjs','browser-e2e.test.mjs',
  // Restored to the suite in 2.28 (they existed but were never run):
  'alignment-controls.test.mjs','animation.test.mjs','color-picker.test.mjs','exporter.test.mjs','export-research.test.mjs','gui-elements.test.mjs','manual-layout.test.mjs','penpot-cleanroom.test.mjs','plasmic-cleanroom.test.mjs','platform-io.test.mjs','plugin-api.test.mjs','research-features.test.mjs','validator.test.mjs','workspace-tools.test.mjs','hermes-mcp.test.mjs','hermes-skill.test.mjs','page-events.test.mjs','workspaces.test.mjs','local-llm.test.mjs',
];
let failed=0;for(const file of tests){const r=spawnSync(process.execPath,[path.join(here,file)],{stdio:'inherit'});if(r.status!==0)failed++;}
if(failed){console.error(`${failed} test suite(s) failed`);process.exit(1)}console.log(`ALL TESTS PASSED (${tests.length} suites)`);
