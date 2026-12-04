// Shared command-line helpers for the administrator scripts (seed.mjs and promote.mjs).
import { execFileSync } from 'node:child_process';
import { emulatorTarget } from './seedWriter.mjs';

const FLAGS = new Set(['overwrite', 'dry-run', 'demote', 'rotate-word', 'apply']);

/** Reads `--key value` pairs and bare `--flag`s. Words that do not start with -- are ignored. */
export function parseArgs(argv) {
  const out = { flags: new Set() };
  for (let i = 0; i < argv.length; i += 1) {
    if (!argv[i].startsWith('--')) continue;
    const key = argv[i].slice(2);
    if (FLAGS.has(key)) { out.flags.add(key); continue; }
    const value = argv[i + 1];
    if (value === undefined || value.startsWith('--')) throw new Error(`Missing value for --${key}.`);
    out[key] = value;
    i += 1;
  }
  return out;
}

const googleToken = () => execFileSync('gcloud', ['auth', 'print-access-token'], { encoding: 'utf8' }).trim();

/**
 * Where an administrator script writes: the local emulator, or a real project that has to be named twice
 * (--project and --confirm-project) so a typo or a stale command cannot touch the wrong database.
 */
export function resolveTarget(args, { getToken = googleToken } = {}) {
  if (args.target === 'emulator') return emulatorTarget(args.project);
  if (args.target !== 'prod') throw new Error('Pass --target emulator or --target prod.');
  if (!args.project || args['confirm-project'] !== args.project) {
    throw new Error('For a real project pass --project <id> and the same value as --confirm-project.');
  }
  return { baseUrl: 'https://firestore.googleapis.com', project: args.project, token: getToken(), quotaProject: args.project };
}
