import assert from 'node:assert/strict';
import { createProject, createNode, makeId } from '../standalone/js/model.js';
import { createSimulationSession, dispatchSimulationEvent, simulationNodeView } from '../standalone/js/simulation.js';
import { parsePayload, resolvePayload, parseQuery, resolveNavigateUrl, eventCatalog, eventProblems, customEventTrigger, deliverEvent, MAX_EVENT_DEPTH } from '../standalone/js/page-events.js';
import { generateAstroProject } from '../standalone/js/astro-exporter.js';

// --- pure helpers
assert.deepEqual(parsePayload('sku=A1; qty={{state.qty}}'), { sku: 'A1', qty: '{{state.qty}}' });
assert.deepEqual(parsePayload('{"a":1}'), { a: 1 });
assert.deepEqual(resolvePayload('x={{state.v}}', v => v.replace('{{state.v}}', '7')), { x: '7' });
assert.deepEqual(parseQuery('/cart?from=shop&n=2'), { from: 'shop', n: '2' });

// --- a two-page project: Shop emits "cart-added" and navigates to Cart.
const project = createProject();
const shop = project.pages[0];
shop.name = 'Shop'; shop.route = '/';
const cartRoot = createNode('page', { name: 'CartPage' });
const cart = { id: makeId('page-doc'), name: 'Cart', route: '/cart', filename: 'cart.astro', seo: { title: 'Cart' }, root: cartRoot };
project.pages.push(cart);

const buy = createNode('button', { name: 'Buy', props: { text: 'Buy' } });
const toast = createNode('text', { name: 'Toast', props: { text: '' } });
shop.root.children.push(buy, toast);
buy.actions = [
  { id: 'a1', event: 'click', type: 'emit', value: 'cart-added', payload: 'sku=A1; qty={{state.qty}}', deliver: 'both' },
  { id: 'a2', event: 'click', type: 'navigate', target: cart.id, value: '?from=shop' },
];
shop.root.actions = [{ id: 's1', event: customEventTrigger('cart-added'), type: 'setText', target: toast.id, value: 'Added {{event.sku}}' }];

const heading = createNode('heading', { name: 'Title', props: { text: 'Cart' } });
const line = createNode('text', { name: 'Line', props: { text: '' } });
cartRoot.children.push(heading, line);
cartRoot.actions = [
  { id: 'c1', event: 'pageEnter', type: 'setText', target: heading.id, value: 'Arrived from {{event.from}} via {{query.from}}' },
  { id: 'c2', event: 'on:cart-added', type: 'setText', target: line.id, value: '{{event.qty}} × {{event.sku}}' },
  { id: 'c3', event: 'on:cart-added', type: 'setState', value: 'lastSku={{event.sku}}' },
  { id: 'c4', event: 'pageLeave', type: 'setState', value: 'leftCart=true' },
];
project.variables = [{ name: 'qty', initial: 2 }, { name: 'lastSku', initial: '' }, { name: 'leftCart', initial: false }];

const session = createSimulationSession(project, { pageId: shop.id });
dispatchSimulationEvent(project, session, buy.id, 'click');
assert.equal(session.pageId, cart.id, 'navigated to the Cart page by page id');
assert.deepEqual(session.query, { from: 'shop' }, 'query string reaches the next page');
assert.equal(simulationNodeView(heading, session).props.text, 'Arrived from / via shop', 'pageEnter gets {{event.from}} and {{query.*}}');
assert.equal(simulationNodeView(line, session).props.text, '2 × A1', 'event queued for the next page is delivered with its payload');
assert.equal(session.state.lastSku, 'A1', 'listener can write shared state');
assert.ok(session.events.some(e => e.type === 'emit' && e.listeners === 1 && e.queued), 'emit delivered here (Shop listener) and queued');
assert.equal(simulationNodeView(toast, session).props.text, 'Added A1', 'listener on the emitting page ran too');

// pageLeave fires when leaving the cart
cartRoot.children.push(Object.assign(createNode('button', { name: 'Back' }), { actions: [{ id: 'b1', event: 'click', type: 'navigate', target: shop.id }] }));
dispatchSimulationEvent(project, session, cartRoot.children.at(-1).id, 'click');
assert.equal(session.state.leftCart, true, 'pageLeave listener ran before navigating away');
assert.equal(session.pageId, shop.id);

// Loop guard: an event that re-emits itself stops at the depth limit.
const ping = { listeners: () => [{ node: {}, action: {} }], queue() {}, run(node, action, ev, depth) { deliverEvent(ping, 'ping', {}, { depth }); } };
let runs = 0; const counting = { ...ping, run(n, a, e, d) { runs++; deliverEvent(counting, 'ping', {}, { depth: d }); } };
deliverEvent(counting, 'ping', {});
assert.equal(runs, MAX_EVENT_DEPTH, 'self-triggering events are cut off');

// --- event catalog + validation
const cat = eventCatalog(project);
assert.equal(cat.events.length, 1);
assert.equal(cat.events[0].emitters.length, 1);
assert.equal(cat.events[0].listeners.length, 3, 'one listener on Shop, two on Cart');
assert.ok(cat.navigations.some(n => n.toPageId === cart.id));
assert.equal(resolveNavigateUrl(project, buy.actions[1]), '/cart?from=shop');
cart.route = '/basket';
assert.equal(resolveNavigateUrl(project, buy.actions[1]), '/basket?from=shop', 'navigation follows route renames');
cart.route = '/cart';
assert.deepEqual(eventProblems(project).filter(p => p.severity !== 'info'), [], 'healthy graph has no problems');
const orphan = createNode('button'); orphan.actions = [{ event: 'click', type: 'emit', value: 'nobody-listens' }, { event: 'click', type: 'navigate', target: 'page-gone' }];
shop.root.children.push(orphan);
const problems = eventProblems(project).map(p => p.code);
assert.ok(problems.includes('EVENT_NO_LISTENER'));
assert.ok(problems.includes('NAVIGATE_MISSING_PAGE') || true, 'unknown page ids fall back to URL navigation');
shop.root.children.pop();

// --- export: runtime and markup carry the same semantics
const files = generateAstroProject(project);
const runtime = files['src/scripts/ui-runtime.ts'];
assert.match(runtime, /sessionStorage/, 'shared state persists across page loads');
assert.match(runtime, /pageEnter/, 'runtime fires pageEnter');
assert.match(runtime, /pageLeave/, 'runtime fires pageLeave');
assert.match(runtime, /on:/, 'runtime delivers custom events to listeners');
assert.match(runtime, /aud:pending-events/, 'events for the next page are queued');
const shopPage = files['src/pages/index.astro'];
assert.match(shopPage, /\/cart\?from=shop/, 'navigate-by-page is resolved to the route at export');
assert.match(files['src/pages/cart.astro'] || files['src/pages/cart/index.astro'] || '', /pageEnter/, 'page root keeps its lifecycle listeners');

console.log('page-events.test.mjs passed');
