// Shown to someone who is signed in but has no member record (for example after a planner reset their code).
import { h } from '../lib/dom.js';
import { card, errorBox, runTask } from './components.js';
import { retryPendingClaim, signOutNow } from '../lib/session.js';
import { AppError } from '../lib/errors.js';

export function renderOrphan() {
  const errors = errorBox();
  const out = h('button', { type: 'button', class: 'btn primary', onClick: () => signOutNow() }, 'Sign out and start again');
  const retry = h('button', { type: 'button', class: 'btn ghost' }, 'Try again');
  retry.addEventListener('click', () => runTask(retry, errors, async () => {
    if (!(await retryPendingClaim())) throw new AppError('That did not work. Please sign out and start again.', 'join/retry-failed');
  }));
  return card(
    h('h1', {}, 'Your access needs attention'),
    h('p', { class: 'lead' }, 'You are signed in, but this name is not linked to your sign-in. This can happen after a planner resets a code, or if setting up was interrupted.'),
    h('p', {}, 'Sign out and pick your name again. If setting up was interrupted, type the same access code you made before. If a planner reset your code, make a new one. If it keeps happening, ask a planner.'),
    errors.el, out, retry,
  );
}
