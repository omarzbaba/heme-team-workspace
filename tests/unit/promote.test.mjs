// Making somebody a planner is an administrator step (rules never let the first planner be created from the page).
import { test, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { resolvePersonId, setPlanner, describePerson } from '../../scripts/lib/promote.mjs';

const roster = [
  { id: 'adl0000001', name: 'Dr. Adler' },
  { id: 'riv0000001', name: 'Dr. Rivera' },
  { id: 'riv0000002', name: 'Dr. Rivera' },
];
const target = { baseUrl: 'http://127.0.0.1:8080', project: 'demo-heme', token: 'owner' };

afterEach(() => mock.restoreAll());

/** Pretends to be the database: serves the given documents (by path) and records every change that is sent. */
function fakeDatabase(docsByPath) {
  const sent = [];
  mock.method(globalThis, 'fetch', async (url, init = {}) => {
    if (!init.method || init.method === 'GET') {
      const path = decodeURIComponent(String(url).split('/documents/')[1].split('?')[0]);
      return docsByPath[path] ? new Response(JSON.stringify({ fields: docsByPath[path] }), { status: 200 }) : new Response('{}', { status: 404 });
    }
    sent.push({ url: String(url), body: JSON.parse(init.body) });
    return new Response('{}', { status: 200 });
  });
  return sent;
}
const CLAIMED = { claimed: { booleanValue: true }, uid: { stringValue: 'uid123' }, name: { stringValue: 'Dr. Adler' }, role: { stringValue: 'Fellow' } };

test('finds a person by name, ignoring capital letters and extra spaces', () => {
  assert.equal(resolvePersonId(roster, { name: '  dr.   ADLER ' }), 'adl0000001');
});

test('accepts a person id directly, even when it is not in the local roster file', () => {
  assert.equal(resolvePersonId(roster, { person: 'zzz0000009' }), 'zzz0000009');
});

test('rejects an id that cannot be a roster id', () => {
  assert.throws(() => resolvePersonId(roster, { person: 'Dr. Adler' }), /id/i);
});

test('says so when the name is not in the roster file', () => {
  assert.throws(() => resolvePersonId(roster, { name: 'Dr. Nobody' }), /No one named/);
});

test('asks for an id when two people share a name', () => {
  assert.throws(() => resolvePersonId(roster, { name: 'Dr. Rivera' }), /--person/);
});

test('asks for a name or an id when neither is given', () => {
  assert.throws(() => resolvePersonId(roster, {}), /--name/);
});

test('sets the planner flag on the member record and on the roster entry', async () => {
  const sent = fakeDatabase({ 'roster/adl0000001': CLAIMED });
  await setPlanner(target, 'adl0000001', true);
  assert.equal(sent.length, 2);
  assert.match(sent[0].url, /documents\/members\/uid123\?/);
  assert.match(sent[1].url, /documents\/roster\/adl0000001\?/);
  for (const change of sent) {
    assert.match(change.url, /updateMask\.fieldPaths=planner/);
    assert.deepEqual(change.body.fields, { planner: { booleanValue: true } });
  }
});

test('can take planner status away', async () => {
  const sent = fakeDatabase({ 'roster/adl0000001': CLAIMED });
  await setPlanner(target, 'adl0000001', false);
  assert.deepEqual(sent[0].body.fields, { planner: { booleanValue: false } });
});

test('refuses a name nobody has claimed yet, and changes nothing', async () => {
  const sent = fakeDatabase({ 'roster/adl0000001': { claimed: { booleanValue: false }, uid: { nullValue: null } } });
  await assert.rejects(setPlanner(target, 'adl0000001', true), /not signed in yet/);
  assert.equal(sent.length, 0);
});

test('refuses an id that is not on the roster, and changes nothing', async () => {
  const sent = fakeDatabase({});
  await assert.rejects(setPlanner(target, 'zzz0000009', true), /no roster entry/i);
  assert.equal(sent.length, 0);
});

test('refuses an owner id that is not a plain account id, and changes nothing', async () => {
  const sent = fakeDatabase({ 'roster/adl0000001': { ...CLAIMED, uid: { stringValue: '../plan/event' } } });
  await assert.rejects(setPlanner(target, 'adl0000001', true), /account id/i);
  assert.equal(sent.length, 0);
});

test('refuses a roster id that is not a plain id, and reads nothing', async () => {
  const sent = fakeDatabase({});
  await assert.rejects(setPlanner(target, '../members/x', true), /roster id/i);
  assert.equal(sent.length, 0);
});

test('describes who would be affected: the listed name, role, account and when they signed up', async () => {
  fakeDatabase({
    'roster/adl0000001': CLAIMED,
    'members/uid123': { personId: { stringValue: 'adl0000001' }, planner: { booleanValue: false }, createdAt: { timestampValue: '2026-12-04T15:30:00Z' } },
  });
  assert.deepEqual(await describePerson(target, 'adl0000001'), {
    personId: 'adl0000001', name: 'Dr. Adler', role: 'Fellow', uid: 'uid123', signedUpAt: '2026-12-04T15:30:00Z', isPlanner: false,
  });
});

test('describes a name nobody has claimed as free', async () => {
  fakeDatabase({ 'roster/adl0000001': { claimed: { booleanValue: false }, uid: { nullValue: null }, name: { stringValue: 'Dr. Adler' }, role: { stringValue: '' } } });
  const who = await describePerson(target, 'adl0000001');
  assert.equal(who.uid, null);
  assert.equal(who.signedUpAt, null);
});
