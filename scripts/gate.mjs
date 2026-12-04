// Changes the front door. Run these only with the owner's go.
//   Change the team word (earlier passes stop working, members stay in; a new word is generated and shown once unless --word is given):
//     node scripts/gate.mjs --rotate-word --target prod --project <id> --confirm-project <id>
//   Close or open the door to people adding themselves under a new name (claiming listed names still works):
//     node scripts/gate.mjs --self-add off --target prod --project <id> --confirm-project <id>
// Use --target emulator to try either one locally.
import { parseArgs, resolveTarget } from './lib/cli.mjs';
import { rotateWord, setSelfAdd } from './lib/gate.mjs';
import { generateTeamWord } from './lib/seedData.mjs';

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const wantsRotate = args.flags.has('rotate-word');
  const switchTo = args['self-add'];
  if (!wantsRotate && !switchTo) throw new Error('Pass --rotate-word, or --self-add on|off.');
  if (switchTo && !['on', 'off'].includes(switchTo)) throw new Error('--self-add takes on or off.');
  const target = resolveTarget(args);
  if (wantsRotate) {
    const word = args.word ?? generateTeamWord();
    await rotateWord(target, word);
    console.log(`The team word is now: ${word}\nEarlier gate passes no longer work. This is shown once and saved nowhere else.`);
  }
  if (switchTo) {
    await setSelfAdd(target, switchTo === 'on');
    console.log(`Adding new names is now ${switchTo}.`);
  }
}
main().catch((e) => { console.error(e.message); process.exit(1); });
