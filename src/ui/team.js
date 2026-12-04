// The Team page. Everyone sees the names. Planners also see who can join, and can look after the list.
import { h } from '../lib/dom.js';
import { getState, isPlanner } from '../lib/store.js';
import { teamRows, splitHidden, summarize } from '../lib/teamModel.js';
import { newPersonId, checkName, findSimilarName, NAME_MAX } from '../lib/validate.js';
import { addRosterName, resetCode, setPlanner, setHidden, updateRosterEntry, removeEntry } from '../lib/actions.js';
import { AppError } from '../lib/errors.js';
import { ROLES, DATE_KEYS } from '../lib/constants.js';
import { formatShortDate } from '../lib/dates.js';
import { field, selectField, errorBox, runTask } from './components.js';
import { openDialog } from './dialog.js';
import { section, chip, emptyNote } from './shared.js';
import { ANSWER_LABEL } from './answers.js';

const KIND = { yes: 'good', maybe: 'warn', no: 'quiet' };
const answerChip = (label, value) => chip(`${label}: ${value ? ANSWER_LABEL[value] : 'No answer'}`, value ? KIND[value] : 'quiet');

export function teamView(state) {
  const planner = isPlanner(state);
  const rows = teamRows(state.roster, planner ? state.members : []);
  const { shown, hidden } = splitHidden(rows);
  const self = state.member.personId;
  return h('div', { class: 'stack-lg' },
    h('div', { class: 'detail-head' }, h('div', {}, h('h1', {}, 'The team'), h('p', { class: 'lead' }, planner
      ? 'Everyone on the list, and who can join which Saturday. Only planners can see the answers.'
      : 'Everyone on the hematopathology team who has a place in this workspace.')),
      planner ? h('button', { type: 'button', class: 'btn primary', onClick: () => openAddDialog(getState()) }, 'Add a name') : null),
    planner ? summaryBlock(shown, state.plan.event) : null,
    section(`On the list (${shown.length})`, shown.length ? h('ul', { class: 'people', role: 'list' }, shown.map((r) => personRow(r, state, planner, self))) : emptyNote('No names yet.')),
    planner && hidden.length ? h('details', { class: 'block' }, h('summary', {}, `Hidden names (${hidden.length})`),
      h('ul', { class: 'people', role: 'list' }, hidden.map((r) => personRow(r, state, planner, self)))) : null);
}

function summaryBlock(rows, event) {
  const s = summarize(rows);
  const line = (counts) => `Yes ${counts.yes} · Maybe ${counts.maybe} · No ${counts.no} · No answer ${counts.unanswered}`;
  return section('At a glance',
    h('p', {}, `${s.signedUp} of ${s.total} have signed in.`, s.notYet ? ` ${s.notYet} not yet.` : ''),
    h('dl', { class: 'glance' },
      h('dt', {}, 'Interested in helping'), h('dd', {}, line(s.interest)),
      DATE_KEYS.flatMap((d) => [h('dt', {}, `${d.tag}${event?.[d.eventField] ? `, ${formatShortDate(event[d.eventField])}` : ''}`), h('dd', {}, line(s.dates[d.key]))])));
}

function personRow({ entry, member }, state, planner, self) {
  const head = h('div', { class: 'who' },
    h('strong', {}, entry.name), entry.role ? h('span', { class: 'muted' }, ` · ${entry.role}`) : null, ' ',
    entry.planner ? chip('Planner', 'key') : null, entry.hidden ? chip('Hidden', 'quiet') : null,
    entry.claimed ? null : chip('Not signed in yet', 'quiet'));
  const details = planner && member ? h('div', { class: 'answers' },
    member.interest ? answerChip('Interested', member.interest) : chip('Has not answered yet', 'quiet'),
    DATE_KEYS.map((d) => answerChip(d.tag, member.availability?.[d.key])),
    member.comment ? h('p', { class: 'muted small' }, `"${member.comment}"`) : null) : null;
  const manage = planner ? h('button', { type: 'button', class: 'btn small ghost', 'aria-label': `Manage ${entry.name}`, onClick: () => openManageDialog(entry, entry.id === self) }, 'Manage') : null;
  return h('li', { class: 'person' }, h('div', { class: 'grow' }, head, details), manage);
}

