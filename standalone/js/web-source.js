// Only intrinsic HTML tags are recreated on the design canvas. Framework
// components and executable elements stay inert designer nodes.
const WEB_BACKENDS=new Set(['react','astro','vue','svelte','vanilla-js','vanilla-ts']);
const SAFE_TAG=/^(?:a|article|aside|b|blockquote|br|button|code|dd|div|dl|dt|em|fieldset|figure|footer|form|h[1-6]|header|hr|img|input|kbd|label|legend|li|main|nav|ol|optgroup|option|p|pre|section|select|small|span|strong|table|tbody|td|textarea|th|thead|tr|ul)$/i;
export const isWebSourceBackend=backend=>WEB_BACKENDS.has(String(backend||''));
export function safeWebSourceTag(backend,tag){if(!isWebSourceBackend(backend))return '';if(tag==='#text')return 'span';return SAFE_TAG.test(String(tag||''))?String(tag).toLowerCase():''}
