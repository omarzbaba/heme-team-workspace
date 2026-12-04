import { h } from '../lib/dom.js';
import { formatLongDate, formatShortDate, dueStatus, todayIso } from '../lib/dates.js';
import { deadlinesFor, nextDeadline } from '../lib/deadlines.js';
import { section, chip, emptyNote } from './shared.js';

const STATUS_LABEL = { overdue: 'Past due', week: 'This week', soon: 'Within a month', later: 'Later' };

export function planView(state) {
  const { event, schedule, objectives } = state.plan;
  if (!event) return h('div', { class: 'stack-lg' }, h('h1', {}, 'The plan'), emptyNote('The plan has not been added yet.'));
  const today = todayIso();
  const due = deadlinesFor(state.plan);
  const next = nextDeadline(due, today);

  return h('div', { class: 'stack-lg' }, h('h1', {}, 'The plan'),
    h('p', { class: 'lead' }, 'Dates, the shape of the day and the deadlines. This page is read only. Planners keep it current.'),
    section('The date',
      h('div', { class: 'datebox' },
        h('p', {}, chip('Leading date', 'key'), ` ${formatLongDate(event.workingDate)}`),
        event.backupDate ? h('p', {}, chip('Backup date'), ` ${formatLongDate(event.backupDate)}`) : null,
        event.hours ? h('p', { class: 'muted' }, `Hours: ${event.hours}`) : null,
        h('p', { class: 'muted small' }, 'Both dates are tentative until the faculty and exam calendars are checked. Every deadline below moves with the leading date.'))),
    section('The day', schedule?.items?.length ? h('ol', { class: 'timeline' }, schedule.items.map((r) =>
      h('li', {}, h('span', { class: 'time' }, r.t), h('div', {}, h('strong', {}, r.name), r.detail ? h('p', {}, r.detail) : null,
        h('p', { class: 'muted small' }, [r.where, r.lead].filter(Boolean).join(' · ')))))) : emptyNote('Not added yet.')),
    section('Deadlines', due.length ? h('ul', { class: 'deadlines', role: 'list' }, due.map((g) => {
      const status = dueStatus(g.due, today);
      return h('li', { class: g === next ? 'next' : '' }, h('span', { class: `due ${status}` }, formatShortDate(g.due)),
        h('div', {}, h('strong', {}, g.name), g === next ? ' ' : null, g === next ? chip('Next', 'key') : null, h('p', { class: 'muted' }, g.note)),
        h('span', { class: 'muted small' }, STATUS_LABEL[status]));
    })) : emptyNote('Not added yet.')),
    section('What students will be able to do', objectives?.items?.length ? h('ul', { class: 'objectives', role: 'list' }, objectives.items.map((o) =>
      h('li', {}, h('strong', {}, o.verb), ` ${o.text}`, o.station ? h('span', { class: 'muted small' }, ` (${o.station})`) : null))) : emptyNote('Not added yet.')));
}
