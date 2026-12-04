// The front door lives in one private document, config/gate: the team word and the switch for adding new names.
// Only an administrator can change it (the rules let nobody read or write it from the page).
import { patchFields } from './seedWriter.mjs';
import { SEED_LIMITS } from './seedData.mjs';

/** Changes the team word. Every earlier gate pass stops working at once; people who are already members stay in. */
export async function rotateWord(target, word) {
  const tidy = String(word).trim().toLowerCase();
  if (tidy.length < SEED_LIMITS.word) throw new Error(`The team word must be at least ${SEED_LIMITS.word} characters.`);
  await patchFields(target, 'config/gate', { word: tidy });
}

/** Opens or closes the door to people adding themselves under a new name. Claiming names already on the list is unaffected. */
export const setSelfAdd = (target, open) => patchFields(target, 'config/gate', { selfAdd: open === true });
