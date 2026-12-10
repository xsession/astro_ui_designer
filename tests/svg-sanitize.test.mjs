import assert from 'node:assert/strict';
import { sanitizeSvgMarkup, svgMarkupHasUnsafeParts } from '../standalone/js/svg-sanitize.js';
import { createNode, createProject } from '../standalone/js/model.js';
import { renderNodeHtml } from '../standalone/js/astro-exporter.js';
import { generateNextProject } from '../standalone/js/next-exporter.js';
import { exportStaticHtml } from '../standalone/js/platform-io.js';

const clean = sanitizeSvgMarkup;
const circle = '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#60a5fa"/></svg>';

// Ordinary artwork passes through unchanged, including camelCase names and local references.
assert.equal(clean(circle), circle);
const gradient = '<svg><defs><linearGradient id="g" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff"/></linearGradient></defs><rect fill="url(#g)"/><use href="#g"/></svg>';
assert.equal(clean(gradient), gradient);
assert.equal(clean('<svg><text x="1">a &amp; b &lt; c</text></svg>'), '<svg><text x="1">a &amp; b &lt; c</text></svg>');
assert.equal(clean('<svg><animateTransform attributeName="transform" type="rotate" from="0" to="360"/></svg>'),
  '<svg><animateTransform type="rotate" from="0" to="360"/></svg>', 'animation keeps its timing but cannot name the attribute it drives');
assert.equal(clean('<svg><image href="https://example.com/a.png"/><image href="data:image/png;base64,AAAA"/></svg>'),
  '<svg><image href="https://example.com/a.png"/><image href="data:image/png;base64,AAAA"/></svg>');

