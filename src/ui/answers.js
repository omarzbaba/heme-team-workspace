// The first-time questions, also used later from "My page".
import { h } from '../lib/dom.js';
import { ANSWERS, DATE_KEYS } from '../lib/constants.js';
import { formatLongDate } from '../lib/dates.js';
import { nextId } from './components.js';

export function segmented({ legend, value = '', hint }) {
  const name = nextId('seg');
  const inputs = ANSWERS.map((a) => h('input', { type: 'radio', name, value: a.value, id: `${name}-${a.value}`, checked: a.value === value }));
  const el = h('fieldset', { class: 'seg-field' }, h('legend', {}, legend), hint ? h('p', { class: 'help' }, hint) : null,
    h('div', { class: 'seg' }, ANSWERS.map((a, i) => h('label', { for: `${name}-${a.value}` }, inputs[i], h('span', {}, a.label)))));
  return { el, get: () => inputs.find((i) => i.checked)?.value ?? '' };
}

export const dateLegend = (spec, event) => {
  const iso = event?.[spec.eventField];
  return iso ? `${spec.tag}: ${formatLongDate(iso)}` : `${spec.tag}`;
};

export const dateControls = (event, availability = {}) =>
  DATE_KEYS.map((spec) => ({ spec, ctl: segmented({ legend: dateLegend(spec, event), value: availability[spec.key] ?? '', hint: undefined }) }));

/** Only answered dates are sent; the rules accept a map with either or both keys. */
export const readAvailability = (controls) =>
  Object.fromEntries(controls.map(({ spec, ctl }) => [spec.key, ctl.get()]).filter(([, value]) => value));

export const ANSWER_LABEL = Object.fromEntries(ANSWERS.map((a) => [a.value, a.label]));
