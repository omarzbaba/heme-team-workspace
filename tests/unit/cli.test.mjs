// Shared command-line helpers for the administrator scripts (seed and promote).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs, resolveTarget } from '../../scripts/lib/cli.mjs';

test('reads --key value pairs and bare flags', () => {
  const args = parseArgs(['--source', 'plan.json', '--dry-run', '--target', 'emulator']);
  assert.equal(args.source, 'plan.json');
  assert.equal(args.target, 'emulator');
  assert.equal(args.flags.has('dry-run'), true);
  assert.equal(args.flags.has('overwrite'), false);
});

test('knows the demote, rotate-word and apply flags', () => {
  assert.equal(parseArgs(['--apply']).flags.has('apply'), true);
  assert.equal(parseArgs(['--demote']).flags.has('demote'), true);
  assert.equal(parseArgs(['--rotate-word', '--target', 'emulator']).flags.has('rotate-word'), true);
});

test('stops when an option that needs a value has none', () => {
  assert.throws(() => parseArgs(['--source']), /Missing value for --source/);
  assert.throws(() => parseArgs(['--source', '--dry-run']), /Missing value for --source/);
});

test('ignores words that are not options', () => {
  assert.equal(parseArgs(['stray', '--target', 'emulator']).target, 'emulator');
});

test('the emulator target needs no credentials', () => {
  const target = resolveTarget({ target: 'emulator' });
  assert.equal(target.project, 'demo-heme');
  assert.equal(target.token, 'owner');
  assert.match(target.baseUrl, /^http:\/\/127\.0\.0\.1:/);
});

test('refuses an unknown or missing target', () => {
  assert.throws(() => resolveTarget({}), /--target/);
  assert.throws(() => resolveTarget({ target: 'staging' }), /--target/);
});

test('a real project must be named twice, and no credential is fetched until both match', () => {
  let asked = 0;
  const getToken = () => { asked += 1; return 'tok'; };
  assert.throws(() => resolveTarget({ target: 'prod' }, { getToken }), /--confirm-project/);
  assert.throws(() => resolveTarget({ target: 'prod', project: 'abc' }, { getToken }), /--confirm-project/);
  assert.throws(() => resolveTarget({ target: 'prod', project: 'abc', 'confirm-project': 'abd' }, { getToken }), /--confirm-project/);
  assert.equal(asked, 0);
});

test('a confirmed real project uses the Google endpoint and bills the project itself', () => {
  const target = resolveTarget({ target: 'prod', project: 'abc', 'confirm-project': 'abc' }, { getToken: () => 'tok' });
  assert.deepEqual(target, { baseUrl: 'https://firestore.googleapis.com', project: 'abc', token: 'tok', quotaProject: 'abc' });
});
