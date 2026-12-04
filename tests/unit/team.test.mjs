import { test } from 'node:test';
import assert from 'node:assert/strict';
import { teamRows, summarize, splitHidden } from '../../src/lib/teamModel.js';

const roster = [
  { id: 'riv00001', name: 'Dr. Elena Rivera', role: 'Attending physician', claimed: true, uid: 'u1', planner: true, hidden: false },
  { id: 'oka00001', name: 'Dr. Kofi Okafor', role: 'Attending physician', claimed: true, uid: 'u2', planner: true, hidden: false },
  { id: 'pat00001', name: 'Dr. Patel', role: '', claimed: false, uid: null, planner: false, hidden: false },
  { id: 'gone0001', name: 'Dr. Gone Away', role: 'Fellow', claimed: true, uid: 'u4', planner: false, hidden: true },
];
const members = [
  { id: 'u1', personId: 'riv00001', planner: true, interest: 'yes', availability: { apr10: 'yes', may1: 'maybe' } },
  { id: 'u2', personId: 'oka00001', planner: true },
  { id: 'u4', personId: 'gone0001', planner: false, interest: 'no', availability: { apr10: 'no', may1: 'no' } },
];

test('teamRows sorts by last name and pairs each person with their answers', () => {
  const rows = teamRows(roster, members);
  assert.deepEqual(rows.map((r) => r.entry.id), ['gone0001', 'oka00001', 'pat00001', 'riv00001']);
  assert.equal(rows.find((r) => r.entry.id === 'riv00001').member.interest, 'yes');
  assert.equal(rows.find((r) => r.entry.id === 'pat00001').member, null);
});

test('splitHidden separates the names kept off the list', () => {
  const { shown, hidden } = splitHidden(teamRows(roster, members));
  assert.deepEqual(shown.map((r) => r.entry.id), ['oka00001', 'pat00001', 'riv00001']);
  assert.deepEqual(hidden.map((r) => r.entry.id), ['gone0001']);
});

test('summarize counts only people shown, and separates not signed up from unanswered', () => {
  const { shown } = splitHidden(teamRows(roster, members));
  const s = summarize(shown);
  assert.equal(s.total, 3);
  assert.equal(s.signedUp, 2);
  assert.equal(s.notYet, 1);
  assert.deepEqual(s.interest, { yes: 1, maybe: 0, no: 0, unanswered: 1 });
  assert.deepEqual(s.dates.apr10, { yes: 1, maybe: 0, no: 0, unanswered: 1 });
  assert.deepEqual(s.dates.may1, { yes: 0, maybe: 1, no: 0, unanswered: 1 });
});

test('summarize handles an empty team', () => {
  const s = summarize([]);
  assert.equal(s.total, 0);
  assert.deepEqual(s.interest, { yes: 0, maybe: 0, no: 0, unanswered: 0 });
});

test('teamRows ignores answers that do not match a person on the list', () => {
  const rows = teamRows(roster, [...members, { id: 'u9', personId: 'nobody01', interest: 'yes' }]);
  assert.equal(rows.length, 4);
});

test('teamRows copes with missing lists', () => {
  assert.deepEqual(teamRows(undefined, undefined), []);
});
