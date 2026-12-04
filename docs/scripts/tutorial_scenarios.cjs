// The two "zero to hero" tutorial scenarios. Each step is a real click or
// keystroke in the designer; captions become the video subtitles and the
// written steps in docs/tutorials/zero_to_hero_*.md.
// Recorded by docs/scripts/record_tutorials.mjs.
'use strict';

// ---------------------------------------------------------------- page helpers (run inside the designer)
const nodeSelector = (t, test) => t.js(src => {
  const all = (n, o = []) => { o.push(n); (n.children || []).forEach(c => all(c, o)); return o; };
  const p = window.AstroUIDesigner.getProject();
  const pick = new Function('n', `return (${src})(n)`);
  const doc = p.pages.find(x => document.querySelector(`#artboard [data-node-id="${x.root.id}"]`)) || p.pages[0];
  const hit = all(doc.root).find(n => pick(n));
  return hit ? `#artboard [data-node-id="${hit.id}"]` : null;
}, test.toString());
const node = async (t, test) => { const css = await nodeSelector(t, test); if (!css) throw new Error(`No node matches ${test}`); return css; };
const tab = key => `[data-dock-panel="${key}"]`;
// Click a dock tab when it is visible in its strip; tabs scrolled out of view are opened from code (cursor on the strip).
const panel = async (t, key) => {
  const visible = await t.js(k => { const b = document.querySelector(`[data-dock-panel="${k}"]`), strip = b?.parentElement; if (!b || !strip) return false; const r = b.getBoundingClientRect(), s = strip.getBoundingClientRect(); return r.width > 0 && r.left >= s.left - 1 && r.right <= s.right + 1; }, key);
  if (visible) return t.click(tab(key));
  await t.js(k => window.AstroUIDesigner.activateDockPanel(k), key);
  await t.wait(500);
};
const mode = (t, label) => t.click({ text: label, within: '[aria-label="Editor mode"]' });
const select = async (t, spec, optionText) => {
  await t.point(spec);
  await t.js((s, text) => {
    const el = [...document.querySelectorAll(s)].find(x => x.offsetParent);
    const opt = [...el.options].find(o => o.text.trim() === text || o.value === text) || [...el.options].find(o => o.text.includes(text));
    el.value = opt.value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, typeof spec === 'string' ? spec : spec.css, optionText);
  await t.wait(700);
};
const closeToasts = t => t.js(() => document.querySelectorAll('#toast-layer > *').forEach(x => x.remove()));
const cssRow = (key) => `#bottom-content [data-css-key][value="${key}"]`;

// ---------------------------------------------------------------- 1. build from zero
const build = {
  title: 'Zero to hero: build a UI from zero',
  poster: 'prototype',
  intro: 'This tutorial starts from an empty project and ends with a responsive, themed, two-page site that you can preview, hand off and export. Every step below is also in the video.',
  async prepare(t, url) { await t.load(url); },
  async run(t) {
    await t.title('Universal UI Designer', 'Zero to hero: build from zero', 'Layout, styles, themes, components, responsive design, prototypes and export', 4200);

    await t.chapter('Start a project', 'The start screen');
    await t.say('The start screen offers a blank project, samples, and imports of existing code.');
    await t.shot('start_screen', 'The start screen with Blank project, Sample landing page and Import existing project');
    await t.click('[data-start="blank"]');
    await closeToasts(t);
    await t.say('A blank project has one empty page. Panels sit around the canvas: palette and project on the left, inspectors on the right, workbenches below.');

    await t.chapter('Build the layout', 'Palette, layers and quick insert');
    await panel(t, 'left:palette');
    await t.click('#zoom-in-btn').catch(() => t.js(() => window.AstroUIDesigner.setZoom(0.9)));
    await t.js(() => window.AstroUIDesigner.setZoom(0.9));
    await t.say('Click a palette item to insert it into the selected element. Start with a Section.');
    await t.click('.palette-item[data-add="section"]');
    await t.click('.palette-item[data-add="heading"]');
    await t.click('.palette-item[data-add="text"]');
    await t.click('.palette-item[data-add="button"]');
    await t.say('Heading, text and button land inside the section. Next, a row of cards.');
    await t.fill('[data-palette-search]', 'row', { enter: false });
    await t.click('.palette-item[data-add="row"]');
    await t.fill('[data-palette-search]', 'card', { enter: false });
    await t.click('.palette-item[data-add="card"]');
    await t.fill('[data-palette-search]', '', { enter: false });
    await t.click('.palette-item[data-add="heading"]');
    await t.click('.palette-item[data-add="text"]');
    await panel(t, 'bottom:objects');
    await t.say('The Layers panel shows the structure. Selecting a layer selects it on the canvas too.');
    await t.shot('layers', 'A section with a heading, text, button and a row holding a card, shown in the Layers panel');

    await t.chapter('Edit content and style', 'Properties, layout and CSS tools');
    await t.click(await node(t, n => n.type === 'heading'));
    await panel(t, 'right:properties');
    await t.say('Select the heading and type its text in the Properties panel.');
    await t.fill('#right-content [data-prop="text"]', 'Plan your week in minutes');
    await t.click(await node(t, n => n.type === 'text'));
    await t.fill('#right-content [data-prop="text"]', 'A calm planner for small teams: tasks, notes and a shared calendar.');
    await t.click(await node(t, n => n.type === 'button'));
    await t.fill('#right-content [data-prop="text"]', 'Start free');
    await t.click(await node(t, n => n.type === 'heading' && n.props?.text === 'Heading'));
    await t.fill('#right-content [data-prop="text"]', 'Tasks');
    await t.click(await node(t, n => n.type === 'text' && n.props?.text !== 'A calm planner for small teams: tasks, notes and a shared calendar.'));
    await t.fill('#right-content [data-prop="text"]', 'Everything due this week, in one calm list.');
    await t.click(await node(t, n => n.type === 'section'), { dx: 0.92, dy: 0.12 });
    await panel(t, 'right:layout');
    await t.say('On the section, the Layout panel turns on auto layout: flex, gap and padding.');
    await t.click('#right-content [data-al="display"][data-al-value="flex"]');
    await select(t, '#right-content [data-k="flexDirection"]', 'column');
    await t.fill('#right-content [data-k="gap"]', '20px');
    await t.fill('#right-content [data-k="padding"]', '72px 48px');
    await select(t, '#right-content [data-k="alignItems"]', 'flex-start');
    await t.click(await node(t, n => n.type === 'heading'));
    await panel(t, 'bottom:css');
    await t.say('CSS Tools edits any declaration. Add a larger font size to the heading.');
    await t.fill('#bottom-content [data-css-new-key]', 'fontSize', { enter: false });
    await t.fill('#bottom-content [data-css-new-value]', '48px', { enter: false });
    await t.click({ text: 'Add', within: '#bottom-content' });
    await t.shot('content_and_style', 'The heading, text and button with their new text; CSS Tools shows the heading declarations');

    await t.chapter('Theme it', 'Libraries and design tokens');
    await panel(t, 'bottom:libraries');
    await t.say('Libraries holds ready colour themes. Applying one rewrites the project design tokens.');
    await t.click({ text: 'Apply theme', index: 5 });
    await panel(t, 'bottom:tokens');
    await t.say('Design Tokens lists colours, spacing, radii and type. Everything that uses a token follows a change.');
    await t.shot('design_tokens', 'The Design Tokens workbench after applying a colour theme');

    await t.chapter('Reuse with components', 'Extract once, use everywhere');
    await t.click(await node(t, n => n.type === 'card'), { dx: 0.9, dy: 0.15 });
    await t.say('Turn the card into a reusable component from the command palette: Ctrl+Shift+P.');
    await t.key('P', ['control', 'shift']);
    await t.wait(500);
    await t.type('extract comp');
    await t.wait(500);
    await t.key('Enter');
    await t.wait(900);
    await t.fill('.ui-dialog input', 'FeatureCard', { enter: false });
    await t.click('.ui-dialog [data-dialog-confirm]');
    await t.say('Duplicate the instance with Ctrl+D. Every copy follows the component definition.');
    await t.js(() => document.activeElement?.blur?.());
    await t.key('D', ['control']);
    await t.wait(500);
    await t.key('D', ['control']);
    await t.wait(500);
    await panel(t, 'left:components');
    await t.shot('components', 'Three card instances in a row, with the new component listed in the Components panel');

    await t.chapter('Responsive design', 'Breakpoints');
    await t.say('Switch to the Mobile breakpoint. Edits made here only apply at that width.');
    await select(t, '#breakpoint-select', 'Mobile');
    await t.click(await node(t, n => n.type === 'row'), { dx: 0.98, dy: 0.5 });
    await panel(t, 'right:layout');
    await t.click('#right-content [data-al="display"][data-al-value="flex"]').catch(() => {});
    await select(t, '#right-content [data-k="flexDirection"]', 'column');
    await t.say('The cards now stack on phones. View → All breakpoints shows every width side by side.');
    await t.js(() => window.AstroUIDesigner.executeCommand('view.allBreakpoints'));
    await t.wait(600);
    await t.click('#fit-btn');
    await t.wait(900);
    await closeToasts(t);
    await t.shot('all_breakpoints', 'Desktop, tablet and mobile versions of the page side by side');
    await t.js(() => window.AstroUIDesigner.executeCommand('view.allBreakpoints'));
    await select(t, '#breakpoint-select', 'Desktop');

    await t.chapter('Pages and prototype links', 'Make it clickable');
    await panel(t, 'left:project');
    await t.say('Add a second page from the Project panel.');
    await t.click('[data-page-new]');
    await t.fill({ css: '.ui-dialog input', index: 0 }, 'Pricing', { enter: false });
    await t.fill({ css: '.ui-dialog input', index: 1 }, '/pricing', { enter: false });
    await t.click('.ui-dialog [data-dialog-confirm]');
    await t.click('.palette-item[data-add="heading"]').catch(async () => { await panel(t, 'left:palette'); await t.click('.palette-item[data-add="heading"]'); });
    await panel(t, 'right:properties');
    await t.fill('#right-content [data-prop="text"]', 'Pricing');
    await panel(t, 'left:project');
    await t.click({ css: '#left-content [data-page] .project-row-main', index: 0 });
    await t.click(await node(t, n => n.type === 'button'));
    await panel(t, 'bottom:prototype');
    await t.say('Select the button and add an interaction: on click, navigate to Pricing.');
    await t.click('[data-pi-add]');
    await select(t, '[data-pi-destination="0"]', 'Page · Pricing');
    await t.click('#prototype-mode-btn');
    await t.say('Prototype mode draws the connection on the canvas. Preview runs the page for real.');
    await t.shot('prototype', 'Prototype mode with an arrow from the button to the Pricing page');
    await t.click('#prototype-mode-btn');
    await mode(t, 'Preview');
    await t.wait(1200);
    await t.click({ text: 'Start free', within: 'iframe, #artboard, body', exact: false }).catch(() => {});
    await t.wait(1200);
    await mode(t, 'Design');

    await t.chapter('Code and hand-off', 'Split view and Dev mode');
    await mode(t, 'Split');
    await t.say('Split view shows the generated source next to the design. It stays in sync with every edit.');
    await t.wait(1200);
    await t.shot('split_view', 'Split view: the design on one side and the generated Astro source on the other');
    await mode(t, 'Design');
    await mode(t, 'Dev');
    await t.wait(800);
    await t.click(await node(t, n => n.type === 'heading')).catch(() => {});
    await t.say('Dev mode is for developers: select anything to read sizes, spacing and ready-to-copy CSS.');
    await t.shot('dev_mode', 'Dev mode showing measurements and CSS for the selected heading');
    await mode(t, 'Design');

    await t.chapter('Check and export', 'Problems, audit and export');
    await panel(t, 'bottom:problems');
    await t.say('Problems and Audit check structure, accessibility and responsive issues before you ship.');
    await panel(t, 'bottom:audit');
    await t.wait(800);
    await t.click('#export-btn');
    await t.say('Export writes a runnable Astro project; Next.js, React and other targets are in the same menu.');
    await t.shot('export', 'The export options');
    await t.click('#export-btn');
    await t.title('Done', 'From zero to a working site', 'Next: rework an existing GUI with the second tutorial', 3800);
  },
};

// ---------------------------------------------------------------- 2. rework an existing GUI
const rework = {
  title: 'Zero to hero: rework an existing GUI',
  poster: 'auto_writeback',
  intro: 'This tutorial takes two existing apps and edits them visually: a hand-written HTML/CSS site, edited through reviewed source patches, and a shop whose interface is built by JavaScript at runtime, captured and edited with automatic write-back. Every edit ends up in the original source files.',
  folders: ['legacy-site', 'shop-app'],
  async prepare(t, url) { await t.load(url); },
  async run(t) {
    await t.title('Universal UI Designer', 'Zero to hero: rework an existing GUI', 'Import real source, edit visually, write the changes back', 4200);

    await t.chapter('Import an existing project', 'Connect a source folder');
    await t.say('Choose Import existing project and pick the project folder.');
    await t.click('[data-start="import"]');
    await t.waitFor(`Boolean(document.querySelector('.project-import-modal'))`, { label: 'import review' });
    await t.wait(400);
    await t.say('The designer finds the GUI entry point and the matching adapter: plain HTML, CSS and JavaScript here.');
    await t.shot('import_review', 'The Import Existing Project dialog: Vanilla JS adapter, entry file index.html, live workspace');
    await t.click({ text: 'Import project' });
    await t.wait(1200);
    await closeToasts(t);
    await t.say('The page opens on the canvas with its real styles. The folder stays connected, so edits can go back to disk.');

    await t.chapter('Edit text, review the patch', 'Reviewed source round trip');
    await t.click(await node(t, n => n.props?.text === 'We design calm software'));
    await panel(t, 'right:properties');
    await t.fill('#right-content [data-prop="text"]', 'We design calm, honest software');
    await t.say('Open Round-trip Studio and build a review for the selected element.');
    await t.js(() => window.AstroUIDesigner.executeCommand('workspace.roundtrip'));
    await t.wait(800);
    await t.click({ text: 'Review' });
    await t.click('[data-review]');
    await t.waitFor(`Boolean(document.querySelector('.rt-dialog [data-action="apply"]'))`, { label: 'review dialog' });
    await t.say('The patch is planned on the parsed source and shown as a diff. Nothing is written until you apply it.');
    await t.shot('review_text', 'Visual to source review: a one-line diff in index.html changing the heading text');
    await t.click('.rt-dialog [data-action="apply"]');
    await t.wait(900);
    await t.js(() => [...document.querySelectorAll('button')].find(b => b.offsetParent && b.textContent.trim() === 'Close')?.click());

    await t.chapter('Edit styles in the stylesheet', 'The patch lands in styles.css');
    await t.click(await node(t, n => n.props?.text === 'Start a project'));
    await panel(t, 'right:layout');
    await t.say('Give the button more padding in the Layout panel.');
    await t.fill('#right-content [data-k="padding"]', '14px 28px');
    await t.js(() => window.AstroUIDesigner.executeCommand('workspace.roundtrip'));
    await t.wait(800);
    await t.click({ text: 'Review' });
    await t.click('[data-review]');
    await t.waitFor(`Boolean(document.querySelector('.rt-dialog [data-action="apply"]'))`, { label: 'review dialog' });
    await t.say('The page has no rule for .button, so the review targets the stylesheet that does.');
    await t.shot('review_css', 'The review for the padding change targets styles.css and changes the .button rule');
    await t.click('.rt-dialog [data-action="apply"]');
    await t.wait(900);
    await t.js(() => [...document.querySelectorAll('button')].find(b => b.offsetParent && b.textContent.trim() === 'Close')?.click());
    await panel(t, 'bottom:git');
    await t.wait(800);
    await t.say('The Git panel shows both files changed on disk, ready to commit.');
    await t.shot('git_changes', 'The Git panel listing index.html and styles.css as modified');

    await t.chapter('Apps built at runtime', 'Import Rendered UI');
    await t.say('This shop builds its whole interface with JavaScript. Import it the same way.');
    await t.js(() => window.AstroUIDesigner.executeCommand('workspace.importExisting'));
    await t.waitFor(`Boolean(document.querySelector('.project-import-modal [data-import-rendered]'))`, { label: 'runtime notice' });
    await t.wait(400);
    await t.say('The designer sees that the page is drawn by code, so a source import would be empty. It offers Import Rendered UI.');
    await t.shot('runtime_notice', 'The import dialog explains that this interface is built at runtime and offers Import rendered UI');
    await t.click('[data-import-rendered]');
    await t.waitFor(`Boolean(document.querySelector('.ui-dialog [data-dialog-confirm]'))`, { label: 'rendered import form' });
    await t.say('It starts the app with its own dev server and captures what it draws.');
    await t.click('.ui-dialog [data-dialog-confirm]');
    await t.offCamera(async () => {
      await t.waitFor(`/Captured/.test(document.querySelector('#toast-layer')?.textContent||'') || Boolean(document.querySelector('.ui-dialog [data-dialog-confirm]'))`, { timeout: 90000, label: 'capture' });
      await t.js(() => document.querySelectorAll('.ui-dialog [data-dialog-confirm]').forEach(b => b.click()));
      await t.waitFor(`/Captured/.test(document.querySelector('#toast-layer')?.textContent||'')`, { timeout: 90000, label: 'capture' });
      await t.wait(800);
    });
    await t.say('Every element of the running app is now an editable layer.');
    await t.shot('rendered_import', 'The captured shop: header, intro and three product cards as editable layers');
    await closeToasts(t);

    await t.chapter('Automatic write-back', 'Edits go straight to the source');
    await t.say('Turn on automatic write-back from the Sync menu.');
    await t.js(() => window.AstroUIDesigner.executeCommand('workspace.captureAutoWriteback'));
    await t.wait(800);
    await t.js(() => document.querySelectorAll('.ui-dialog [data-dialog-confirm]').forEach(b => b.click()));
    await t.click(await node(t, n => n.props?.text === 'Small-batch coffee, roasted every Monday'));
    await panel(t, 'right:properties');
    await t.fill('#right-content [data-prop="text"]', 'Small-batch coffee, roasted every Monday in Budapest');
    await t.wait(2500);
    await t.say('The new text is written to src/strings.js, where the app keeps it.');
    await t.click(await node(t, n => n.props?.text === 'Add to cart'));
    await panel(t, 'bottom:css');
    await t.say('Recolour one Add to cart button. All three share the .add-button rule, so all three follow.');
    await t.js(() => {
      document.querySelectorAll('[data-tut-target]').forEach(x => x.removeAttribute('data-tut-target'));
      const key = [...document.querySelectorAll('#bottom-content [data-css-key]')].find(i => i.value === 'backgroundColor');
      let row = key; while (row && !row.querySelector?.('[data-css-value]')) row = row.parentElement;
      row?.querySelector('[data-css-value]')?.setAttribute('data-tut-target', 'bg');
    });
    await t.fill('[data-tut-target="bg"]', '#b45309');
    await t.wait(2500);
    await t.shot('auto_writeback', 'All three Add to cart buttons recoloured after one edit, with automatic write-back on');
    await panel(t, 'bottom:git');
    await t.wait(800);
    await t.say('Git shows exactly two small changes: the tagline in strings.js and the colour in styles.css.');
    await t.click({ text: 'Diff', within: '#bottom-content' });
    await t.wait(800);
    await t.shot('shop_git', 'The Git panel listing src/strings.js and src/styles.css as modified');

    await t.chapter('See it live', 'The running app picks up the change');
    await t.js(() => window.AstroUIDesigner.setMode('live'));
    await t.wait(800);
    await t.js(() => { const f = document.querySelector('#live-preview-frame'); if (f) f.src = f.src; });
    await t.wait(2500);
    await t.say('Live view runs the real app: the new tagline and button colour come from the edited source.');
    await t.shot('live_view', 'Live view of the running shop with the new tagline and button colour');
    await t.js(() => window.AstroUIDesigner.setMode('design'));
    await t.title('Done', 'Reworked without leaving the source', 'Astro, React, Vue, Svelte, Qt Quick, Tkinter, LVGL and more work the same way', 4200);
  },
};

module.exports = { build_from_zero: build, rework_existing_gui: rework };
