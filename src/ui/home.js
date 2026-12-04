import { h } from '../lib/dom.js';
import { myEntry } from '../lib/store.js';
import { hrefFor } from '../lib/router.js';
import { buildMap } from '../lib/mapModel.js';
import { formatLongDate, formatShortDate, todayIso } from '../lib/dates.js';
import { deadlinesFor, nextDeadline } from '../lib/deadlines.js';
import { byNumber, caseBadge, stationBadge, section, chip } from './shared.js';
import { openAnswersDialog } from './me.js';

export function homeView(state) {
  const me = myEntry(state);
  const map = buildMap(state.cases, state.stations, state.cells);
  const event = state.plan.event;
  const next = nextDeadline(deadlinesFor(state.plan), todayIso());
  const needsAnswers = !state.member.interest;

  const caseTiles = [...state.cases].sort(byNumber).map((c) => {
    const row = map.rows.find((r) => r.case.n === c.n);
    const ready = row ? row.cells.filter((x) => x.filled).length : 0;
    return h('a', { class: 'tile', href: hrefFor('cases', c.n) }, caseBadge(c.n),
      h('div', {}, h('strong', {}, c.dx), h('p', { class: 'muted small' }, [c.who, c.looks].filter(Boolean).join(', ')), h('p', { class: 'small' }, `${ready} of ${map.columns.length} pieces ready`)));
  });
  const stationTiles = [...state.stations].sort(byNumber).map((s) =>
    h('a', { class: 'tile', href: hrefFor('stations', s.n) }, stationBadge(s.n),
      h('div', {}, h('strong', {}, s.name), h('p', { class: 'muted small' }, s.kind), s.lead ? h('p', { class: 'small' }, s.lead) : null)));

  const mini = h('div', { class: 'mini', role: 'img', 'aria-label': `The map: ${map.counts.filled} of ${map.counts.total} squares filled` },
    map.rows.map((r) => h('div', { class: 'mini-row' }, r.cells.map((x) => h('i', { class: `${x.filled ? 'on' : ''}${x.isKey ? ' key' : ''}` })))));

  return h('div', { class: 'stack-lg' },
    h('div', { class: 'hello' }, h('h1', {}, `Hello, ${me?.name ?? 'there'}`), h('p', { class: 'lead' }, 'Our main job right now: settle the five cases, decide what each station shows, and check the map between them.')),
    needsAnswers ? h('div', { class: 'banner' }, h('p', {}, 'Tell us if you can join and which Saturdays work for you.'), h('button', { type: 'button', class: 'btn small primary', onClick: () => openAnswersDialog(state) }, 'Answer now')) : null,
    section('The five cases', h('div', { class: 'grid' }, caseTiles), h('p', {}, h('a', { href: hrefFor('cases') }, 'Open all cases'))),
    section('The five stations', h('div', { class: 'grid' }, stationTiles), h('p', {}, h('a', { href: hrefFor('stations') }, 'Open all stations'))),
    section('The map between them', h('div', { class: 'map-card' }, mini, h('div', {}, h('p', {}, h('strong', {}, `${map.counts.filled} of ${map.counts.total}`), ' squares have a piece written.'),
      map.counts.gaps ? h('p', { class: 'muted small' }, `${map.counts.gaps} still empty.`) : h('p', { class: 'muted small' }, 'Every square is filled.'),
      h('a', { class: 'btn small', href: hrefFor('map') }, 'Open the map')))),
    section('Dates and deadlines', event ? h('div', { class: 'datebox' },
      h('p', {}, chip('Leading date', 'key'), ` ${formatLongDate(event.workingDate)}`),
      event.backupDate ? h('p', {}, chip('Backup date'), ` ${formatLongDate(event.backupDate)}`) : null,
      next ? h('p', { class: 'muted' }, `Next deadline: ${next.name}, ${formatShortDate(next.due)}. ${next.note}`) : null,
      h('p', {}, h('a', { href: hrefFor('plan') }, 'Open the plan'))) : h('p', { class: 'muted' }, 'The plan has not been added yet.')));
}
