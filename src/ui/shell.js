import { h } from '../lib/dom.js';
import { myEntry, isPlanner } from '../lib/store.js';
import { hrefFor } from '../lib/router.js';
import { brandLine } from './components.js';
import { icon } from './icons.js';

const TABS = [['home', 'Home'], ['cases', 'Cases'], ['stations', 'Stations'], ['map', 'Map'], ['plan', 'Plan'], ['team', 'Team']];
const tabFor = (route) => ({ case: 'cases', station: 'stations', me: '' }[route.name] ?? route.name);
const initialOf = (name) => (name ?? '').replace(/^dr\.?\s+/i, '').charAt(0).toUpperCase() || '?';

/** Who is signed in, and the way to their own page. The name is never cut short: it wraps instead. */
function meLink(state, route) {
  const name = myEntry(state)?.name ?? 'Me';
  const planner = isPlanner(state);
  const on = route.name === 'me';
  // The spoken name starts with the words on the link (so voice control can say them) and adds where it goes.
  return h('a', { class: `mechip${on ? ' on' : ''}`, href: hrefFor('me'), 'aria-current': on ? 'page' : null, 'aria-label': `${name}${planner ? ' Planner' : ''}, my page` },
    h('span', { class: 'avatar', 'aria-hidden': 'true' }, initialOf(name)),
    h('span', { class: 'who-text' }, h('span', { class: 'who-name' }, name), planner ? [' ', h('span', { class: 'who-role' }, 'Planner')] : null));
}

/** The six sections. The bar sits at the bottom of a phone, within thumb reach, and across the top on a computer. */
function sectionBar(route) {
  const active = tabFor(route);
  return h('nav', { class: 'tabs', 'aria-label': 'Sections' }, TABS.map(([name, label]) =>
    h('a', { href: hrefFor(name), class: name === active ? 'on' : '', 'aria-current': name === active ? 'page' : null }, icon(name), h('span', {}, label))));
}

export function shell(state, route, content) {
  return h('div', { class: 'shell' },
    h('header', { class: 'top' }, brandLine(), meLink(state, route)),
    sectionBar(route),
    h('main', { class: 'view', id: 'view' }, content),
    h('footer', { class: 'foot muted small' }, 'Private to the hematopathology team. Please keep patient information out of this workspace.'));
}
