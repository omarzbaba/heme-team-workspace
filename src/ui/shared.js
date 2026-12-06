import { h } from '../lib/dom.js';
import { readiness } from '../lib/mapModel.js';

export { byNumber } from '../lib/mapModel.js';
export const caseBadge = (n) => h('span', { class: `badge-case c${n}`, 'aria-hidden': 'true' }, String(n));
export const stationBadge = (n) => h('span', { class: `badge-station s${n}`, 'aria-hidden': 'true' }, String(n));
export const chip = (text, kind = '') => h('span', { class: `chip ${kind}`.trim() }, text);
/** Text for screen readers only, for context a sighted reader gets from the layout. */
export const srOnly = (text) => h('span', { class: 'sr' }, text);
export const section = (title, ...children) => h('section', { class: 'block' }, title ? h('h2', {}, title) : null, ...children);
export const bullets = (items) => (items?.length ? h('ul', { class: 'bullets' }, items.map((i) => h('li', {}, i))) : h('p', { class: 'muted' }, 'Nothing here yet.'));
export const crumb = (href, label) => h('a', { class: 'crumb', href }, `← ${label}`);
export const emptyNote = (text) => h('p', { class: 'muted' }, text);

/** How many stations have a piece written for one case (one row of the map). */
const filledIn = (row) => row?.cells.filter((x) => x.filled).length ?? 0;
/** The "Ready" or "3 of 5 written" label beside a case. Nothing when there are no stations yet. */
export const readyChip = (row, total) => {
  const status = readiness(filledIn(row), total);
  return status ? chip(status.text, status.kind) : null;
};
