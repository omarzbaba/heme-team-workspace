// The administrator writer: it must tell "already there" apart from a real failure, so a half-finished seed is never reported as fine.
import { test, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { writeDocs } from '../../scripts/lib/seedWriter.mjs';

const target = { baseUrl: 'http://127.0.0.1:8080', project: 'demo-heme', token: 'owner' };
const docs = [{ path: 'config/gate', data: { word: 'test-word' } }, { path: 'plan/event', data: { title: 'T' } }];
afterEach(() => mock.restoreAll());

const answer = (status, errorStatus) => new Response(errorStatus ? JSON.stringify({ error: { status: errorStatus, message: 'x' } }) : '{}', { status });

test('creates each document only if it does not exist yet', async () => {
  const urls = [];
  mock.method(globalThis, 'fetch', async (url) => { urls.push(String(url)); return answer(200); });
  const result = await writeDocs(target, docs);
  assert.deepEqual(result, { created: ['config/gate', 'plan/event'], skipped: [] });
  assert.ok(urls.every((u) => u.includes('currentDocument.exists=false')));
});

test('leaves documents that already exist alone and says so', async () => {
  mock.method(globalThis, 'fetch', async (url) => (String(url).includes('config/gate') ? answer(409, 'ALREADY_EXISTS') : answer(200)));
  const result = await writeDocs(target, docs);
  assert.deepEqual(result, { created: ['plan/event'], skipped: ['config/gate'] });
});

test('treats every other failure as a failure, including a busy database and a failed precondition', async () => {
  for (const [status, name] of [[409, 'ABORTED'], [400, 'FAILED_PRECONDITION'], [403, 'PERMISSION_DENIED'], [503, 'UNAVAILABLE']]) {
    mock.method(globalThis, 'fetch', async () => answer(status, name));
    await assert.rejects(writeDocs(target, docs), new RegExp(`Writing config/gate failed: ${status} ${name}`));
    mock.restoreAll();
  }
});

test('replaces documents only when told to, and then sends no precondition', async () => {
  const urls = [];
  mock.method(globalThis, 'fetch', async (url) => { urls.push(String(url)); return answer(200); });
  await writeDocs(target, docs, { overwrite: true });
  assert.ok(urls.every((u) => !u.includes('currentDocument')));
});

test('a failure while overwriting is never swallowed', async () => {
  mock.method(globalThis, 'fetch', async () => answer(409, 'ALREADY_EXISTS'));
  await assert.rejects(writeDocs(target, docs, { overwrite: true }), /Writing config\/gate failed/);
});
