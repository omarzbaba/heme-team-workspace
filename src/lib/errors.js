// Turn library errors into short sentences a person can act on.
export class AppError extends Error {
  constructor(message, code = 'app/error') { super(message); this.name = 'AppError'; this.code = code; }
}

/** True when the sign-in service says the address or the code is wrong (it answers the same way for both). */
export const isBadCredential = (err) => /invalid-credential|wrong-password|user-not-found|invalid-login/.test(String(err?.code ?? ''));

/** The browser refuses to keep anything for the page (site data or cookies blocked, or the storage is full). The sign-in library reports it as an "internal error". */
const isStorageBlocked = (err) => err?.name === 'SecurityError'
  || (String(err?.code ?? '').includes('internal-error') && /access is denied|insecure|quota|storage/i.test(String(err?.message ?? '')));

const STORAGE_BLOCKED_MESSAGE = 'This browser is blocking the site data the workspace needs to keep you signed in. Allow cookies and site data for this page, or use another browser, then reload.';

export function friendly(err) {
  if (err instanceof AppError) return err.message;
  if (isStorageBlocked(err)) return STORAGE_BLOCKED_MESSAGE;
  const code = String(err?.code ?? '');
  if (code.includes('network-request-failed') || code === 'unavailable') return 'We could not reach the server. Check the connection and try again.';
  if (code.includes('too-many-requests')) return 'Too many tries. Wait a few minutes, or ask a planner to reset your code.';
  if (isBadCredential(err)) return 'That code did not work. Check it and try again.';
  if (code.includes('weak-password')) return 'Please choose a longer access code.';
  if (code.includes('requires-recent-login')) return 'For safety, please sign out, sign in again and retry.';
  if (code === 'permission-denied') return 'That was not allowed. If this keeps happening, ask a planner.';
  if (code === 'aborted' || code === 'failed-precondition') return 'Something changed while saving. Please try again.';
  return 'Something went wrong. Please try again.';
}
