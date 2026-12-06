import { h } from '../lib/dom.js';
import { hrefFor } from '../lib/router.js';
import { buildMap } from '../lib/mapModel.js';
import { caseBadge, stationBadge, chip } from './shared.js';
import { editCellDialog } from './cells.js';

/** One square as a button. The same square is drawn in the grid (wide screens) and in the list for each case (phones). */
function squareButton(caseDoc, station, x, personId) {
  const label = x.cell ? (x.cell.short || x.cell.piece) : '';
  return h('button', {
    type: 'button', class: `cell${x.filled ? '' : ' empty'}${x.isKey ? ' key' : ''}`,
    'aria-label': `Case ${caseDoc.n} at ${station.short}: ${x.filled ? label : 'empty'}${x.isKey ? ' (key piece)' : ''}. Edit.`,
    disabled: !x.cell, onClick: () => editCellDialog(caseDoc, station, x.cell, personId),
  }, x.isKey ? h('span', { class: 'star', 'aria-hidden': 'true' }, '★') : null, h('span', {}, x.filled ? label : 'Empty'));
}

const stationOf = (map, x) => map.columns.find((s) => s.n === x.stationN);
const caseLink = (c, className) => h('a', { href: hrefFor('cases', c.n), class: className }, caseBadge(c.n), h('span', {}, c.dx));

/** A case on every row and a station in every column, for screens wide enough to show all five at once. */
function gridView(map, personId) {
  const head = h('tr', {}, h('th', { scope: 'col', class: 'corner' }, 'Case'), map.columns.map((s) =>
    h('th', { scope: 'col' }, h('a', { href: hrefFor('stations', s.n), class: 'colhead' }, stationBadge(s.n), h('span', {}, s.short)))));
  const body = map.rows.map((r) => h('tr', {}, h('th', { scope: 'row' }, caseLink(r.case, 'rowhead')),
    r.cells.map((x) => h('td', {}, squareButton(r.case, stationOf(map, x), x, personId)))));
  return h('div', { class: 'mapwrap' }, h('table', { class: 'map' }, h('thead', {}, head), h('tbody', {}, body)));
}

/** One short card per case, listing its five squares top to bottom. Nothing to scroll sideways on a phone. */
function listView(map, personId) {
  return h('div', { class: 'mapstack' }, map.rows.map((r) => h('section', { class: 'block' },
    h('h2', {}, caseLink(r.case, 'rowhead')),
    h('ul', { class: 'squares', role: 'list' }, r.cells.map((x) => {
      const station = stationOf(map, x);
      return h('li', {}, h('span', { class: 'sq-station', 'aria-hidden': 'true' }, stationBadge(station.n), h('span', {}, station.short)), squareButton(r.case, station, x, personId));
    })))));
}

export function mapView(state) {
  const map = buildMap(state.cases, state.stations, state.cells);
  const personId = state.member.personId;
  return h('div', { class: 'stack-lg' }, h('h1', {}, 'The map'),
    h('p', { class: 'lead' }, 'Each case is spread across the stations. A square shows the piece of that case a station reveals. Click or tap a square to edit it.'),
    h('div', { class: 'legend' }, chip('★ Key piece', 'key'), h('span', { class: 'muted small' }, 'The piece that comes closest to giving the answer away.'),
      h('span', { class: 'muted small' }, `${map.counts.filled} of ${map.counts.total} squares filled.`)),
    gridView(map, personId), listView(map, personId));
}
