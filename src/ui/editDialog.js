// One form builder for every edit: cases, stations, map squares. Saves only what changed and handles "someone saved first".
import { h } from '../lib/dom.js';
import { ConflictError } from '../lib/actions.js';
import { getState, nameOf } from '../lib/store.js';
import { AppError } from '../lib/errors.js';
import { stripInvisible, cleanText } from '../lib/validate.js';
import { LIST_MAX } from '../lib/constants.js';
import { field, selectField, errorBox, runTask } from './components.js';
import { openDialog } from './dialog.js';

const toLines = (list) => (Array.isArray(list) ? list.join('\n') : '');
function fromLines(text) {
  const lines = stripInvisible(text).split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length > LIST_MAX) throw new AppError(`Please keep this list to ${LIST_MAX} lines or fewer.`);
  return lines;
}

function buildField(spec, doc) {
  const raw = doc[spec.key];
  if (spec.type === 'select') {
    const f = selectField({ label: spec.label, options: spec.options.map((o) => o.label), value: spec.options.find((o) => o.value === raw)?.label ?? '', placeholder: spec.placeholder ?? 'Choose…', help: spec.help });
    return { el: f.el, read: () => spec.options.find((o) => o.label === f.input.value)?.value ?? raw };
  }
  const isLines = spec.type === 'lines';
  const multi = isLines || spec.type === 'textarea';
  const f = field({ label: spec.label, help: spec.help, type: multi ? 'textarea' : 'text', value: isLines ? toLines(raw) : (raw ?? ''), capitalize: 'sentences', maxLength: spec.maxLength, rows: spec.rows });
  return { el: f.el, read: () => (isLines ? fromLines(f.input.value) : cleanText(f.input.value)) };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * spec: { title, subtitle, doc, fields:[{key,label,type,help,options,maxLength,rows}], save(patch, {baseRev}) }
 */
export function editDialog({ title, subtitle, doc, fields, save }) {
  const built = fields.map((spec) => ({ spec, ...buildField(spec, doc) }));
  const errors = errorBox();
  const notice = h('div', { class: 'conflict', role: 'status', hidden: true });
  const saveBtn = h('button', { type: 'submit', class: 'btn primary' }, 'Save');
  const cancelBtn = h('button', { type: 'button', class: 'btn ghost' }, 'Cancel');
  const form = h('form', { class: 'stack', novalidate: true }, built.map((b) => b.el), notice, errors.el, h('div', { class: 'row end' }, cancelBtn, saveBtn));
  const dlg = openDialog({ title, subtitle, content: form, wide: true });
  cancelBtn.addEventListener('click', dlg.close);

  const changes = () => Object.fromEntries(built.map((b) => [b.spec.key, b.read()]).filter(([key, value]) => !same(value, doc[key])));

  const trySave = async (baseRev) => {
    const patch = changes();
    if (Object.keys(patch).length === 0) { dlg.close(); return; }
    try {
      await save(patch, { baseRev });
      dlg.close();
    } catch (err) {
      if (!(err instanceof ConflictError)) throw err;
      const who = nameOf(getState(), err.current.updatedBy);
      const anyway = h('button', { type: 'button', class: 'btn small' }, 'Save mine anyway');
      anyway.addEventListener('click', () => runTask(anyway, errors, () => trySave(err.current.rev), 'Saving…'));
      notice.hidden = false;
      notice.replaceChildren(h('p', {}, `${who} saved changes to this while you were editing. Your version is still here.`), anyway);
      saveBtn.hidden = true;
    }
  };
  form.addEventListener('submit', (event) => { event.preventDefault(); runTask(saveBtn, errors, () => trySave(doc.rev)); });
  return dlg;
}
