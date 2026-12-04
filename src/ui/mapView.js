import { h } from '../lib/dom.js';
import { hrefFor } from '../lib/router.js';
import { buildMap } from '../lib/mapModel.js';
import { caseBadge, stationBadge, chip } from './shared.js';
import { editCellDialog } from './cells.js';

export function mapView(state) {
  const map = buildMap(state.cases, state.stations, state.cells);
  const personId = state.member.personId;
  const head = h('tr', {}, h('th', { scope: 'col', class: 'corner' }, 'Case'), map.columns.map((s) =>
    h('th', { scope: 'col' }, h('a', { href: hrefFor('stations', s.n), class: 'colhead' }, stationBadge(s.n), h('span', {}, s.short)))));
  const body = map.rows.map((r) => h('tr', {},
    h('th', { scope: 'row' }, h('a', { href: hrefFor('cases', r.case.n), class: 'rowhead' }, caseBadge(r.case.n), h('span', {}, r.case.dx))),
    r.cells.map((x) => {
      const station = map.columns.find((s) => s.n === x.stationN);
      const label = x.cell ? (x.cell.short || x.cell.piece) : '';
      const btn = h('button', {
        type: 'button', class: `cell${x.filled ? '' : ' empty'}${x.isKey ? ' key' : ''}`,
        'aria-label': `Case ${r.case.n} at ${station.short}: ${x.filled ? label : 'empty'}${x.isKey ? ' (key piece)' : ''}. Edit.`,
        disabled: !x.cell, onClick: () => editCellDialog(r.case, station, x.cell, personId),
      }, x.isKey ? h('span', { class: 'star', 'aria-hidden': 'true' }, '★') : null, h('span', {}, x.filled ? label : 'Empty'));
      return h('td', {}, btn);
    })));
  return h('div', { class: 'stack-lg' }, h('h1', {}, 'The map'),
    h('p', { class: 'lead' }, 'Each row is a case and each column is a station. A square shows the piece of that case a station reveals. Tap a square to edit it.'),
    h('div', { class: 'legend' }, chip('★ Key piece', 'key'), h('span', { class: 'muted small' }, 'The piece that comes closest to giving the answer away.'),
      h('span', { class: 'muted small' }, `${map.counts.filled} of ${map.counts.total} squares filled.`)),
    h('div', { class: 'mapwrap' }, h('table', { class: 'map' }, h('thead', {}, head), h('tbody', {}, body))));
}
