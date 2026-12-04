// The published repository must not contain real names or plan content. The deny-list lives in seed/ (never committed);
// the check is skipped on a machine that does not have it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const denyFile = path.join(root, 'seed/denylist.txt');
const SKIP = new Set(['node_modules', '.git', 'dist', 'dist-emulator', 'seed', '.firebase']);
const TEXT = /\.(js|mjs|json|html|css|md|rules|txt|yml|yaml)$/;

function* files(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name) || name.endsWith('.log') || name === 'package-lock.json') continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) yield* files(full);
    else if (TEXT.test(name)) yield full;
  }
}

test('no real names or organisation words appear in tracked files', { skip: !existsSync(denyFile) && 'seed/denylist.txt not present' }, () => {
  const words = readFileSync(denyFile, 'utf8').split('\n').map((w) => w.trim().toLowerCase()).filter(Boolean);
  const hits = [];
  for (const file of files(root)) {
    if (file === fileURLToPath(import.meta.url)) continue;
    const text = readFileSync(file, 'utf8').toLowerCase();
    for (const word of words) if (text.includes(word)) hits.push(`${path.relative(root, file)}: ${word}`);
  }
  assert.deepEqual(hits, []);
});

test('no email address or personal contact detail appears in tracked files', () => {
  const emails = [];
  for (const file of files(root)) {
    for (const m of readFileSync(file, 'utf8').matchAll(/[\w.+-]+@[\w-]+\.[\w.-]+/g)) {
      if (!/@heme-team\.example|@demo|@example\.|@firebase|@types/.test(m[0]) && !/\$\{/.test(m[0])) emails.push(`${path.relative(root, file)}: ${m[0]}`);
    }
  }
  assert.deepEqual(emails, []);
});
