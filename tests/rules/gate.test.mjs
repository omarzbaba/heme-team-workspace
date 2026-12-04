import assert from 'node:assert/strict';
import { describe, it, before, after, beforeEach } from 'node:test';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { createEnv, seedBaseline, dbAs, WORD } from './helpers.mjs';

let env;
before(async () => { env = await createEnv(); });
after(async () => { await env.cleanup(); });
beforeEach(async () => { await seedBaseline(env); });

describe('team word gate', () => {
  it('lets a signed-in visitor record the right word under their own id', async () => {
    await assertSucceeds(setDoc(doc(dbAs(env, 'uNew'), 'gate/uNew'), { word: WORD }));
  });
  it('refuses a wrong word', async () => {
    await assertFails(setDoc(doc(dbAs(env, 'uNew'), 'gate/uNew'), { word: 'maple-comet-ridge-48' }));
  });
  it('refuses the word recorded under somebody else\'s id', async () => {
    await assertFails(setDoc(doc(dbAs(env, 'uNew'), 'gate/uOther'), { word: WORD }));
  });
  it('refuses a signed-out visitor', async () => {
    await assertFails(setDoc(doc(dbAs(env, null), 'gate/uNew'), { word: WORD }));
  });
  it('refuses extra fields next to the word', async () => {
    await assertFails(setDoc(doc(dbAs(env, 'uNew'), 'gate/uNew'), { word: WORD, planner: true }));
  });
  it('refuses a word that is not text', async () => {
    await assertFails(setDoc(doc(dbAs(env, 'uNew'), 'gate/uNew'), { word: 123 }));
  });
  it('keeps gate records unreadable, even by their owner', async () => {
    await assertFails(getDoc(doc(dbAs(env, 'uGate'), 'gate/uGate')));
  });
  it('does not let anybody change or delete a gate record', async () => {
    await assertFails(setDoc(doc(dbAs(env, 'uGate'), 'gate/uGate'), { word: WORD, x: 1 }));
    await assertFails(deleteDoc(doc(dbAs(env, 'uGate'), 'gate/uGate')));
  });
  it('keeps the word itself unreadable and unwritable for everybody, planners included', async () => {
    for (const uid of [null, 'uGate', 'uJane', 'uOkafor']) {
      await assertFails(getDoc(doc(dbAs(env, uid), 'config/gate')));
      await assertFails(setDoc(doc(dbAs(env, uid), 'config/gate'), { word: 'anything-goes-1' }));
    }
  });
  it('fails closed when no word has been set up', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => deleteDoc(doc(ctx.firestore(), 'config/gate')));
    await assertFails(setDoc(doc(dbAs(env, 'uNew'), 'gate/uNew'), { word: WORD }));
  });
});

describe('a rotated team word', () => {
  const rotate = () => env.withSecurityRulesDisabled(async (ctx) => updateDoc(doc(ctx.firestore(), 'config/gate'), { word: 'otter-lantern-bay-91' }));

  it('retires every earlier gate pass at once', async () => {
    await rotate();
    await assertFails(getDocs(collection(dbAs(env, 'uGate'), 'roster')));
    await assertFails(getDoc(doc(dbAs(env, 'uGate'), 'roster/riv00001')));
  });
  it('keeps members in, because membership does not depend on the word', async () => {
    await rotate();
    await assertSucceeds(getDoc(doc(dbAs(env, 'uJane'), 'cases/case1')));
    await assertSucceeds(getDocs(collection(dbAs(env, 'uJane'), 'roster')));
  });
  it('lets a visitor with an old pass record the new word over it', async () => {
    await rotate();
    await assertSucceeds(setDoc(doc(dbAs(env, 'uGate'), 'gate/uGate'), { word: 'otter-lantern-bay-91' }));
    await assertSucceeds(getDocs(collection(dbAs(env, 'uGate'), 'roster')));
  });
  it('does not let a visitor record the old word again', async () => {
    await rotate();
    await assertFails(setDoc(doc(dbAs(env, 'uGate'), 'gate/uGate'), { word: WORD }));
    await assertFails(setDoc(doc(dbAs(env, 'uNew'), 'gate/uNew'), { word: WORD }));
  });
  it('keeps a pass from being rewritten with anything but the right word, or with extra fields', async () => {
    await assertFails(setDoc(doc(dbAs(env, 'uGate'), 'gate/uGate'), { word: 'maple-comet-ridge-48' }));
    await assertFails(setDoc(doc(dbAs(env, 'uGate'), 'gate/uGate'), { word: WORD, planner: true }));
  });
});

