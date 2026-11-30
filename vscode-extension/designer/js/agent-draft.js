// The model works on a snapshot. The editor applies it only if its base still matches.
import * as ops from './agent-ops.js';
import { allNodes, deepClone } from './model.js';

const READ_TOOLS = new Set(['catalog', 'outline', 'inspect', 'events', 'check', 'simulate']);
const WRITE_TOOLS = new Set(['add', 'update', 'remove', 'move', 'wire', 'variable', 'batch']);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function comparableProject(project) {
  if (!project.workspace) return project;
  const { roundTrip, ...workspace } = project.workspace;
  return { ...project, workspace };
}

function assertReviewableEdits(base, project) {
  const original = new Map(agentDocuments(base).flatMap(doc => allNodes(doc.root)).map(node => [node.id, node.props]));
  for (const doc of agentDocuments(project)) {
    for (const node of allNodes(doc.root)) {
      const before = original.get(node.id), after = node.props;
      if (node.type === 'rawSvg' && ['markup', 'svg'].some(key => after?.[key] && after[key] !== before?.[key])) {
        throw new ops.ToolError('Use vector shapes for generated artwork. Raw SVG markup must be authored in the editor.');
      }
      for (const key of ['href', 'src']) {
        const value = after?.[key];
        if (value !== before?.[key] && /^(?:javascript|vbscript):/i.test(String(value).replace(/[\u0000-\u0020]/g, ''))) {
          throw new ops.ToolError(`Use a regular URL for ${key}.`);
        }
      }
    }
  }
}

export class AgentDraft {
  constructor(project, { pageId, rootId } = {}) {
    this.base = deepClone(project);
    this.project = deepClone(project);
    this.pageId = pageId;
    this.rootId = rootId;
    this.snapshots = [];
  }

  call(name, rawArgs = {}) {
    const args = ops.normalizeArgs(rawArgs);
    const pageOperation = String(args.op || args.action || 'list').toLowerCase();
    const mutates = WRITE_TOOLS.has(name) || (name === 'page' && pageOperation !== 'list');
    const before = mutates ? JSON.stringify(this.project) : undefined;
    try {
      if (!mutates && !READ_TOOLS.has(name) && name !== 'page' && name !== 'undo') {
        throw new ops.ToolError(`Unknown editor tool "${name}".`);
      }
      const result = this.dispatch(name, args);
      if (mutates && before !== JSON.stringify(this.project)) {
        assertReviewableEdits(this.base, this.project);
        this.snapshots.push(before);
      }
      return { text: ops.clip(typeof result === 'string' ? result : result.text), isError: false };
    } catch (error) {
      if (mutates) this.project = JSON.parse(before);
      return { text: `Error: ${error.message}`, isError: true };
    }
  }

  dispatch(name, args) {
    const project = this.project;
    const pageId = project.pages.some(page => page.id === this.pageId) ? this.pageId : undefined;
    const componentRootId = project.components.some(c => c.root.id === this.rootId) ? this.rootId : undefined;
    const defaultAdd = { page: pageId, parent: componentRootId };
    switch (name) {
      case 'catalog': return ops.catalog();
      case 'outline': return ops.outline(project, {
        ...args,
        page: args.page ?? (args.id ? undefined : pageId),
        id: args.id ?? (args.page ? undefined : componentRootId),
      });
      case 'inspect': return ops.inspect(project, args);
      case 'events': return ops.events(project);
      case 'check': return ops.check(project);
      case 'simulate': return ops.simulate(deepClone(project), { ...args, page: args.page ?? pageId });
      case 'page': return ops.pageOp(project, args);
      case 'add': return ops.addNode(project, args.parent || args.page ? args : { ...args, ...defaultAdd });
      case 'update': return ops.updateNode(project, args);
      case 'remove': return ops.removeNode(project, args);
      case 'move': return ops.moveNode(project, args);
      case 'wire': return ops.wire(project, args);
      case 'variable': return ops.setVariable(project, args);
      case 'batch': return ops.batch(project, args, { defaultAdd });
      case 'undo': {
        if (!this.snapshots.length) throw new ops.ToolError('Nothing to undo in this draft.');
        this.project = JSON.parse(this.snapshots.pop());
        return 'Reverted the last change in the draft.';
      }
    }
  }

  get changed() { return !same(this.base, this.project); }
  matches(project) { return same(comparableProject(this.base), comparableProject(project)); }
  diff() { return diffProjects(this.base, this.project); }

  fork(context) {
    const draft = new AgentDraft(this.base, context);
    draft.project = deepClone(this.project);
    draft.snapshots = [...this.snapshots];
    return draft;
  }
}

