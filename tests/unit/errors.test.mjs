// Library errors become short sentences a person can act on.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { friendly, AppError } from '../../src/lib/errors.js';

/** What the sign-in library throws when the browser will not let the page keep anything (site data blocked). */
const storageBlocked = (inner) => Object.assign(new Error(`Firebase: An internal AuthError has occurred: ${inner} (auth/internal-error).`), { code: 'auth/internal-error' });

describe('friendly messages', () => {
  it('keeps the words of an error the page wrote itself', () => {
    assert.equal(friendly(new AppError('Please type the team word.', 'gate/empty')), 'Please type the team word.');
  });

  it('tells a person whose browser blocks site data what to do about it', () => {
    for (const inner of ['Access is denied for this document.', 'The operation is insecure.', 'The quota has been exceeded.']) {
      const message = friendly(storageBlocked(inner));
      assert.match(message, /blocking/i, inner);
      assert.match(message, /site data|cookies/i, inner);
      assert.doesNotMatch(message, /Something went wrong/, inner);
    }
  });

  it('recognises a security error by its name too', () => {
    assert.match(friendly(new DOMException('x', 'SecurityError')), /blocking/i);
  });

  it('does not blame the browser for other internal errors', () => {
    assert.equal(friendly(storageBlocked('Something else broke.')), 'Something went wrong. Please try again.');
  });

  it('still explains the common cases', () => {
    assert.match(friendly({ code: 'auth/network-request-failed' }), /reach the server/);
    assert.match(friendly({ code: 'auth/invalid-credential' }), /code did not work/);
    assert.equal(friendly(undefined), 'Something went wrong. Please try again.');
  });
});
