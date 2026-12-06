import { h } from '../lib/dom.js';
import { getState, myEntry } from '../lib/store.js';
import { saveAnswers, saveOwnEntry } from '../lib/actions.js';
import { changeAccessCode, signOutNow } from '../lib/session.js';
import { checkCode, checkName, cleanText, normalizeCode, CODE_MIN, NAME_MAX } from '../lib/validate.js';
import { AppError } from '../lib/errors.js';
import { field, passwordField, roleField, errorBox, runTask } from './components.js';
import { openDialog } from './dialog.js';
import { openTour } from './tour.js';
import { segmented, dateControls, readAvailability, ANSWER_LABEL, dateLegend } from './answers.js';
import { DATE_KEYS, COMMENT_MAX } from '../lib/constants.js';
import { section } from './shared.js';

export function openAnswersDialog(state) {
  const m = state.member;
  const event = state.plan.event;
  const interest = segmented({ legend: 'Are you interested in helping with the workshop?', value: m.interest ?? '' });
  const controls = dateControls(event, m.availability ?? {});
  const comment = field({ label: 'Anything we should know? (optional)', type: 'textarea', rows: 3, maxLength: COMMENT_MAX, value: m.comment ?? '', capitalize: 'sentences' });
  const errors = errorBox();
  const save = h('button', { type: 'submit', class: 'btn primary' }, 'Save');
  const cancel = h('button', { type: 'button', class: 'btn ghost' }, 'Cancel');
  const form = h('form', { class: 'stack', novalidate: true }, interest.el, controls.map((c) => c.ctl.el), comment.el, errors.el, h('div', { class: 'row end' }, cancel, save));
  const dlg = openDialog({ title: 'My answers', content: form });
  cancel.addEventListener('click', dlg.close);
  form.addEventListener('submit', (event2) => {
    event2.preventDefault();
    if (!interest.get()) { errors.show('Please choose Yes, Maybe or No for the first question.'); return; }
    runTask(save, errors, async () => {
      await saveAnswers(m.uid, { interest: interest.get(), availability: readAvailability(controls), comment: cleanText(comment.input.value) });
      dlg.close();
    }, 'Saving…');
  });
}

function openEntryDialog(state) {
  const me = myEntry(state);
  const name = field({ label: 'Your name', value: me.name, capitalize: 'words', maxLength: NAME_MAX });
  const role = roleField(me.role);
  const errors = errorBox();
  const save = h('button', { type: 'submit', class: 'btn primary' }, 'Save');
  const form = h('form', { class: 'stack', novalidate: true }, name.el, role.el, errors.el, h('div', { class: 'row end' }, save));
  const dlg = openDialog({ title: 'My name and role', content: form });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    runTask(save, errors, async () => {
      const checked = checkName(name.input.value);
      if (!checked.ok) throw new AppError(checked.message);
      if (!role.input.value) throw new AppError('Please choose your role.');
      await saveOwnEntry(me.id, { name: checked.value, role: role.input.value });
      dlg.close();
    }, 'Saving…');
  });
}

function openCodeDialog(ownName) {
  const current = passwordField({ label: 'Your current access code' });
  const next = passwordField({ label: 'New access code', help: `${CODE_MIN} or more letters or numbers. Two or three words and a number work well.` });
  const again = passwordField({ label: 'Type the new code again' });
  const errors = errorBox();
  const done = h('p', { class: 'ok', role: 'status' });
  const save = h('button', { type: 'submit', class: 'btn primary' }, 'Change my code');
  const form = h('form', { class: 'stack', novalidate: true }, current.el, next.el, again.el, errors.el, done, h('div', { class: 'row end' }, save));
  openDialog({ title: 'Change my access code', content: form });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    runTask(save, errors, async () => {
      const verdict = checkCode(next.input.value, { avoid: [ownName] });
      if (!verdict.ok) throw new AppError(verdict.message);
      if (normalizeCode(next.input.value) !== normalizeCode(again.input.value)) throw new AppError('The two new codes do not match.');
      await changeAccessCode({ current: current.input.value, next: next.input.value });
      form.reset();
      done.textContent = 'Your access code was changed.';
    }, 'Changing…');
  });
}

/** One line of My page: what it is, what it says now, and the button that changes it. */
const setting = (title, body, action) => h('li', { class: 'setting' }, h('div', { class: 'grow' }, h('h2', {}, title), body), action);
const changeButton = (label, onClick) => h('button', { type: 'button', class: 'btn small', onClick }, label);

export function meView(state) {
  const me = myEntry(state);
  const m = state.member;
  const event = state.plan.event;
  const answers = m.interest
    ? h('ul', { class: 'bullets' },
      h('li', {}, `Interested: ${ANSWER_LABEL[m.interest] ?? m.interest}`),
      DATE_KEYS.filter((d) => m.availability?.[d.key]).map((d) => h('li', {}, `${dateLegend(d, event)}: ${ANSWER_LABEL[m.availability[d.key]]}`)),
      m.comment ? h('li', {}, `Note: ${m.comment}`) : null)
    : h('p', { class: 'muted' }, 'You have not answered yet.');
  return h('div', { class: 'stack-lg' }, h('h1', {}, 'My page'),
    section('', h('ul', { class: 'settings', role: 'list' },
      setting('My name and role', h('p', {}, h('strong', {}, me?.name ?? ''), me?.role ? ` · ${me.role}` : ''), changeButton('Change my name and role', () => openEntryDialog(getState()))),
      setting('My answers', answers, changeButton('Change my answers', () => openAnswersDialog(getState()))),
      setting('My access code', h('p', { class: 'muted' }, 'Choose a new one any time. If you forget it, ask a planner to reset it.'), changeButton('Change my access code', () => openCodeDialog(me?.name ?? ''))),
      setting('Walkthrough', h('p', { class: 'muted' }, 'A short look around the workspace.'), changeButton('Show the walkthrough again', () => openTour({ markDone: false }))))),
    h('div', { class: 'signout stack' },
      h('button', { type: 'button', class: 'btn', onClick: () => signOutNow().catch(console.error) }, 'Sign out'),
      h('p', { class: 'muted small' }, 'Signing out also forgets the team word on this computer, so the next person has to type it.')));
}
