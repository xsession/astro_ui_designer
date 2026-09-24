import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSampleProject, createNode, makeId } from '../standalone/js/model.js';
import { addFlow, addInteraction, ensureDesignProject } from '../standalone/js/penpot-cleanroom.js';
import { ensurePrototypeProject, normalizePrototypeInteraction, prototypeEdges, prototypeFlowSummary, prototypeTargetLabel } from '../standalone/js/prototype-workflow.js';
import { ensureRoundTripProject, ensureLiveLoop, liveLoopDecision, planWorkspaceExport, sourceFingerprint } from '../standalone/js/roundtrip-engine.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const app = fs.readFileSync(path.join(root, 'standalone/js/app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'standalone/index.html'), 'utf8');
const workbenches = fs.readFileSync(path.join(root, 'standalone/js/functional-workbenches.js'), 'utf8');

const project = createSampleProject();
ensureDesignProject(project);
ensurePrototypeProject(project);
const home = project.pages[0];
const contact = project.pages[1];
const hotspot = createNode('button', { name: 'ContactHotspot', props: { text: 'Contact' } });
home.root.children.push(hotspot);
const interaction = addInteraction(hotspot, {
  trigger: 'click', action: 'navigate', destination: contact.id,
  animation: { type: 'slide', direction: 'right', duration: 420 },
});
const overlay = addInteraction(hotspot, {
  trigger: 'mouseenter', action: 'openOverlay', destination: home.root.id,
  overlay: { position: 'top-right', closeOutside: false, backdrop: false },
});
const flow = addFlow(project, 'Checkout journey', home.id);
const edges = prototypeEdges(project, { pageId: home.id });
assert.equal(edges.length, 2);
assert.equal(edges.find(edge => edge.id === interaction.id).destinationKind, 'page');
assert.equal(edges.find(edge => edge.id === interaction.id).destinationPageId, contact.id);
assert.equal(edges.find(edge => edge.id === overlay.id).destinationKind, 'node');
assert.match(prototypeTargetLabel(edges[0]), /Page|Node/);
assert.equal(prototypeFlowSummary(project).flows, 1);
assert.equal(normalizePrototypeInteraction({ animation: 'push' }).animation.type, 'push');
assert.equal(flow.startPageId, home.id);

const workspaceProject = { workspace: { rootPath: '/tmp/gui', files: [] } };
const rt = ensureRoundTripProject(workspaceProject);
assert.equal(ensureLiveLoop(workspaceProject).mode, 'manual');
rt.liveLoop = { enabled: true, mode: 'bidirectional-auto', debounceMs: 900 };
assert.equal(liveLoopDecision(workspaceProject, { sourceChanged: true }).action, 'import');
assert.equal(liveLoopDecision(workspaceProject, { designChanged: true, now: 100 }).dueAt, 1000);
assert.equal(liveLoopDecision(workspaceProject, { sourceChanged: true, designChanged: true }).action, 'conflict');
rt.liveLoop.mode = 'design-to-source';
assert.equal(liveLoopDecision(workspaceProject, { sourceChanged: true }).action, 'review');
rt.liveLoop.mode = 'manual';
assert.equal(liveLoopDecision(workspaceProject, { designChanged: true }).action, 'idle');

const source = '<div data-ui-id="hero">Old</div>';
const plan = planWorkspaceExport({
  currentFiles: [{ filename: 'src/pages/index.astro', source, fingerprint: sourceFingerprint(source) }],
  generatedFiles: { 'src/pages/index.astro': '<div data-ui-id="hero">New</div>' },
});
assert.equal(plan.ok, true);
assert.equal(plan.writes.length, 1);
const conflict = planWorkspaceExport({
  currentFiles: [{ filename: 'src/pages/index.astro', source: '<div>Edited by hand</div>', fingerprint: sourceFingerprint(source) }],
  generatedFiles: { 'src/pages/index.astro': '<div data-ui-id="hero">New</div>' },
});
assert.equal(conflict.ok, false);
assert.equal(conflict.conflicts[0].reason, 'source-changed');

assert.match(app, /prototype-workflow\.js/);
assert.match(app, /renderPrototypeOverlay\(/);
assert.match(app, /openLiveRoundtripDialog/);
assert.match(workbenches, /k==='overlayPosition'/);
assert.match(workbenches, /typeof raw\.animation==='string'/);
assert.match(workbenches, /data-pf-play-flow/);
assert.match(workbenches, /startSimulation\?\./);
assert.match(html, /prototype-mode-btn/);
assert.match(html, /live-roundtrip-btn/);
console.log('penpot-live-loop.test.mjs passed');