describe('who can read what', () => {
  const READS = {
    roster: 'roster/riv00001',
    ownMember: 'members/uJane',
    otherMember: 'members/uAdler',
    plan: 'plan/event',
    cases: 'cases/case1',
    notes: 'notes/note0001',
    gateRecord: 'gate/uGate',
    word: 'config/gate',
  };
  const readable = async (uid) => {
    const out = {};
    for (const [label, path] of Object.entries(READS)) {
      out[label] = await getDoc(doc(dbAs(env, uid), path)).then(() => true, () => false);
    }
    return out;
  };
  const nothing = { roster: false, ownMember: false, otherMember: false, plan: false, cases: false, notes: false, gateRecord: false, word: false };

  it('gives a signed-out visitor nothing', async () => {
    assert.deepEqual(await readable(null), nothing);
  });
  it('gives a signed-in stranger nothing', async () => {
    assert.deepEqual(await readable('uPlain'), nothing);
  });
  it('gives somebody who only knows the word the list of names and nothing else', async () => {
    assert.deepEqual(await readable('uGate'), { ...nothing, roster: true });
  });
  it('gives a member the list, their own record, the plan, the cases and the notes, but not other people\'s records', async () => {
    assert.deepEqual(await readable('uJane'), { ...nothing, roster: true, ownMember: true, plan: true, cases: true, notes: true });
  });
  it('gives a planner everything except the gate records and the word', async () => {
    const seen = await readable('uOkafor');
    assert.deepEqual(seen, { ...nothing, roster: true, ownMember: true, otherMember: true, plan: true, cases: true, notes: true });
  });
});

describe('known and accepted behaviour (written down so it is not mistaken for a guarantee)', () => {
  it('lets somebody who has the word see names a planner has hidden: hiding only tidies the screen', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => updateDoc(doc(ctx.firestore(), 'roster/riv00001'), { hidden: true }));
    const entry = await assertSucceeds(getDoc(doc(dbAs(env, 'uGate'), 'roster/riv00001')));
    assert.equal(entry.data().hidden, true);
  });
  it('lets a member take the same display name as somebody else', async () => {
    await assertSucceeds(updateDoc(doc(dbAs(env, 'uJane'), 'roster/jane0001'), { name: 'Alex Adler' }));
  });
});

describe('who can read the list of names', () => {
  it('lets someone who has passed the gate list the names', async () => {
    await assertSucceeds(getDocs(collection(dbAs(env, 'uGate'), 'roster')));
    await assertSucceeds(getDoc(doc(dbAs(env, 'uGate'), 'roster/riv00001')));
  });
  it('lets a member list the names', async () => {
    await assertSucceeds(getDocs(collection(dbAs(env, 'uJane'), 'roster')));
  });
  it('hides the names from a signed-in visitor who has not passed the gate', async () => {
    await assertFails(getDocs(collection(dbAs(env, 'uPlain'), 'roster')));
  });
  it('hides the names from a signed-out visitor', async () => {
    await assertFails(getDocs(collection(dbAs(env, null), 'roster')));
  });
});

describe('everything else stays closed', () => {
  it('has no rule for unknown collections, even for planners', async () => {
    await assertFails(getDoc(doc(dbAs(env, 'uOkafor'), 'secrets/x')));
    await assertFails(setDoc(doc(dbAs(env, 'uOkafor'), 'secrets/x'), { a: 1 }));
  });
});
