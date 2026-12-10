// Allowlist sanitiser for inline SVG markup.
//
// Raw SVG nodes hold markup that comes from project files, imports and captured apps, and the
// designer inserts it into its own page. The output of this module contains only allowlisted
// SVG elements, checked attributes and escaped text, so it cannot carry script: there is no
// pattern to slip past, anything unknown is dropped. It needs no DOM, so the canvas, the
// exporters, Node and the tests all share it.

const ELEMENTS = [
  'svg', 'g', 'defs', 'symbol', 'use', 'switch', 'title', 'desc',
  'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon',
  'text', 'tspan', 'textPath', 'image',
  'linearGradient', 'radialGradient', 'stop', 'clipPath', 'mask', 'pattern', 'marker',
  'filter', 'feBlend', 'feColorMatrix', 'feComponentTransfer', 'feComposite', 'feConvolveMatrix',
  'feDiffuseLighting', 'feDisplacementMap', 'feDistantLight', 'feDropShadow', 'feFlood',
  'feFuncA', 'feFuncB', 'feFuncG', 'feFuncR', 'feGaussianBlur', 'feMerge', 'feMergeNode',
  'feMorphology', 'feOffset', 'fePointLight', 'feSpecularLighting', 'feSpotLight', 'feTile',
  'feTurbulence', 'animateTransform', 'animateMotion', 'mpath',
];
const ELEMENT_BY_LOWER = new Map(ELEMENTS.map(name => [name.toLowerCase(), name]));

// These are removed together with everything inside them. Other unknown elements are
// unwrapped: the tag goes, its allowed children stay.
const RAW_TEXT = new Set(['script', 'style', 'textarea', 'xmp', 'plaintext', 'noembed', 'noframes', 'noscript']);
const DROP_WITH_CONTENT = new Set([...RAW_TEXT, 'foreignobject', 'iframe', 'object', 'embed', 'template', 'math', 'annotation-xml', 'metadata']);

const DROPPED_ATTRIBUTES = new Set(['src', 'srcdoc', 'srcset', 'action', 'formaction', 'background', 'ping', 'data', 'xml:base', 'attributename', 'attributetype']);
const REFERENCE_ATTRIBUTES = new Set(['href', 'xlink:href']);
const RASTER_DATA_URL = /^data:image\/(?:png|jpe?g|gif|webp|avif);/;
const NAMED_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: String.fromCharCode(0xa0), colon: ':', tab: '\t', newline: '\n', lpar: '(', rpar: ')', sol: '/', num: '#', semi: ';', period: '.', comma: ',' };

