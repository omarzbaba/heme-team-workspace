import { h } from '../lib/dom.js';
import { nextId } from './components.js';

/** True when a click landed outside the window itself (on the dimmed area), not on its own padding or margin. */
function clickedOutside(dlg, event) {
  if (event.target !== dlg) return false;
  const box = dlg.getBoundingClientRect();
  return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
}

/** A modal window built on the browser's own <dialog>, so focus handling and Escape work natively. */
export function openDialog({ title, subtitle, content, wide = false }) {
  const titleId = nextId('dlg');
  const dlg = h('dialog', { class: `dlg${wide ? ' wide' : ''}`, 'aria-labelledby': titleId });
  const close = () => { if (dlg.open) dlg.close(); };
  dlg.append(
    h('div', { class: 'dlg-head' },
      h('div', {}, h('h2', { id: titleId }, title), subtitle ? h('p', { class: 'muted small' }, subtitle) : null),
      h('button', { type: 'button', class: 'linkish', onClick: close }, 'Close')),
    content,
  );
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', (event) => { if (clickedOutside(dlg, event)) close(); });
  document.body.append(dlg);
  dlg.showModal();
  dlg.querySelector('input, textarea, select')?.focus(); // start in the first field, not on "Close"
  return { close, el: dlg };
}
