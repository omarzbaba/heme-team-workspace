import { h } from '../lib/dom.js';
import { myEntry, isPlanner } from '../lib/store.js';
import { hrefFor } from '../lib/router.js';
import { APP_TITLE } from '../lib/constants.js';

const TABS = [['home', 'Home'], ['cases', 'Cases'], ['stations', 'Stations'], ['map', 'Map'], ['plan', 'Plan'], ['team', 'Team']];
const tabFor = (route) => ({ case: 'cases', station: 'stations', me: '' }[route.name] ?? route.name);

export function shell(state, route, content) {
  const me = myEntry(state);
  const active = tabFor(route);
  return h('div', { class: 'shell' },
    h('header', { class: 'top' },
      h('div', { class: 'brand' }, h('p', { class: 'eyebrow' }, APP_TITLE), h('p', { class: 'brand-title' }, 'Team workspace')),
      h('a', { class: `mechip${route.name === 'me' ? ' on' : ''}`, href: hrefFor('me'), 'aria-label': 'My page' },
        h('span', { class: 'avatar', 'aria-hidden': 'true' }, (me?.name ?? '?').replace(/^dr\.?\s+/i, '').charAt(0).toUpperCase()),
        h('span', {}, me?.name ?? 'Me'), isPlanner(state) ? h('span', { class: 'chip small' }, 'Planner') : null)),
    h('nav', { class: 'tabs', 'aria-label': 'Sections' }, TABS.map(([name, label]) =>
      h('a', { href: hrefFor(name), class: name === active ? 'on' : '', 'aria-current': name === active ? 'page' : null }, label))),
    h('main', { class: 'view', id: 'view' }, content),
    h('footer', { class: 'foot muted small' }, 'Private to the hematopathology team. Please keep patient information out of this workspace.'));
}
