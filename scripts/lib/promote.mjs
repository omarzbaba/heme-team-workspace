// Planner promotion. The rules never let the first planner be created from the page (a claim always makes a plain member),
// so an administrator sets the flag here, on the person's member record and on their roster entry.
import { patchFields, readDoc } from './seedWriter.mjs';

const ID_PATTERN = /^[a-z0-9]{6,24}$/;
const UID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const tidy = (text) => String(text).trim().toLowerCase().replace(/\s+/g, ' ');

const assertRosterId = (personId) => {
  if (!ID_PATTERN.test(personId)) throw new Error(`"${personId}" is not a roster id (6 to 24 lowercase letters and digits).`);
};

/** Turns --name (as listed in the local roster file) or --person (a roster id) into a roster id. */
export function resolvePersonId(roster, { name, person }) {
  if (person) {
    assertRosterId(person);
    return person;
  }
  if (!name) throw new Error('Pass --name "<name as listed>" or --person <roster id>.');
  const matches = roster.filter((entry) => tidy(entry.name) === tidy(name));
  if (matches.length === 0) throw new Error(`No one named "${name}" in the roster file.`);
  if (matches.length > 1) throw new Error(`More than one "${name}" in the roster file; pass --person <roster id> instead.`);
  return matches[0].id;
}

/** What an administrator should see before trusting a name: who is behind it and when they signed up. */
export async function describePerson(target, personId) {
  assertRosterId(personId);
  const entry = await readDoc(target, `roster/${personId}`);
  if (!entry) throw new Error(`There is no roster entry ${personId}.`);
  const uid = entry.uid?.stringValue ?? null;
  if (uid !== null && !UID_PATTERN.test(uid)) throw new Error('The roster entry holds something that is not an account id. Nothing was changed.');
  const member = uid ? await readDoc(target, `members/${uid}`) : null;
  return {
    personId,
    name: entry.name?.stringValue ?? '',
    role: entry.role?.stringValue ?? '',
    uid,
    signedUpAt: member?.createdAt?.timestampValue ?? null,
    isPlanner: member?.planner?.booleanValue ?? false,
  };
}

/** Sets or clears the planner flag. The person must already have signed in, because that is what creates their member record. */
export async function setPlanner(target, personId, value) {
  const who = await describePerson(target, personId);
  if (!who.uid) throw new Error('That person has not signed in yet. Ask them to pick their name and make an access code first.');
  await patchFields(target, `members/${who.uid}`, { planner: value });
  await patchFields(target, `roster/${personId}`, { planner: value });
}