// Everything that can run script or load foreign documents is removed.
const attacks = {
  'unquoted handler': '<img src=x onerror=alert(1)>',
  'quoted handler': '<svg><circle r="1" onclick="alert(1)"/></svg>',
  'slash before handler': '<svg/onload=alert(1)><path d="M0 0"/></svg>',
  'newline before handler': '<svg><rect\nonmouseover="alert(1)" width="1"/></svg>',
  'upper-case handler': '<svg><rect ONCLICK=alert(1) width="1"/></svg>',
  'script element': '<svg><script>alert(1)</script><circle r="4"/></svg>',
  'script with a less-than sign': '<svg><script>if(a<b)alert(1)</script><circle r="4"/></svg>',
  'unclosed script': '<svg><script>alert(1)',
  'foreignObject': '<svg><foreignObject><iframe srcdoc="<script>alert(1)</script>"></iframe><body onload=alert(1)></foreignObject><rect width="1"/></svg>',
  'javascript link': '<svg><a href="javascript:alert(1)"><text>x</text></a></svg>',
  'entity-encoded scheme': '<svg><use href="&#106;avascript:alert(1)"/><image href="java&Tab;script:alert(1)"/></svg>',
  'external use': '<svg><use href="https://example.com/x.svg#a"/><use xlink:href="data:image/svg+xml,<svg onload=alert(1)>"/></svg>',
  'svg data image': '<svg><image href="data:image/svg+xml;base64,PHN2Zz4="/></svg>',
  'animate to script': '<svg><a><animate attributeName="href" values="javascript:alert(1)"/><set attributeName="onclick" to="alert(1)"/></a></svg>',
  'style element': '<svg><style>*{display:none}</style><rect width="1"/></svg>',
  'css url and expression': '<svg><rect style="fill:url(http://example.com/a)" width="1"/><rect style="width:expression(alert(1))"/><rect style="background:u\\rl(javascript:alert(1))"/></svg>',
  'html elements': '<svg><iframe src="https://example.com"></iframe><object data="x"></object><embed src="x"><form action="x"><input formaction="x"></form></svg>',
  'cdata': '<svg><text><![CDATA[<img src=x onerror=alert(1)>]]></text></svg>',
  'comment': '<svg><!-- --><script>alert(1)</script><!-- <img onerror=alert(1)> --></svg>',
  'processing instruction': '<?xml-stylesheet href="javascript:alert(1)"?><svg></svg>',
  'malformed attributes': '<svg = ><rect ="x" = onclick=alert(1) /></svg>',
};
// Text is escaped, so only real tags in the output can be dangerous.
const forbiddenElement = /^<\/?(?:script|style|iframe|object|embed|foreignobject|form|input|body|img|a|animate|set)\b/i;
const forbiddenInTag = /\son\w+\s*=|javascript:|vbscript:|data:image\/svg|expression\(|https?:\/\/example\.com(?!\/a\.png)/i;
for (const [name, markup] of Object.entries(attacks)) {
  const out = clean(markup);
  for (const tag of out.match(/<[^>]*>/g) || []) {
    assert.doesNotMatch(tag, forbiddenElement, `${name}: ${out}`);
    assert.doesNotMatch(tag, forbiddenInTag, `${name}: ${out}`);
  }
  assert.equal(clean(out), out, `${name}: sanitising twice gives the same result`);
  assert.notEqual(out, markup, `${name}: the markup was changed`);
}
assert.equal(clean(attacks['script with a less-than sign']), '<svg><circle r="4"/></svg>', 'content after a script survives');
assert.equal(clean(attacks['cdata']), '<svg><text>&lt;img src=x onerror=alert(1)&gt;</text></svg>', 'CDATA becomes plain text');
assert.equal(clean(attacks['javascript link']), '<svg><text>x</text></svg>', 'unknown elements are unwrapped');

// Output is always well formed, and odd input never throws.
assert.equal(clean('<svg><g><path d="M0 0">'), '<svg><g><path d="M0 0"></path></g></svg>');
assert.equal(clean('<svg><g></svg></g>'), '<svg><g></g></svg>');
assert.equal(clean('<svg><rect width="1" width="2"/></svg>'), '<svg><rect width="1"/></svg>', 'the first duplicate attribute wins, as in browsers');
assert.equal(clean('a < b'), 'a &lt; b');
for (const odd of [null, undefined, 42, {}, '', '<', '<<<<', '<svg', '<svg a="', '</', '<!--', '<![CDATA[', 'x'.repeat(10) + '<'.repeat(5000)]) assert.equal(typeof clean(odd), 'string');
assert.equal(clean('<svg>' + 'x'.repeat(1_000_001) + '</svg>'), '', 'oversized markup is rejected');
assert.equal(svgMarkupHasUnsafeParts(circle), false);

// The exporters and importers use the sanitiser, whichever property holds the markup.
const hostile = '<svg><circle r="4"/><img src=x onerror=alert(1)><script>alert(1)</script></svg>';
const project = createProject();
const byMarkup = createNode('rawSvg', { props: { markup: hostile } });
const bySvg = createNode('rawSvg', { props: { svg: hostile } });
bySvg.props.markup = undefined;
project.pages[0].root.children.push(byMarkup, bySvg);
for (const node of [byMarkup, bySvg]) {
  const html = renderNodeHtml(node, project);
  assert.match(html, /<circle r="4"\/>/, 'artwork is exported');
  assert.doesNotMatch(html, /onerror|<script|<img/i, 'exported HTML is clean');
}
const next = generateNextProject(project);
// designer-project.json keeps the project as authored; only the generated components are markup.
const nextSource = Object.entries(next).filter(([file, value]) => /\.tsx$/.test(file) && typeof value === 'string').map(([, value]) => value).join('\n');
assert.match(nextSource, /dangerouslySetInnerHTML/);
assert.doesNotMatch(nextSource, /onerror|<script>alert/i, 'exported React is clean');
const staticHtml = Object.values(exportStaticHtml(project)).join('\n');
assert.match(staticHtml, /<circle r="4"\/>/);
assert.doesNotMatch(staticHtml, /onerror|<script|<img/i, 'interchange HTML export is clean');

console.log('svg-sanitize.test.mjs passed');
