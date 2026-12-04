// Seeding a real project is the one step that can do lasting damage, so risky combinations are refused up front.

/** Throws if the options would be dangerous on a real project. Local (emulator) seeds and dry runs are unrestricted. */
export function assertSafeSeedOptions(args) {
  if (args.target !== 'prod') return;
  if (args.flags.has('overwrite')) {
    throw new Error('--overwrite is not allowed on a real project: it would reset the team word, every name and every edit people made.');
  }
  if (args.word) {
    throw new Error('For a real project the team word is generated and shown once (a typed word would sit in the shell history). Change it later with scripts/gate.mjs --rotate-word.');
  }
}
