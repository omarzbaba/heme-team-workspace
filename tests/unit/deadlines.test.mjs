import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { deadlinesFor, nextDeadline } from '../../src/lib/deadlines.js';

const plan = {
  event: { workingDate: '2027-04-10' },
  gates: { items: [{ name: 'Cases settled', offset: -60 }, { name: 'Handouts printed', offset: -7 }, { name: 'Slides done', offset: -30 }] },
};

describe('deadlines', () => {
  it('puts a calendar date on every gate, counted from the leading date, in the stored order', () => {
    const list = deadlinesFor(plan);
    assert.deepEqual(list.map((d) => [d.name, d.due]), [['Cases settled', '2027-02-09'], ['Handouts printed', '2027-04-03'], ['Slides done', '2027-03-11']]);
  });

  it('gives an empty list until the plan has a leading date and gates', () => {
    assert.deepEqual(deadlinesFor({}), []);
    assert.deepEqual(deadlinesFor({ event: {} , gates: plan.gates }), []);
    assert.deepEqual(deadlinesFor({ event: plan.event }), []);
    assert.deepEqual(deadlinesFor(undefined), []);
  });

  it('does not change the plan it was given', () => {
    const before = JSON.stringify(plan);
    deadlinesFor(plan);
    assert.equal(JSON.stringify(plan), before);
  });

  it('picks the earliest deadline that is today or later, and returns the same object that is in the list', () => {
    const list = deadlinesFor(plan);
    assert.equal(nextDeadline(list, '2027-03-01'), list[2]);
    assert.equal(nextDeadline(list, '2027-03-11'), list[2]);
    assert.equal(nextDeadline(list, '2027-03-12'), list[1]);
    assert.equal(nextDeadline(list, '2026-12-03'), list[0]);
  });

  it('returns null when every deadline has passed or there are none', () => {
    assert.equal(nextDeadline(deadlinesFor(plan), '2027-04-04'), null);
    assert.equal(nextDeadline([], '2027-01-01'), null);
  });
});
