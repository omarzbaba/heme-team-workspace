// Seeds the workspace with the workshop plan.
//   --roster <file>   the starting list of names, as [{ "id": "...", "name": "..." }]; default seed/roster.json (never committed)
//   Emulator:   node scripts/seed.mjs --source <v7_data.json> --target emulator [--word <team word>] [--overwrite]
//   Dry run:    node scripts/seed.mjs --source <v7_data.json> --dry-run
//   Real project (only with the owner's go): node scripts/seed.mjs --source <v7_data.json> --target prod --project <id> --confirm-project <id>
// Existing documents are never replaced unless --overwrite is given (not allowed on a real project), so people's edits survive a second run.
import { readFile } from 'node:fs/promises';
import { buildSeed, findProblems, generateTeamWord } from './lib/seedData.mjs';
import { writeDocs } from './lib/seedWriter.mjs';
import { parseArgs, resolveTarget } from './lib/cli.mjs';
import { assertSafeSeedOptions } from './lib/seedGuards.mjs';

const countByCollection = (docs) => docs.reduce((acc, d) => {
  const collection = d.path.split('/')[0];
  return { ...acc, [collection]: (acc[collection] ?? 0) + 1 };
}, {});

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.source) throw new Error('Pass --source <path to v7_data.json>.');
  assertSafeSeedOptions(args);
  const plan = JSON.parse(await readFile(args.source, 'utf8'));
  const word = args.word ?? generateTeamWord();
  const roster = JSON.parse(await readFile(args.roster ?? 'seed/roster.json', 'utf8'));
  const { docs } = buildSeed(plan, { word, roster });
  const problems = findProblems(docs);
  if (problems.length) { console.error(`Not seeding. ${problems.length} problem(s):\n- ${problems.join('\n- ')}`); process.exit(1); }

  console.log('Documents:', JSON.stringify(countByCollection(docs)));
  if (args.flags.has('dry-run')) { console.log('Dry run: nothing written.'); return; }

  const { created, skipped } = await writeDocs(resolveTarget(args), docs, { overwrite: args.flags.has('overwrite') });
  console.log(`Created ${created.length}, left ${skipped.length} that already existed.`);
  if (created.includes('config/gate')) console.log(`Team word (shown once, not saved anywhere else): ${word}`);
  else console.log('The team word already exists and was not changed. To change it use scripts/gate.mjs --rotate-word.');
}
main().catch((e) => { console.error(e.message); process.exit(1); });