function decodeEntities(value) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);?/gi, (match, body) => {
    if (body[0] === '#') {
      const code = /^#x/i.test(body) ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    }
    const known = NAMED_ENTITIES[body.toLowerCase()];
    return known === undefined ? match : known;
  });
}
const escapeAttribute = value => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeText = value => value.replace(/&(?!(?:#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Browsers ignore whitespace and control characters inside a URL scheme, so the checks do too.
const CONTROL_AND_SPACE = new RegExp('[' + String.fromCharCode(0) + '-' + String.fromCharCode(0x20) + String.fromCharCode(0x7f) + '-' + String.fromCharCode(0xa0) + String.fromCharCode(0x2028, 0x2029, 0xfeff) + ']', 'g');
const compact = value => value.replace(CONTROL_AND_SPACE, '').toLowerCase();

function safeReference(elementLower, value) {
  const url = compact(value);
  if (url.startsWith('#')) return true;
  if (elementLower !== 'image') return false;
  return /^https?:\/\//.test(url) || RASTER_DATA_URL.test(url);
}
// url(...) may only point inside the document (gradients, clip paths, filters, markers).
function safeCssValue(value) {
  const css = compact(value.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\\/g, ''));
  if (/javascript:|vbscript:|data:text\/html|expression\(|@import|behavior:|-moz-binding/.test(css)) return false;
  return !/url\((?!["']?#)/.test(css);
}

function keepAttribute(elementLower, name, value) {
  const lower = name.toLowerCase();
  if (!/^[a-z_][\w:.-]*$/i.test(name) || lower.startsWith('on') || DROPPED_ATTRIBUTES.has(lower)) return false;
  if (lower.startsWith('xmlns')) return lower === 'xmlns' || lower === 'xmlns:xlink';
  if (REFERENCE_ATTRIBUTES.has(lower)) return safeReference(elementLower, value);
  return safeCssValue(value);
}

// Reads one tag starting at the '<' of "<name" or "</name". Returns null when it is not a tag.
function readTag(source, start) {
  const closing = source[start + 1] === '/';
  let index = start + (closing ? 2 : 1);
  const nameMatch = /^[A-Za-z][A-Za-z0-9:_.-]*/.exec(source.slice(index, index + 64));
  if (!nameMatch) return null;
  const name = nameMatch[0];
  index += name.length;
  const attributes = [];
  let selfClosing = false;
  while (index < source.length) {
    const char = source[index];
    if (char === '>') { index++; break; }
    if (char === '/' ) { selfClosing = source[index + 1] === '>'; index++; continue; }
    if (/\s/.test(char)) { index++; continue; }
    let end = index;
    while (end < source.length && !/[\s=>/]/.test(source[end])) end++;
    // A stray '=' with no name in front of it: skip it so the scan always moves forward.
    if (end === index) { index++; continue; }
    const attributeName = source.slice(index, end);
    index = end;
    while (index < source.length && /\s/.test(source[index])) index++;
    let value = '';
    if (source[index] === '=') {
      index++;
      while (index < source.length && /\s/.test(source[index])) index++;
      const quote = source[index];
      if (quote === '"' || quote === "'") {
        const close = source.indexOf(quote, index + 1);
        const stop = close < 0 ? source.length : close;
        value = source.slice(index + 1, stop);
        index = stop + 1;
      } else {
        let stop = index;
        while (stop < source.length && !/[\s>]/.test(source[stop])) stop++;
        value = source.slice(index, stop);
        index = stop;
      }
    }
    attributes.push([attributeName, decodeEntities(value)]);
  }
  return { name, lower: name.toLowerCase(), closing, selfClosing, attributes, end: index };
}

const cache = new Map();
const CACHE_LIMIT = 400;

/**
 * Returns `markup` reduced to safe inline SVG. Unsafe or unknown parts are removed, never repaired.
 * @param {unknown} markup
 * @param {{ maxLength?: number }} [options] markup longer than maxLength is rejected as a whole
 * @returns {string}
 */
export function sanitizeSvgMarkup(markup, { maxLength = 1_000_000 } = {}) {
  if (typeof markup !== 'string' || !markup || markup.length > maxLength) return '';
  const cached = cache.get(markup);
  if (cached !== undefined) return cached;

  const source = markup;
  const out = [];
  const open = []; // canonical names of the elements written and not yet closed
  let index = 0;
  while (index < source.length) {
    const lt = source.indexOf('<', index);
    if (lt < 0) { out.push(escapeText(source.slice(index))); break; }
    if (lt > index) out.push(escapeText(source.slice(index, lt)));
    if (source.startsWith('<!--', lt)) { const end = source.indexOf('-->', lt + 4); index = end < 0 ? source.length : end + 3; continue; }
    if (source.startsWith('<![CDATA[', lt)) {
      const end = source.indexOf(']]>', lt + 9);
      out.push(escapeText(source.slice(lt + 9, end < 0 ? source.length : end).replace(/&/g, '&amp;')));
      index = end < 0 ? source.length : end + 3;
      continue;
    }
    if (source[lt + 1] === '!' || source[lt + 1] === '?') { const end = source.indexOf('>', lt); index = end < 0 ? source.length : end + 1; continue; }
    const tag = readTag(source, lt);
    if (!tag) { out.push('&lt;'); index = lt + 1; continue; }
    index = tag.end;

    if (tag.closing) {
      const canonical = ELEMENT_BY_LOWER.get(tag.lower);
      const depth = canonical ? open.lastIndexOf(canonical) : -1;
      if (depth >= 0) while (open.length > depth) out.push(`</${open.pop()}>`);
      continue;
    }
    if (DROP_WITH_CONTENT.has(tag.lower)) {
      if (tag.selfClosing && !RAW_TEXT.has(tag.lower)) continue;
      index = skipElement(source, index, tag.lower);
      continue;
    }
    const canonical = ELEMENT_BY_LOWER.get(tag.lower);
    if (!canonical) continue;
    const seen = new Set();
    let text = `<${canonical}`;
    for (const [name, value] of tag.attributes) {
      const lower = name.toLowerCase();
      if (seen.has(lower) || !keepAttribute(tag.lower, name, value)) continue;
      seen.add(lower);
      text += ` ${name}="${escapeAttribute(value)}"`;
    }
    if (tag.selfClosing) out.push(`${text}/>`);
    else { out.push(`${text}>`); open.push(canonical); }
  }
  while (open.length) out.push(`</${open.pop()}>`);

  const result = out.join('');
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
  cache.set(markup, result);
  return result;
}

// Returns the index just after the end tag that closes the element opened before `from`.
function skipElement(source, from, lower) {
  if (RAW_TEXT.has(lower)) {
    const end = new RegExp(`</${lower}[\\s/>]`, 'i').exec(source.slice(from));
    if (!end) return source.length;
    const close = source.indexOf('>', from + end.index);
    return close < 0 ? source.length : close + 1;
  }
  let depth = 1;
  let index = from;
  while (index < source.length) {
    const lt = source.indexOf('<', index);
    if (lt < 0) return source.length;
    const tag = readTag(source, lt);
    if (!tag) { index = lt + 1; continue; }
    index = tag.end;
    if (tag.lower !== lower) continue;
    if (tag.closing) { if (--depth === 0) return index; }
    else if (!tag.selfClosing) depth++;
  }
  return source.length;
}

/** True when sanitising would change the markup beyond whitespace-free re-serialisation of safe content. */
export function svgMarkupHasUnsafeParts(markup) {
  if (typeof markup !== 'string' || !markup) return false;
  return /<\s*(?:script|style|foreignobject|iframe|object|embed|a|animate|set)\b|\son[a-z]+\s*=|javascript:|<!\[CDATA\[/i.test(markup)
    || sanitizeSvgMarkup(markup).length < markup.replace(/<!--[\s\S]*?-->/g, '').length * 0.5;
}
