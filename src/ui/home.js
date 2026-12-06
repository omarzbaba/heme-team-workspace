import { h } from '../lib/dom.js';
import { myEntry } from '../lib/store.js';
import { hrefFor } from '../lib/router.js';
import { buildMap } from '../lib/mapModel.js';
import { formatLongDate, formatShortDate, todayIso } from '../lib/dates.js';
import { deadlinesFor, nextDeadline } from '../lib/deadlines.js';
import { byNumber, caseBadge, stationBadge, section, chip, readyChip } from './shared.js';
import { openAnswersDialog } from './me.js';

/** One tappable line: a badge, what it is, and a short status or detail on the right. */
const row = (href, badge, title, detail, status) =>
  h('li', {}, h('a', { class: 'tile', href }, badge, h('div', { class: 'grow' }, h('strong', {}, title), detail ? h('p', { class: 'muted small' }, detail) : null), status));

function caseRows(state, map) {
  return [...state.cases].sort(byNumber).map((c) => {
    const mapRow = map.rows.find((r) => r.case.n === c.n);
    return row(hrefFor('cases', c.n), caseBadge(c.n), c.dx, [c.who, c.looks].filter(Boolean).join(', '), readyChip(mapRow, map.columns.length));
  });
}

const stationRows = (state) => [...state.stations].sort(byNumber).map((s) =>
  row(hrefFor('stations', s.n), stationBadge(s.n), s.name, [s.kind, s.lead].filter(Boolean).join(' · ')));

function mapSection(map) {
  const mini = h('div', { class: 'mini', role: 'img', 'aria-label': `The map: ${map.counts.filled} of ${map.counts.total} squares filled` },
    map.rows.map((r) => h('div', { class: 'mini-row' }, r.cells.map((x) => h('i', { class: `${x.filled ? 'on' : ''}${x.isKey ? ' key' : ''}` })))));
  return section('The map between them', h('div', { class: 'map-card' }, mini, h('div', { class: 'stack' },
    h('div', {}, h('p', {}, h('strong', {}, `${map.counts.filled} of ${map.counts.total}`), ' squares have a piece written.'),
      map.counts.gaps ? h('p', { class: 'muted small' }, `${map.counts.gaps} still empty.`) : h('p', { class: 'muted small' }, 'Every square is filled.')),
    h('a', { class: 'btn small', href: hrefFor('map') }, 'Open the map'))));
}

function datesSection(state) {
  const event = state.plan.event;
  const next = nextDeadline(deadlinesFor(state.plan), todayIso());
  if (!event) return section('Dates and deadlines', h('p', { class: 'muted' }, 'The plan has not been added yet.'));
  return section('Dates and deadlines', h('div', { class: 'datebox' },
    h('p', {}, chip('Leading date', 'key'), ` ${formatLongDate(event.workingDate)}`),
    event.backupDate ? h('p', {}, chip('Backup date'), ` ${formatLongDate(event.backupDate)}`) : null,
    next ? h('p', { class: 'muted' }, `Next deadline: ${next.name}, ${formatShortDate(next.due)}. ${next.note}`) : null,
    h('div', {}, h('a', { class: 'btn small', href: hrefFor('plan') }, 'Open the plan'))));
}

export function homeView(state) {
  const me = myEntry(state);
  const map = buildMap(state.cases, state.stations, state.cells);
  const needsAnswers = !state.member.interest;
  return h('div', { class: 'stack-lg' },
    h('div', { class: 'hello' }, h('h1', {}, `Hello, ${me?.name ?? 'there'}`), h('p', { class: 'lead' }, 'Our main job right now: settle the five cases, decide what each station shows, and check the map between them.')),
    needsAnswers ? h('div', { class: 'banner' }, h('p', {}, 'Tell us if you can join and which Saturdays work for you.'), h('button', { type: 'button', class: 'btn small primary', onClick: () => openAnswersDialog(state) }, 'Answer now')) : null,
    h('div', { class: 'home-grid' },
      section('The five cases', h('ul', { class: 'rows', role: 'list' }, caseRows(state, map))),
      section('The five stations', h('ul', { class: 'rows', role: 'list' }, stationRows(state))),
      mapSection(map),
      datesSection(state)));
}
