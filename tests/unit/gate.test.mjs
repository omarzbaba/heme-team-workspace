// The front door is controlled from one private document (config/gate): the team word and the switch for adding new names.
import { test, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { rotateWord, setSelfAdd } from '../../scripts/lib/gate.mjs';

const target = { baseUrl: 'http://127.0.0.1:8080', project: 'demo-heme', token: 'owner' };
afterEach(() => mock.restoreAll());

/** Pretends to be the database and records every change that is sent. */
function fakeDatabase() {
  const sent = [];
  mock.method(globalThis, 'fetch', async (url, init) => {
    sent.push({ url: String(url), body: JSON.parse(init.body) });
    return new Response('{}', { status: 200 });
  });
  return sent;
}

test('rotating the word changes only the word, tidied up', async () => {
  const sent = fakeDatabase();
  await rotateWord(target, '  Otter-Lantern-Bay-91 ');
  assert.equal(sent.length, 1);
  assert.match(sent[0].url, /documents\/config\/gate\?/);
  assert.match(sent[0].url, /updateMask\.fieldPaths=word(&|$)/);
  assert.doesNotMatch(sent[0].url, /selfAdd/);
  assert.deepEqual(sent[0].body.fields, { word: { stringValue: 'otter-lantern-bay-91' } });
});

test('rotating refuses a word that is too short, and sends nothing', async () => {
  const sent = fakeDatabase();
  await assert.rejects(rotateWord(target, 'abc'), /at least 6/);
  assert.equal(sent.length, 0);
});

test('closing the door to new names changes only that switch', async () => {
  const sent = fakeDatabase();
  await setSelfAdd(target, false);
  assert.match(sent[0].url, /updateMask\.fieldPaths=selfAdd(&|$)/);
  assert.deepEqual(sent[0].body.fields, { selfAdd: { booleanValue: false } });
});

test('opening it again sends true', async () => {
  const sent = fakeDatabase();
  await setSelfAdd(target, true);
  assert.deepEqual(sent[0].body.fields, { selfAdd: { booleanValue: true } });
});

test('a failed change is reported, not hidden', async () => {
  mock.method(globalThis, 'fetch', async () => new Response('{"error":{"status":"NOT_FOUND"}}', { status: 404 }));
  await assert.rejects(setSelfAdd(target, true), /config\/gate failed/);
});
