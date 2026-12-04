// Builds dist/ (the folder that is published), or dist-emulator/ with --emulator (local tests only).
// Usage: node scripts/build.mjs [--emulator] [--only=nettest|app]
import { build } from 'esbuild';
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { distFor } from './lib/buildPaths.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const dist = distFor(root, args.has('--emulator'));
const only = [...args].find((a) => a.startsWith('--only='))?.split('=')[1];

const common = { bundle: true, minify: true, target: ['es2020'], legalComments: 'none', logLevel: 'warning' };

async function buildNettest() {
  const out = path.join(dist, 'nettest');
  await mkdir(out, { recursive: true });
  await build({ ...common, entryPoints: [path.join(root, 'src/nettest/nettest.js')], outfile: path.join(out, 'nettest.js'), format: 'iife' });
  await cp(path.join(root, 'src/nettest/index.html'), path.join(out, 'index.html'));
  await cp(path.join(root, 'src/nettest/nettest.css'), path.join(out, 'nettest.css'));
}

async function main() {
  if (!only) await rm(dist, { recursive: true, force: true });
  await mkdir(dist, { recursive: true });
  if (!only || only === 'nettest') await buildNettest();
  if (!only || only === 'app') {
    const appBuild = path.join(root, 'scripts/build-app.mjs');
    if (existsSync(appBuild)) await (await import(appBuild)).buildApp({ root, dist, common, emulator: args.has('--emulator') });
  }
  await writeFile(path.join(dist, '.nojekyll'), '');
  console.log('built', only ?? 'all');
}
main().catch((e) => { console.error(e); process.exit(1); });
