import { h } from '../lib/dom.js';
import { hrefFor } from '../lib/router.js';
import { buildMap } from '../lib/mapModel.js';
import { saveWithRev } from '../lib/actions.js';
import { byNumber, caseBadge, stationBadge, section, bullets, crumb, chip, emptyNote, readyChip, srOnly } from './shared.js';
import { editDialog } from './editDialog.js';
import { editCellDialog } from './cells.js';
import { notesSection } from './notes.js';

export function casesView(state) {
  const map = buildMap(state.cases, state.stations, state.cells);
  return h('div', { class: 'stack-lg' }, h('h1', {}, 'The five cases'),
    h('p', { class: 'lead' }, 'Each case is spread across the stations so that no single station gives the answer away. Open a case to edit it. A case is marked Ready when every station has a piece written for it.'),
    h('div', { class: 'grid' }, [...state.cases].sort(byNumber).map((c) => {
      const ready = readyChip(map.rows.find((r) => r.case.n === c.n), map.columns.length);
      return h('a', { class: 'tile big', href: hrefFor('cases', c.n) }, caseBadge(c.n),
        h('div', { class: 'grow' }, h('strong', {}, c.dx), h('p', { class: 'muted' }, c.who), h('p', { class: 'small' }, c.looks), ready ? h('p', {}, ready) : null));
    })));
}

export function caseView(state, id) {
  const c = state.cases.find((x) => x.n === Number(id));
  if (!c) return h('div', { class: 'stack-lg' }, crumb(hrefFor('cases'), 'All cases'), emptyNote('That case was not found.'));
  const map = buildMap(state.cases, state.stations, state.cells);
  const row = map.rows.find((r) => r.case.n === c.n);
  const personId = state.member.personId;
  const stations = [...state.stations].sort(byNumber);

  const edit = () => editDialog({
    title: `Edit case ${c.n}`, subtitle: 'Your changes are saved under your name.', doc: c,
    fields: [
      { key: 'dx', label: 'Diagnosis, in a few words', maxLength: 200 },
      { key: 'who', label: 'The patient', maxLength: 200, help: 'For example: 68-year-old man.' },
      { key: 'looks', label: 'What it looks like at first glance', maxLength: 200, help: 'The tempting wrong answer.' },
      { key: 'answer', label: 'The full answer', type: 'textarea', rows: 2, maxLength: 500 },
      { key: 'intro', label: 'The story students hear', type: 'textarea', rows: 4, maxLength: 5000 },
      { key: 'keyStation', label: 'Key station', type: 'select', options: stations.map((s) => ({ value: s.n, label: `${s.n}. ${s.name}` })), help: 'The station whose piece comes closest to giving the answer away.' },
      { key: 'file', label: 'Case file, one item per line', type: 'lines', rows: 6 },
    ],
    save: (patch, opts) => saveWithRev('cases', c.id, opts?.baseRev ?? c.rev, patch, personId),
  });

  const pieces = h('ul', { class: 'pieces', role: 'list' }, row.cells.map((x, i) => {
    const s = stations[i];
    return h('li', { class: 'piece' }, stationBadge(s.n),
      h('div', {}, h('p', {}, h('strong', {}, s.short), x.isKey ? ' ' : null, x.isKey ? chip('Key piece', 'key') : null),
        x.filled ? h('p', {}, x.cell.piece) : h('p', { class: 'muted' }, 'Nothing written yet.'),
        x.cell?.short ? h('p', { class: 'muted small' }, `Short label: ${x.cell.short}`) : null),
      x.cell ? h('button', { type: 'button', class: 'btn small ghost', onClick: () => editCellDialog(c, s, x.cell, personId) }, 'Edit') : null);
  }));

  return h('div', { class: 'stack-lg' }, crumb(hrefFor('cases'), 'All cases'),
    h('div', { class: 'detail-head' }, caseBadge(c.n), h('div', {}, h('h1', {}, srOnly(`Case ${c.n}: `), c.dx), h('p', { class: 'muted' }, [c.who, c.looks].filter(Boolean).join(', '))),
      h('button', { type: 'button', class: 'btn primary', onClick: edit }, 'Edit case')),
    section('The story', c.intro ? h('p', {}, c.intro) : emptyNote('Not written yet.')),
    section('The answer', c.answer ? h('p', {}, c.answer) : emptyNote('Not written yet.')),
    section('What each station shows', pieces),
    section('Case file', bullets(c.file)),
    notesSection(state, `case${c.n}`));
}
