// A short thread of notes under a case, a station or a map square.
import { h, timeAgo } from '../lib/dom.js';
import { isPlanner, nameOf } from '../lib/store.js';
import { addNote, deleteNote } from '../lib/actions.js';
import { friendly } from '../lib/errors.js';
import { cleanText } from '../lib/validate.js';
import { errorBox, runTask } from './components.js';

// Text typed but not yet sent survives a redraw. It belongs to one person, so it never shows for the next one on the same computer.
const drafts = new Map();
const dateOf = (note) => note.createdAt?.toDate?.() ?? new Date();

export function notesSection(state, ref, { heading = 'Notes' } = {}) {
  const mine = state.member.personId;
  const draftKey = `${state.member.uid}:${ref}`;
  const errors = errorBox();
  const notes = state.notes.filter((n) => n.ref === ref).sort((a, b) => dateOf(a) - dateOf(b));
  const removeNote = (note) => { if (confirm('Delete this note?')) deleteNote(note.id).catch((err) => errors.show(friendly(err))); };
  const list = h('ul', { class: 'notes', role: 'list' }, notes.map((n) => {
    const canDelete = n.authorId === mine || isPlanner(state);
    const remove = canDelete ? h('button', { type: 'button', class: 'linkish small', onClick: () => removeNote(n) }, 'Delete') : null;
    return h('li', { class: 'note' }, h('p', { class: 'note-head' }, h('strong', {}, nameOf(state, n.authorId)), h('span', { class: 'muted small' }, ` ${timeAgo(dateOf(n))}`), remove),
      h('p', { class: 'note-text' }, n.text));
  }));
  const box = h('textarea', { rows: 3, maxlength: 2000, 'aria-label': 'Write a note', placeholder: 'Write a note for the team…', value: drafts.get(draftKey) ?? '' });
  const send = h('button', { type: 'button', class: 'btn primary small', disabled: !box.value.trim() }, 'Add note');
  box.addEventListener('input', () => { drafts.set(draftKey, box.value); send.disabled = !box.value.trim(); });
  let sending = false;
  const submit = async () => {
    const text = cleanText(box.value);
    if (!text || sending) return;
    sending = true;
    // The note appears in the thread as soon as it is saved on this computer, which redraws the page. So the box is emptied first.
    drafts.delete(draftKey);
    box.value = '';
    await runTask(send, errors, async () => {
      try { await addNote(ref, text, mine); } catch (err) { drafts.set(draftKey, text); box.value = text; throw err; }
    }, 'Adding…');
    sending = false;
  };
  send.addEventListener('click', submit);
  box.addEventListener('keydown', (event) => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') submit(); });
  return h('section', { class: 'block' }, h('h2', {}, heading), notes.length ? list : h('p', { class: 'muted' }, 'No notes yet.'), box, errors.el, h('div', { class: 'row end' }, send));
}
