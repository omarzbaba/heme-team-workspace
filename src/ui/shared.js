import { h } from '../lib/dom.js';

export { byNumber } from '../lib/mapModel.js';
export const caseBadge = (n) => h('span', { class: `badge-case c${n}`, 'aria-hidden': 'true' }, String(n));
export const stationBadge = (n) => h('span', { class: `badge-station s${n}`, 'aria-hidden': 'true' }, String(n));
export const chip = (text, kind = '') => h('span', { class: `chip ${kind}`.trim() }, text);
export const section = (title, ...children) => h('section', { class: 'block' }, title ? h('h2', {}, title) : null, ...children);
export const bullets = (items) => (items?.length ? h('ul', { class: 'bullets' }, items.map((i) => h('li', {}, i))) : h('p', { class: 'muted' }, 'Nothing here yet.'));
export const crumb = (href, label) => h('a', { class: 'crumb', href }, `← ${label}`);
export const emptyNote = (text) => h('p', { class: 'muted' }, text);
