// Seeding a real project is the one step that can do lasting damage, so the risky combinations are refused up front.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertSafeSeedOptions } from '../../scripts/lib/seedGuards.mjs';

const flags = (...names) => new Set(names);

test('allows an ordinary local seed, with or without a chosen word', () => {
  assert.doesNotThrow(() => assertSafeSeedOptions({ target: 'emulator', flags: flags() }));
  assert.doesNotThrow(() => assertSafeSeedOptions({ target: 'emulator', word: 'test-word', flags: flags('overwrite') }));
});

test('allows a dry run on its own', () => {
  assert.doesNotThrow(() => assertSafeSeedOptions({ flags: flags('dry-run') }));
});

test('allows a first seed of a real project', () => {
  assert.doesNotThrow(() => assertSafeSeedOptions({ target: 'prod', project: 'abc', 'confirm-project': 'abc', flags: flags() }));
});

test('refuses to overwrite on a real project: that would reset the word, every name and every edit', () => {
  assert.throws(() => assertSafeSeedOptions({ target: 'prod', flags: flags('overwrite') }), /overwrite/i);
});

test('refuses a chosen word on a real project, because it would sit in the shell history', () => {
  assert.throws(() => assertSafeSeedOptions({ target: 'prod', word: 'maple-comet-47', flags: flags() }), /rotate-word/);
});
