// The first time someone signs in: interested? which Saturdays? Then the walkthrough opens on the home page.
import { h, mount } from '../lib/dom.js';
import { finishFirstRun, declineFirstRun } from '../lib/actions.js';
import { getState } from '../lib/store.js';
import { COMMENT_MAX } from '../lib/constants.js';
import { cleanText } from '../lib/validate.js';
import { field, errorBox, runTask, brand } from './components.js';
import { dateControls, readAvailability } from './answers.js';

const CHOICES = [
  { value: 'yes', title: 'Yes, count me in', text: 'I would like to help with the workshop.' },
  { value: 'maybe', title: 'Maybe', text: 'I would like to know more first.' },
  { value: 'no', title: 'Not this time', text: 'I will still look around the workspace.' },
];

export function renderFirstRun(state) {
  const root = h('main', { class: 'access-card' });
  const uid = state.member.uid;
  const greeting = `Welcome, ${state.roster.find((r) => r.id === state.member.personId)?.name ?? 'and thank you for joining'}`;
  let interest = '';

  const progress = (n) => h('p', { class: 'help' }, `Step ${n} of 2`);

  const stepInterest = () => {
    const errors = errorBox();
    const buttons = CHOICES.map((c) => h('button', { type: 'button', class: 'choice', onClick: async (event) => {
      interest = c.value;
      if (c.value !== 'no') { stepDates(); return; }
      await runTask(event.currentTarget, errors, () => declineFirstRun(uid));
    } }, h('strong', {}, c.title), h('span', {}, c.text)));
    mount(root, brand(), progress(1), h('h1', {}, greeting), h('p', { class: 'lead' }, 'Are you interested in joining us for the hematopathology workshop for medical students?'), h('div', { class: 'choices' }, buttons), errors.el);
  };

  const stepDates = () => {
    const event = getState().plan.event;
    const controls = dateControls(event);
    const comment = field({ label: 'Anything we should know? (optional)', type: 'textarea', rows: 3, maxLength: COMMENT_MAX, capitalize: 'sentences' });
    const errors = errorBox();
    const go = h('button', { type: 'submit', class: 'btn primary' }, 'Continue');
    const back = h('button', { type: 'button', class: 'linkish back', onClick: stepInterest }, '← Back');
    const form = h('form', { class: 'stack', novalidate: true }, controls.map((c) => c.ctl.el), comment.el, errors.el, go);
    form.addEventListener('submit', (submitEvent) => {
      submitEvent.preventDefault();
      const availability = readAvailability(controls);
      if (Object.keys(availability).length < controls.length) { errors.show('Please answer for both Saturdays. "Maybe" is fine.'); return; }
      const note = cleanText(comment.input.value);
      runTask(go, errors, () => finishFirstRun(uid, { interest, availability, comment: note }), 'Saving…');
    });
    mount(root, brand(), back, progress(2), h('h1', {}, 'Which Saturdays could you do?'),
      h('p', { class: 'lead' }, `The day runs ${event?.hours ?? 'from morning to early afternoon'}. We have a leading date and a backup. Tell us about both.`), form);
  };

  stepInterest();
  return root;
}
