// Small building blocks shared by the screens.
import { h } from '../lib/dom.js';
import { friendly } from '../lib/errors.js';
import { ROLES, APP_TITLE } from '../lib/constants.js';

let counter = 0;
export const nextId = (prefix = 'f') => `${prefix}${++counter}`;

export function field({ label, help, type = 'text', value = '', autocomplete = 'off', capitalize = 'none', maxLength, placeholder, inputMode, rows }) {
  const id = nextId();
  const isArea = type === 'textarea';
  const input = h(isArea ? 'textarea' : 'input', {
    id, type: isArea ? null : type, value, autocomplete, autocapitalize: capitalize, autocorrect: 'off', spellcheck: capitalize === 'none' ? 'false' : 'true',
    maxlength: maxLength, placeholder, inputmode: inputMode, rows: isArea ? (rows ?? 4) : null, 'aria-describedby': help ? `${id}-help` : null,
  });
  const el = h('div', { class: 'field' }, h('label', { for: id }, label), input, help ? h('p', { class: 'help', id: `${id}-help` }, help) : null);
  return { el, input };
}

export function passwordField({ label, help, autocomplete = 'off' }) {
  const f = field({ label, help, type: 'password', autocomplete });
  const toggle = h('button', { type: 'button', class: 'linkish', 'aria-pressed': 'false' }, 'Show');
  toggle.addEventListener('click', () => {
    const show = f.input.type === 'password';
    f.input.type = show ? 'text' : 'password';
    toggle.textContent = show ? 'Hide' : 'Show';
    toggle.setAttribute('aria-pressed', String(show));
  });
  f.el.querySelector('label').after(toggle);
  f.el.classList.add('has-toggle');
  return f;
}

export function selectField({ label, options, value = '', placeholder = 'Choose…', help }) {
  const id = nextId();
  const select = h('select', { id, 'aria-describedby': help ? `${id}-help` : null }, h('option', { value: '' }, placeholder), options.map((o) => h('option', { value: o, selected: o === value }, o)));
  const el = h('div', { class: 'field' }, h('label', { for: id }, label), select, help ? h('p', { class: 'help', id: `${id}-help` }, help) : null);
  return { el, input: select };
}
export const roleField = (value = '') => selectField({ label: 'Your role', options: ROLES, value, placeholder: 'Choose your role' });

export function checkField({ label, checked = false, help }) {
  const id = nextId();
  const input = h('input', { id, type: 'checkbox', checked });
  return { input, el: h('div', { class: 'check' }, input, h('label', { for: id }, label, help ? h('span', { class: 'help' }, help) : null)) };
}

export function errorBox() {
  const el = h('p', { class: 'error', role: 'alert', hidden: true });
  return { el, show(message) { el.textContent = message; el.hidden = false; }, clear() { el.textContent = ''; el.hidden = true; } };
}

/** Disable a button while a task runs and show any failure in the error box. */
export async function runTask(button, errors, task, workingLabel = 'Working…') {
  const label = button.textContent;
  errors.clear();
  button.disabled = true;
  button.textContent = workingLabel;
  try {
    await task();
  } catch (err) {
    if (err?.name !== 'AppError' && err?.name !== 'ConflictError') console.error(err);
    errors.show(friendly(err));
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
}

/** The name of the app on one line. The organisation part can be hidden on a narrow header, where the page itself says what this is. */
export const brandLine = () => h('p', { class: 'brand-line' },
  h('span', { class: 'brand-org' }, APP_TITLE, h('span', { class: 'brand-dot', 'aria-hidden': 'true' }, ' ·'), ' '), h('strong', {}, 'Team workspace'));

export const brand = () => h('header', { class: 'brand' }, brandLine());

export const card = (...children) => h('main', { class: 'access-card' }, brand(), ...children);

export const loadingCard = (text = 'Opening…') =>
  card(h('div', { class: 'state' }, h('div', { class: 'dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), h('p', {}, text)));

export function backLink(label, onClick) {
  return h('button', { type: 'button', class: 'linkish back', onClick }, `← ${label}`);
}