export function agentDocuments(project) {
  return [
    ...(project.pages || []).map(page => ({ ...page, kind: 'page' })),
    ...(project.components || []).map(component => ({ ...component, kind: 'component' })),
  ];
}

const shortValue = value => {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text == null ? '∅' : text.length > 160 ? `${text.slice(0, 157)}…` : text;
};

function describeFields(before, after, prefix = '') {
  const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
  return [...keys].flatMap(key => {
    const oldValue = before?.[key], newValue = after?.[key];
    if (same(oldValue, newValue)) return [];
    const label = prefix ? `${prefix}.${key}` : key;
    if (oldValue && newValue && [oldValue, newValue].every(value => typeof value === 'object' && !Array.isArray(value))) {
      return describeFields(oldValue, newValue, label);
    }
    return [`${label}: ${shortValue(oldValue)} → ${shortValue(newValue)}`];
  });
}

function indexTree(root) {
  const nodes = new Map();
  function visit(node, parent) {
    nodes.set(node.id, { node, parent });
    for (const child of node.children || []) visit(child, node);
  }
  visit(root, null);
  return nodes;
}

export function diffProjects(base, next) {
  const changes = [];
  const beforeDocs = new Map(agentDocuments(base).map(doc => [doc.id, doc]));
  const afterDocs = new Map(agentDocuments(next).map(doc => [doc.id, doc]));
  for (const [id, doc] of afterDocs) {
    const previous = beforeDocs.get(id);
    const context = { docId: id, docName: doc.name };
    if (!previous) {
      changes.push({ ...context, kind: 'added', label: `Added ${doc.kind} “${doc.name}”`, details: doc.route ? [doc.route] : [] });
      continue;
    }
    const docDetails = describeFields({ name: previous.name, route: previous.route }, { name: doc.name, route: doc.route });
    if (docDetails.length) changes.push({ ...context, kind: 'changed', label: `Updated ${doc.kind} “${doc.name}”`, details: docDetails });
    const before = indexTree(previous.root), after = indexTree(doc.root);
    for (const [nodeId, { node, parent }] of after) {
      const old = before.get(nodeId);
      const nodeLabel = `“${node.name || node.type}”`;
      if (!old) {
        const details = [parent && `In ${parent.name || parent.type}`, node.props?.text && shortValue(node.props.text)].filter(Boolean);
        changes.push({ ...context, kind: 'added', label: `Added ${nodeLabel}`, details });
        continue;
      }
      const details = describeFields(
        { name: old.node.name, props: old.node.props, style: old.node.style },
        { name: node.name, props: node.props, style: node.style },
      );
      if (old.parent?.id !== parent?.id) details.push(`Parent: ${old.parent?.name} → ${parent?.name}`);
      const oldActions = old.node.actions || [], newActions = node.actions || [];
      newActions.forEach(action => {
        const prior = oldActions.find(item => item.id === action.id);
        if (!prior) {
          details.push(`Action: ${action.event} → ${action.type}${action.value ? ` (${shortValue(action.value)})` : ''}`);
        } else if (!same(prior, action)) {
          details.push(...describeFields(prior, action, `Action ${action.event} → ${action.type}`));
        }
      });
      if (!same(old.node.design?.interactions, node.design?.interactions)) details.push('Updated prototype interactions');
      const oldOrder = (old.node.children || []).map(child => child.id).filter(childId => after.get(childId)?.parent?.id === nodeId);
      const newOrder = (node.children || []).map(child => child.id).filter(childId => before.get(childId)?.parent?.id === nodeId);
      if (!same(oldOrder, newOrder)) details.push('Reordered children');
      if (details.length) changes.push({ ...context, kind: 'changed', label: `Changed ${nodeLabel}`, details });
    }
    for (const [nodeId, { node }] of before) {
      if (!after.has(nodeId)) changes.push({ ...context, kind: 'removed', label: `Removed “${node.name || node.type}”`, details: [] });
    }
  }
  for (const [id, doc] of beforeDocs) {
    if (!afterDocs.has(id)) changes.push({ docId: id, docName: doc.name, kind: 'removed', label: `Removed ${doc.kind} “${doc.name}”`, details: [] });
  }
  const variables = project => Object.fromEntries((project.variables || []).map(variable => [variable.name, variable.initial]));
  const variableDetails = describeFields(variables(base), variables(next));
  if (variableDetails.length) changes.push({ kind: 'changed', label: 'Shared state variables', details: variableDetails });
  return changes;
}
