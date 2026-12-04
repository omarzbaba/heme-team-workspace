// Browser storage can be switched off on a locked-down computer. The page must carry on without it instead of failing.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readStored, writeStored, removeStored } from '../../src/lib/safeStorage.js';

const memory = () => {
  const data = new Map();
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => { data.set(k, String(v)); }, removeItem: (k) => { data.delete(k); } };
};
/** What a browser does when site data is blocked: even looking at the storage object throws. */
const blocked = () => { throw new DOMException('The operation is insecure.', 'SecurityError'); };
/** A storage that exists but refuses every use (full, or private mode on an old browser). */
const refusing = () => ({ getItem: blocked, setItem: blocked, removeItem: blocked });

describe('safe storage', () => {
  it('writes, reads back and removes a value', () => {
    const store = memory();
    writeStored(() => store, 'a', 'one');
    assert.equal(readStored(() => store, 'a'), 'one');
    removeStored(() => store, 'a');
    assert.equal(readStored(() => store, 'a'), '');
  });

  it('reads a missing value as an empty string', () => {
    assert.equal(readStored(() => memory(), 'nothing'), '');
  });

  it('carries on when the storage object itself cannot be looked at', () => {
    assert.equal(readStored(blocked, 'a'), '');
    assert.doesNotThrow(() => writeStored(blocked, 'a', 'one'));
    assert.doesNotThrow(() => removeStored(blocked, 'a'));
  });

  it('carries on when the storage exists but refuses every use', () => {
    const store = refusing();
    assert.equal(readStored(() => store, 'a'), '');
    assert.doesNotThrow(() => writeStored(() => store, 'a', 'one'));
    assert.doesNotThrow(() => removeStored(() => store, 'a'));
  });
});