function openAddDialog(state) {
  const name = field({ label: 'Name', capitalize: 'words', maxLength: NAME_MAX, placeholder: 'For example, Dr. Lee' });
  const role = selectField({ label: 'Role (optional)', options: ROLES, placeholder: 'They can choose it later' });
  const errors = errorBox();
  const save = h('button', { type: 'submit', class: 'btn primary' }, 'Add to the list');
  const form = h('form', { class: 'stack', novalidate: true }, name.el, role.el, errors.el, h('div', { class: 'row end' }, save));
  const dlg = openDialog({ title: 'Add a name', subtitle: 'They will find it in the list and make their own access code.', content: form });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    runTask(save, errors, async () => {
      const checked = checkName(name.input.value);
      if (!checked.ok) throw new AppError(checked.message);
      const twin = findSimilarName(checked.value, state.roster);
      if (twin) throw new AppError(`${twin.name} is already on the list.`);
      await addRosterName(newPersonId(), checked.value, role.input.value);
      dlg.close();
    }, 'Adding…');
  });
  queueMicrotask(() => name.input.focus());
}

function openManageDialog(entry, isSelf) {
  const name = field({ label: 'Name', value: entry.name, capitalize: 'words', maxLength: NAME_MAX });
  const role = selectField({ label: 'Role', options: ROLES, value: entry.role ?? '', placeholder: 'No role yet' });
  const errors = errorBox();
  const save = h('button', { type: 'submit', class: 'btn primary' }, 'Save name and role');
  const form = h('form', { class: 'stack', novalidate: true }, name.el, role.el, errors.el, h('div', { class: 'row' }, save));
  const dlg = openDialog({ title: entry.name, subtitle: entry.claimed ? 'Signed in at least once.' : 'Has not signed in yet.', content: h('div', { class: 'stack' }, form, h('hr'), actionList(entry, isSelf, () => dlg.close(), errors)) });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    runTask(save, errors, async () => {
      const checked = checkName(name.input.value);
      if (!checked.ok) throw new AppError(checked.message);
      await updateRosterEntry(entry, { name: checked.value, role: role.input.value });
      dlg.close();
    }, 'Saving…');
  });
}

function actionList(entry, isSelf, close, errors) {
  const act = (label, task, { confirmText, danger = false } = {}) => {
    const btn = h('button', { type: 'button', class: `btn small ${danger ? 'danger' : 'ghost'}` }, label);
    btn.addEventListener('click', () => {
      if (confirmText && !confirm(confirmText)) return;
      runTask(btn, errors, async () => { await task(); close(); });
    });
    return btn;
  };
  const items = [];
  if (entry.claimed && !isSelf) {
    items.push(act('Reset access code', () => resetCode(entry), {
      confirmText: `Reset the access code for ${entry.name}? They will pick their name again and make a new one.${entry.planner ? ' They will need to be made a planner again afterward.' : ''}`,
    }));
    if (entry.uid) items.push(act(entry.planner ? 'Remove planner status' : 'Make a planner', () => setPlanner(entry, !entry.planner)));
  }
  if (!entry.claimed && !isSelf) {
    items.push(act('Reset sign-up', () => resetCode(entry), {
      confirmText: `Reset the sign-up for ${entry.name}? Use this if they could not finish making their access code. They will pick their name again and make a new one.`,
    }));
    items.push(h('p', { class: 'muted small' }, 'A name can be made a planner once the person has signed in.'));
  }
  // Hiding your own name would leave you unable to pick it when you sign in again.
  if (!isSelf) items.push(act(entry.hidden ? 'Show in the list' : 'Hide from the list', () => setHidden(entry, !entry.hidden)));
  if (!isSelf) items.push(act('Remove from the list', () => removeEntry(entry), { danger: true, confirmText: `Remove ${entry.name} from the list? Their sign-in is cleared and any note they wrote stays.` }));
  return h('div', { class: 'row wrap' }, items);
}
