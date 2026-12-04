// The team word as it arrives in an invitation link, and the list of sign-ups this browser has begun. Pure logic, no browser needed.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeWord, hasJoinWord, wordFromHash } from '../../src/lib/teamWord.js';
import { STARTED_MAX, parseStarted, withStarted, withoutStarted } from '../../src/lib/startedSignUps.js';

describe('the team word', () => {
  it('ignores capitals and spaces around it', () => {
    assert.equal(normalizeWord('  Blue Heron '), 'blue heron');
    assert.equal(normalizeWord(null), '');
  });

  it('is read from the address of an invitation link', () => {
    assert.equal(wordFromHash('#join=Blue-Heron'), 'blue-heron');
    assert.equal(wordFromHash('#join=blue%20heron'), 'blue heron');
    assert.equal(wordFromHash('#x=1&join=word'), 'word');
    assert.equal(wordFromHash('#join=word&x=1'), 'word');
  });

  it('is not found in an ordinary page address, an empty one or a damaged one', () => {
    assert.equal(wordFromHash(''), '');
    assert.equal(wordFromHash('#/cases/1'), '');
    assert.equal(wordFromHash('#join='), '');
    assert.equal(wordFromHash('#join=%E0%A4%A'), '');
    assert.equal(wordFromHash('#rejoin=word'), '');
  });

  it('is recognised in an address even when it is damaged, so that it still leaves the address bar', () => {
    assert.equal(hasJoinWord('#join=word'), true);
    assert.equal(hasJoinWord('#join=%E0%A4%A'), true);
    assert.equal(hasJoinWord('#/cases/1'), false);
    assert.equal(hasJoinWord('#rejoin=word'), false);
    assert.equal(hasJoinWord(''), false);
  });
});

describe('sign-ups begun in this browser', () => {
  it('reads what was stored, and treats anything damaged as nothing', () => {
    assert.deepEqual(parseStarted('["a@x","b@x"]'), ['a@x', 'b@x']);
    assert.deepEqual(parseStarted('["a@x",7,null,{"x":1}]'), ['a@x']);
    for (const bad of ['', 'not json', '{"a":1}', '7', null, undefined]) assert.deepEqual(parseStarted(bad), []);
  });

  it('adds an address once, as the newest, without changing the list it was given', () => {
    const before = ['a@x', 'b@x'];
    assert.deepEqual(withStarted(before, 'a@x'), ['b@x', 'a@x']);
    assert.deepEqual(withStarted(before, 'c@x'), ['a@x', 'b@x', 'c@x']);
    assert.deepEqual(before, ['a@x', 'b@x']);
  });

  it('keeps only the newest few, so a shared computer does not collect them forever', () => {
    let list = [];
    for (let i = 0; i < STARTED_MAX + 5; i += 1) list = withStarted(list, `p${i}@x`);
    assert.equal(list.length, STARTED_MAX);
    assert.equal(list.at(-1), `p${STARTED_MAX + 4}@x`);
    assert.equal(list.includes('p0@x'), false);
  });

  it('forgets one address and leaves the others', () => {
    const before = ['a@x', 'b@x'];
    assert.deepEqual(withoutStarted(before, 'a@x'), ['b@x']);
    assert.deepEqual(withoutStarted(before, 'zzz@x'), ['a@x', 'b@x']);
    assert.deepEqual(before, ['a@x', 'b@x']);
  });
});
