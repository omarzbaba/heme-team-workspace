import { h } from '../lib/dom.js';
import { hrefFor } from '../lib/router.js';
import { buildMap } from '../lib/mapModel.js';
import { saveWithRev } from '../lib/actions.js';
import { byNumber, caseBadge, stationBadge, section, bullets, crumb, chip, emptyNote, srOnly } from './shared.js';
import { editDialog } from './editDialog.js';
import { editCellDialog } from './cells.js';
import { notesSection } from './notes.js';

export function stationsView(state) {
  return h('div', { class: 'stack-lg' }, h('h1', {}, 'The five stations'),
    h('p', { class: 'lead' }, 'Each station adds one piece to every case. Open a station to see what students do there and what to prepare.'),
    h('div', { class: 'grid' }, [...state.stations].sort(byNumber).map((s) =>
      h('a', { class: 'tile big', href: hrefFor('stations', s.n) }, stationBadge(s.n),
        h('div', { class: 'grow' }, h('strong', {}, s.name), h('p', { class: 'muted' }, s.kind), s.lead ? h('p', { class: 'small' }, s.lead) : null)))));
}

export function stationView(state, id) {
  const s = state.stations.find((x) => x.n === Number(id));
  if (!s) return h('div', { class: 'stack-lg' }, crumb(hrefFor('stations'), 'All stations'), emptyNote('That station was not found.'));
  const personId = state.member.personId;
  const map = buildMap(state.cases, state.stations, state.cells);
  const colIndex = map.columns.findIndex((c) => c.n === s.n);

  const edit = () => editDialog({
    title: `Edit station ${s.n}`, subtitle: 'Your changes are saved under your name.', doc: s,
    fields: [
      { key: 'name', label: 'Station name', maxLength: 200 },
      { key: 'short', label: 'Short name', maxLength: 80, help: 'Used on the map.' },
      { key: 'kind', label: 'Kind of station', maxLength: 100, help: 'For example: Morphology.' },
      { key: 'lead', label: 'Who leads it', maxLength: 200, help: 'Names and roles, or "to name".' },
      { key: 'see', label: 'What students see and do, one item per line', type: 'lines', rows: 5 },
      { key: 'prep', label: 'What to prepare, one item per line', type: 'lines', rows: 5 },
      { key: 'push', label: 'What this station adds to every case', type: 'textarea', rows: 3, maxLength: 2000 },
    ],
    save: (patch, opts) => saveWithRev('stations', s.id, opts?.baseRev ?? s.rev, patch, personId),
  });

  const pieces = h('ul', { class: 'pieces', role: 'list' }, map.rows.map((r) => {
    const x = r.cells[colIndex];
    return h('li', { class: 'piece' }, caseBadge(r.case.n),
      h('div', {}, h('p', {}, h('strong', {}, r.case.dx), x?.isKey ? ' ' : null, x?.isKey ? chip('Key piece', 'key') : null),
        x?.filled ? h('p', {}, x.cell.piece) : h('p', { class: 'muted' }, 'Nothing written yet.')),
      x?.cell ? h('button', { type: 'button', class: 'btn small ghost', onClick: () => editCellDialog(r.case, s, x.cell, personId) }, 'Edit') : null);
  }));

  return h('div', { class: 'stack-lg' }, crumb(hrefFor('stations'), 'All stations'),
    h('div', { class: 'detail-head' }, stationBadge(s.n), h('div', {}, h('h1', {}, srOnly(`Station ${s.n}: `), s.name), s.kind ? h('p', { class: 'muted' }, s.kind) : null, s.lead ? h('p', { class: 'muted' }, `Led by: ${s.lead}`) : null),
      h('button', { type: 'button', class: 'btn primary', onClick: edit }, 'Edit station')),
    section('What students see and do', bullets(s.see)),
    section('What to prepare', bullets(s.prep)),
    section('What this station adds to every case', s.push ? h('p', {}, s.push) : emptyNote('Not written yet.')),
    section('The piece of each case shown here', pieces),
    notesSection(state, `station${s.n}`));
}
