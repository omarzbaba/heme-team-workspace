// Makes someone a planner, or takes it away with --demote. The person must have signed in once (that creates their member record).
// Without --apply it only shows who is behind the name, so you can check it is the right person before anything changes.
//   Emulator:  node scripts/promote.mjs --name "Dr. Adler" --target emulator [--apply]
//   Real project (only with the owner's go): node scripts/promote.mjs --name "Dr. Adler" --target prod --project <id> --confirm-project <id> --apply
// --name is looked up in seed/roster.json (never committed). --person <roster id> works for anyone, including people who added themselves.
import { readFile } from 'node:fs/promises';
import { parseArgs, resolveTarget } from './lib/cli.mjs';
import { describePerson, resolvePersonId, setPlanner } from './lib/promote.mjs';

const yesNo = (value) => (value ? 'yes' : 'no');

function printPerson(who) {
  console.log(`Name on the list:  ${who.name}${who.role ? ` (${who.role})` : ''}`);
  console.log(`Account:           ${who.uid ?? 'nobody has signed up under this name yet'}`);
  if (who.uid) console.log(`Signed up:         ${who.signedUpAt ?? 'unknown'}\nPlanner now:       ${yesNo(who.isPlanner)}`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const roster = args.person ? [] : JSON.parse(await readFile(args.roster ?? 'seed/roster.json', 'utf8'));
  const personId = resolvePersonId(roster, { name: args.name, person: args.person });
  const target = resolveTarget(args);
  printPerson(await describePerson(target, personId));

  const makePlanner = !args.flags.has('demote');
  if (!args.flags.has('apply')) {
    console.log(`\nNothing changed. If this is the right person, run again with --apply to ${makePlanner ? 'make them a planner' : 'remove their planner status'}.`);
    return;
  }
  await setPlanner(target, personId, makePlanner);
  console.log(`\n${makePlanner ? 'Made a planner' : 'Removed planner status from'} roster entry ${personId}.`);
}
main().catch((e) => { console.error(e.message); process.exit(1); });
