// Penpot-informed prototype workflow primitives.
//
// The editor keeps design and prototype data in the same project so a page can
// be edited, simulated, exported, and imported without losing its interaction
// intent.  These helpers are deliberately DOM-free; the canvas uses them for
// wires and the workbench uses the same graph for summaries and diagnostics.
import { allNodes, findNode } from './model.js';

export const PROTOTYPE_TRIGGERS = Object.freeze([
  { id: 'click', label: 'On click', node: true },
  { id: 'mouseenter', label: 'Mouse enter', node: true },
  { id: 'mouseleave', label: 'Mouse leave', node: true },
  { id: 'delay', label: 'After delay', node: false },
]);

export const PROTOTYPE_ACTIONS = Object.freeze([
  { id: 'navigate', label: 'Navigate to' },
  { id: 'openOverlay', label: 'Open overlay' },
  { id: 'toggleOverlay', label: 'Toggle overlay' },
  { id: 'closeOverlay', label: 'Close overlay' },
  { id: 'previous', label: 'Previous screen' },
  { id: 'openUrl', label: 'Open URL' },
]);

export const PROTOTYPE_ANIMATIONS = Object.freeze([
  { id: 'dissolve', label: 'Dissolve' },
  { id: 'slide', label: 'Slide' },
  { id: 'push', label: 'Push' },
]);

export const PROTOTYPE_DIRECTIONS = Object.freeze(['right', 'down', 'left', 'up']);
export const PROTOTYPE_EASINGS = Object.freeze(['ease', 'linear', 'ease-in', 'ease-out', 'ease-in-out']);

const clone = value => value == null ? value : JSON.parse(JSON.stringify(value));

export function ensurePrototypeProject(project) {
  project.design ??= {};
  project.design.flows ??= [];
  project.design.prototype ??= {
    version: 1,
    activeFlowId: '',
    showWires: true,
    showHotspots: true,
    interactionVisibility: 'all',
  };
  project.design.prototype = {
    version: 1,
    activeFlowId: '',
    showWires: true,
    showHotspots: true,
    interactionVisibility: 'all',
    ...project.design.prototype,
  };
  return project.design.prototype;
}

export function normalizePrototypeInteraction(interaction = {}) {
  const animation = typeof interaction.animation === 'string'
    ? { type: interaction.animation }
    : (interaction.animation || {});
  return {
    id: interaction.id || '',
    trigger: interaction.trigger || 'click',
    action: interaction.action || 'navigate',
    destination: interaction.destination || '',
    url: interaction.url || '',
    delay: Math.max(0, Number(interaction.delay) || 300),
    animation: {
      type: animation.type || 'dissolve',
      direction: animation.direction || 'right',
      easing: animation.easing || 'ease',
      duration: Math.max(0, Number(animation.duration ?? interaction.duration) || 300),
      offset: Boolean(animation.offset ?? interaction.offset),
    },
    overlay: {
      position: 'center',
      closeOutside: true,
      backdrop: true,
      relativeTo: 'trigger',
      ...(interaction.overlay || {}),
    },
    ...clone(interaction),
    animation: {
      type: animation.type || 'dissolve',
      direction: animation.direction || 'right',
      easing: animation.easing || 'ease',
      duration: Math.max(0, Number(animation.duration ?? interaction.duration) || 300),
      offset: Boolean(animation.offset ?? interaction.offset),
    },
    overlay: {
      position: 'center',
      closeOutside: true,
      backdrop: true,
      relativeTo: 'trigger',
      ...(interaction.overlay || {}),
    },
  };
}

function pageFor(project, ref) {
  const value = String(ref || '');
  return (project.pages || []).find(page => page.id === value || page.route === value || page.filename === value || page.name === value) || null;
}

function ownerPage(project, ownerId) {
  return (project.pages || []).find(page => page.id === ownerId) || null;
}

function destination(project, sourcePage, ref) {
  const value = String(ref || '');
  const page = pageFor(project, value);
  if (page) return { kind: 'page', page, node: page.root };
  const local = sourcePage?.root ? findNode(sourcePage.root, value) : null;
  if (local) return { kind: 'node', page: sourcePage, node: local };
  for (const pageItem of project.pages || []) {
    const node = pageItem.root ? findNode(pageItem.root, value) : null;
    if (node) return { kind: 'node', page: pageItem, node };
  }
  return { kind: value ? 'external' : 'none', page: null, node: null };
}

export function prototypeEdges(project, { pageId = '', includeComponents = false } = {}) {
  ensurePrototypeProject(project);
  const pages = pageId ? (project.pages || []).filter(page => page.id === pageId) : (project.pages || []);
  const owners = includeComponents ? [...pages, ...(project.components || [])] : pages;
  const edges = [];
  for (const owner of owners) {
    const page = ownerPage(project, owner.id) || (pages.length === 1 ? pages[0] : null);
    for (const node of allNodes(owner.root)) {
      for (const raw of node.design?.interactions || []) {
        const interaction = normalizePrototypeInteraction(raw);
        const target = destination(project, page, interaction.destination);
        edges.push({
          id: interaction.id || `${owner.id}:${node.id}:${edges.length}`,
          sourcePageId: page?.id || owner.id,
          sourcePage: page,
          sourceNodeId: node.id,
          sourceNode: node,
          destination: interaction.destination,
          destinationKind: target.kind,
          destinationPageId: target.page?.id || '',
          destinationPage: target.page,
          destinationNodeId: target.node?.id || '',
          destinationNode: target.node,
          trigger: interaction.trigger,
          action: interaction.action,
          animation: clone(interaction.animation),
          overlay: clone(interaction.overlay),
          interaction,
        });
      }
    }
  }
  return edges;
}

export function flowForPage(project, pageId) {
  ensurePrototypeProject(project);
  return (project.design.flows || []).find(flow => flow.startPageId === pageId) || null;
}

export function prototypeFlowSummary(project) {
  ensurePrototypeProject(project);
  const edges = prototypeEdges(project);
  return {
    pages: (project.pages || []).length,
    flows: (project.design.flows || []).length,
    interactions: edges.length,
    pagesWithFlows: new Set((project.design.flows || []).map(flow => flow.startPageId).filter(Boolean)).size,
    overlays: edges.filter(edge => ['openOverlay', 'toggleOverlay', 'closeOverlay'].includes(edge.action)).length,
    externalUrls: edges.filter(edge => edge.action === 'openUrl').length,
  };
}

export function prototypeTargetLabel(edge) {
  if (!edge) return 'No destination';
  if (edge.destinationKind === 'page') return `Page · ${edge.destinationPage?.name || edge.destinationPage?.route || edge.destination}`;
  if (edge.destinationKind === 'node') return `Node · ${edge.destinationNode?.name || edge.destinationNode?.type || edge.destination}`;
  if (edge.destinationKind === 'external') return `External · ${edge.destination}`;
  return 'No destination';
}

export function interactionColor(action = 'navigate') {
  return ({
    navigate: '#62b0ff',
    openOverlay: '#c084fc',
    toggleOverlay: '#c084fc',
    closeOverlay: '#f59e0b',
    previous: '#4ade80',
    openUrl: '#fb7185',
  })[action] || '#94a3b8';
}

