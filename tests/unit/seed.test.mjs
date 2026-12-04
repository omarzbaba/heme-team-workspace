import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSeed, findProblems, generateTeamWord, toValue, toFields, SEED_LIMITS, checkedRoster } from '../../scripts/lib/seedData.mjs';

const mini = JSON.parse(readFileSync(new URL('../fixtures/plan_mini.json', import.meta.url), 'utf8'));
const NOW = new Date('2026-12-04T00:00:00Z');
const ROSTER = [{ id: 'adl00001', name: 'Dr. Adler' }, { id: 'riv00001', name: 'Dr. Rivera' }, { id: 'oka00001', name: 'Dr. Okafor' }];
const seed = () => buildSeed(mini, { now: NOW, word: 'test-word', roster: ROSTER });
const byPath = (docs, path) => docs.find((d) => d.path === path)?.data;

test('toValue converts each kind of value to the Firestore REST form', () => {
  assert.deepEqual(toValue('a'), { stringValue: 'a' });
  assert.deepEqual(toValue(7), { integerValue: '7' });
  assert.deepEqual(toValue(1.5), { doubleValue: 1.5 });
  assert.deepEqual(toValue(true), { booleanValue: true });
  assert.deepEqual(toValue(null), { nullValue: null });
  assert.deepEqual(toValue(NOW), { timestampValue: '2026-12-04T00:00:00.000Z' });
  assert.deepEqual(toValue(['x', 2]), { arrayValue: { values: [{ stringValue: 'x' }, { integerValue: '2' }] } });
  assert.deepEqual(toFields({ k: { j: 'v' } }), { k: { mapValue: { fields: { j: { stringValue: 'v' } } } } });
});

test('buildSeed writes the plan pages, cases, stations, cells, roster and the team word', () => {
  const paths = seed().docs.map((d) => d.path);
  for (const p of ['plan/event', 'plan/schedule', 'plan/gates', 'plan/objectives', 'cases/case1', 'cases/case2', 'stations/station1', 'stations/station2', 'cells/c1s1', 'cells/c1s2', 'cells/c2s1', 'cells/c2s2', 'config/gate']) {
    assert.ok(paths.includes(p), `missing ${p}`);
  }
  assert.equal(paths.filter((p) => p.startsWith('roster/')).length, ROSTER.length);
  assert.equal(byPath(seed().docs, 'config/gate').word, 'test-word');
  assert.equal(byPath(seed().docs, 'config/gate').selfAdd, true, 'new names are allowed until a planner switches that off');
});

test('each cell holds the right piece and label for its case and station', () => {
  const cell = byPath(seed().docs, 'cells/c2s1');
  assert.deepEqual({ caseN: cell.caseN, stationN: cell.stationN, piece: cell.piece, short: cell.short }, { caseN: 2, stationN: 1, piece: 'Rings.', short: 'Rings' });
});

test('cases keep the key station and the case file', () => {
  const c = byPath(seed().docs, 'cases/case1');
  assert.equal(c.keyStation, 2);
  assert.deepEqual(c.file, ['Glass', 'CBC']);
  assert.equal(c.dx, 'Example diagnosis one');
});

test('editable content starts at revision 1, signed by the seed', () => {
  for (const d of seed().docs.filter((x) => /^(cases|stations|cells)\//.test(x.path))) {
    assert.equal(d.data.rev, 1, d.path);
    assert.equal(d.data.updatedBy, 'seed', d.path);
    assert.deepEqual(d.data.updatedAt, NOW, d.path);
  }
});

test('headcounts and avoided dates stay out of the event page', () => {
  const e = byPath(seed().docs, 'plan/event');
  assert.equal(e.workingDate, '2027-04-10');
  assert.equal(e.backupDate, '2027-05-01');
  for (const key of ['cap', 'teams', 'teamSize', 'waitlist', 'avoid']) assert.ok(!(key in e), key);
});

test('schedule drops the internal slot marker and fills missing text', () => {
  const items = byPath(seed().docs, 'plan/schedule').items;
  assert.equal(items.length, 2);
  assert.ok(!('kind' in items[1]));
  assert.deepEqual(items[1], { t: '9:00', min: 30, name: 'Slot', detail: '', where: '', lead: '' });
});

test('objectives become records and gates keep only what the plan page uses', () => {
  assert.deepEqual(byPath(seed().docs, 'plan/objectives').items, [{ verb: 'Identify', text: 'the normal cells.', station: 'Station 1' }]);
  assert.deepEqual(byPath(seed().docs, 'plan/gates').items, [{ id: 'g1', name: 'Decide', offset: -113, note: 'Date and cases' }]);
});

test('the proposed roster is unclaimed, role blank, and its ids fit the rules', () => {
  const entries = seed().docs.filter((d) => d.path.startsWith('roster/'));
  for (const { path, data } of entries) {
    assert.match(path.split('/')[1], /^[a-z0-9]{6,24}$/);
    assert.deepEqual({ claimed: data.claimed, uid: data.uid, role: data.role, planner: data.planner, hidden: data.hidden, selfAdded: data.selfAdded, authVersion: data.authVersion }, { claimed: false, uid: null, role: '', planner: false, hidden: false, selfAdded: false, authVersion: 0 });
  }
  assert.deepEqual(entries.map((d) => d.data.name).sort(), ROSTER.map((r) => r.name).sort());
});

test('buildSeed refuses a case whose pieces do not match the stations', () => {
  const bad = structuredClone(mini);
  bad.cases[0].pieces.pop();
  assert.throws(() => buildSeed(bad, { now: NOW, word: 'test-word', roster: ROSTER }), /pieces/);
});

test('buildSeed refuses a team word that is too short', () => {
  assert.throws(() => buildSeed(mini, { now: NOW, word: 'abc', roster: ROSTER }), /team word/);
});

test('findProblems flags dashes, retired wording and over-long text, and passes clean data', () => {
  assert.deepEqual(findProblems(seed().docs), []);
  const dirty = [{ path: 'cases/case1', data: { dx: 'Anemia — severe', answer: 'Seen in the preclinical years', intro: 'x'.repeat(SEED_LIMITS.intro + 1) } }];
  const found = findProblems(dirty).join(' | ');
  assert.match(found, /dash/i);
  assert.match(found, /preclinical/i);
  assert.match(found, /too long/i);
});

test('generateTeamWord makes three words and two digits from the random source', () => {
  const word = generateTeamWord((max) => 1 % max);
  assert.match(word, /^[a-z]+-[a-z]+-[a-z]+-\d\d$/);
  const again = generateTeamWord();
  assert.match(again, /^[a-z]+-[a-z]+-[a-z]+-\d\d$/);
  assert.notEqual(generateTeamWord(), generateTeamWord());
});

test('checkedRoster rejects empty lists, bad ids, repeated ids and short names', () => {
  assert.throws(() => checkedRoster([]), /empty/);
  assert.throws(() => checkedRoster([{ id: 'Bad Id', name: 'Dr. Adler' }]), /id/);
  assert.throws(() => checkedRoster([{ id: 'adl00001', name: 'A' }]), /name/);
  assert.throws(() => checkedRoster([{ id: 'adl00001', name: 'Dr. Adler' }, { id: 'adl00001', name: 'Dr. Rivera' }]), /twice/);
  assert.deepEqual(checkedRoster(ROSTER), ROSTER);
});

test('buildSeed needs a roster', () => {
  assert.throws(() => buildSeed(mini, { now: NOW, word: 'test-word' }), /roster/i);
});
