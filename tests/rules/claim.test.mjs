import assert from 'node:assert/strict';
import { describe, it, before, after, beforeEach } from 'node:test';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, writeBatch, Timestamp } from 'firebase/firestore';
import { createEnv, seedBaseline, dbAs, dbAsLinked, emailFor, claimBatch, selfAddBatch, memberDoc, selfAddRoster } from './helpers.mjs';

let env;
before(async () => { env = await createEnv(); });
after(async () => { await env.cleanup(); });
beforeEach(async () => { await seedBaseline(env); });

/** Runs a change with the rules switched off, to set up a situation the page itself could not create. */
const admin = (change) => env.withSecurityRulesDisabled(async (ctx) => change(ctx.firestore()));
const freeName = (over = {}) => ({
  name: 'Second Person', role: '', claimed: false, uid: null, authVersion: 0, selfAdded: false, planner: false, hidden: false, createdAt: Timestamp.now(), ...over,
});

describe('claiming a listed name', () => {
  const claimer = (personId = 'riv00001', uid = 'uGate', version = 0) => dbAsLinked(env, uid, personId, version);

  it('works in one batch: the name is marked taken and a member record is made', async () => {
    const db = claimer();
    await assertSucceeds(claimBatch(db, 'uGate', 'riv00001').commit());
    const roster = await assertSucceeds(getDoc(doc(db, 'roster/riv00001')));
    assert.ok(roster.data().claimed === true && roster.data().uid === 'uGate');
  });
  it('lets the new member read their own record afterwards', async () => {
    const db = claimer();
    await claimBatch(db, 'uGate', 'riv00001').commit();
    await assertSucceeds(getDoc(doc(db, 'members/uGate')));
  });
  it('fails if the member record is missing from the batch', async () => {
    await assertFails(updateDoc(doc(claimer(), 'roster/riv00001'), { claimed: true, uid: 'uGate', role: 'Fellow' }));
  });
  it('fails if the member record is made without marking the name taken', async () => {
    await assertFails(setDoc(doc(claimer(), 'members/uGate'), memberDoc('riv00001')));
  });
  it('fails if the member record points at a different name than the one claimed', async () => {
    const db = claimer();
    const b = writeBatch(db);
    b.update(doc(db, 'roster/riv00001'), { claimed: true, uid: 'uGate', role: 'Fellow' });
    b.set(doc(db, 'members/uGate'), memberDoc('other0001'));
    await assertFails(b.commit());
  });
  it('fails for a name that is already taken', async () => {
    await assertFails(claimBatch(claimer('jane0001'), 'uGate', 'jane0001').commit());
  });
  it('fails when the claim also changes the name, the planner mark or the code version', async () => {
    for (const roster of [{ name: 'Somebody Else' }, { planner: true }, { authVersion: 5 }, { hidden: true }]) {
      await assertFails(claimBatch(claimer(), 'uGate', 'riv00001', { roster }).commit());
    }
  });
  it('fails when the claim names somebody else as the owner', async () => {
    await assertFails(claimBatch(claimer(), 'uGate', 'riv00001', { roster: { uid: 'uSomeoneElse' } }).commit());
  });
  it('fails with a role that is not on the list', async () => {
    await assertFails(claimBatch(claimer(), 'uGate', 'riv00001', { role: 'Emperor' }).commit());
  });
  it('fails for someone who has not passed the gate', async () => {
    await assertFails(claimBatch(claimer('riv00001', 'uPlain'), 'uPlain', 'riv00001').commit());
  });
  it('fails for a signed-out visitor', async () => {
    await assertFails(updateDoc(doc(dbAs(env, null), 'roster/riv00001'), { claimed: true, uid: 'x', role: 'Fellow' }));
  });
  it('does not make a new member a planner', async () => {
    await assertFails(claimBatch(claimer(), 'uGate', 'riv00001', { member: { planner: true } }).commit());
  });
  it('does not let a member claim a second name', async () => {
    await assertFails(claimBatch(dbAs(env, 'uJane'), 'uJane', 'riv00001').commit());
  });
  it('does not let a hidden name be claimed', async () => {
    await admin((db) => updateDoc(doc(db, 'roster/riv00001'), { hidden: true }));
    await assertFails(claimBatch(claimer(), 'uGate', 'riv00001').commit());
  });

  describe('the account must own the name it claims (it linked that name\'s made-up address)', () => {
    it('fails for an anonymous account that never linked an address', async () => {
      await assertFails(claimBatch(dbAs(env, 'uGate'), 'uGate', 'riv00001').commit());
    });
    it('fails with the address of a different name', async () => {
      await assertFails(claimBatch(claimer('oka00001'), 'uGate', 'riv00001').commit());
    });
    it('fails with an address from an older code version', async () => {
      await admin((db) => updateDoc(doc(db, 'roster/riv00001'), { authVersion: 1 }));
      await assertFails(claimBatch(claimer('riv00001', 'uGate', 0), 'uGate', 'riv00001').commit());
      await assertSucceeds(claimBatch(claimer('riv00001', 'uGate', 1), 'uGate', 'riv00001').commit());
    });
    it('fails with an address that only looks like the right one', async () => {
      for (const email of ['riv00001@heme-team.example.org', 'RIV00001@heme-team.example', 'x-riv00001@heme-team.example', 'riv00001@example.org']) {
        await assertFails(claimBatch(dbAs(env, 'uGate', { email }), 'uGate', 'riv00001').commit());
      }
    });
  });
});

describe('adding yourself under a new name', () => {
  const adder = (personId = 'pat00001', uid = 'uGate') => dbAsLinked(env, uid, personId);

  it('works in one batch', async () => {
    await assertSucceeds(selfAddBatch(adder(), 'uGate', 'pat00001').commit());
  });
  it('fails without the member record', async () => {
    await assertFails(setDoc(doc(adder(), 'roster/pat00001'), selfAddRoster('uGate')));
  });
  it('fails for someone who has not passed the gate', async () => {
    await assertFails(selfAddBatch(adder('pat00001', 'uPlain'), 'uPlain', 'pat00001').commit());
  });
  it('fails with a role that is not on the list', async () => {
    await assertFails(selfAddBatch(adder(), 'uGate', 'pat00001', { roster: { role: 'Emperor' } }).commit());
  });
  it('fails when the new entry is marked as a planner', async () => {
    await assertFails(selfAddBatch(adder(), 'uGate', 'pat00001', { roster: { planner: true } }).commit());
  });
  it('fails when the new entry is not marked as taken by the person adding it', async () => {
    await assertFails(selfAddBatch(adder(), 'uGate', 'pat00001', { roster: { claimed: false, uid: null } }).commit());
    await assertFails(selfAddBatch(adder(), 'uGate', 'pat00001', { roster: { uid: 'uSomeoneElse' } }).commit());
  });
  it('fails with a name that is too short or too long', async () => {
    await assertFails(selfAddBatch(adder(), 'uGate', 'pat00001', { roster: { name: 'A' } }).commit());
    await assertFails(selfAddBatch(adder(), 'uGate', 'pat00001', { roster: { name: 'x'.repeat(81) } }).commit());
  });
  it('fails with an id that is not a plain lowercase code', async () => {
    for (const id of ['PAT00001', 'pat 0001', 'a', 'x'.repeat(40)]) {
      await assertFails(selfAddBatch(adder(id), 'uGate', id).commit());
    }
  });
  it('fails when the new entry carries a code version other than zero', async () => {
    await assertFails(selfAddBatch(adder(), 'uGate', 'pat00001', { roster: { authVersion: 3 } }).commit());
  });
  it('cannot overwrite an existing entry', async () => {
    await assertFails(selfAddBatch(adder('jane0001'), 'uGate', 'jane0001').commit());
    await assertFails(selfAddBatch(adder('riv00001'), 'uGate', 'riv00001').commit());
  });

  describe('the account must own the new name (it linked that name\'s made-up address)', () => {
    it('fails for an anonymous account that never linked an address', async () => {
      await assertFails(selfAddBatch(dbAs(env, 'uGate'), 'uGate', 'pat00001').commit());
    });
    it('fails with the address of some other name', async () => {
      await assertFails(selfAddBatch(adder('pat00002'), 'uGate', 'pat00001').commit());
    });
    it('fails with a reset-version address, because a brand new name starts at version zero', async () => {
      await assertFails(selfAddBatch(dbAsLinked(env, 'uGate', 'pat00001', 1), 'uGate', 'pat00001').commit());
    });
  });

  describe('when adding names has been switched off', () => {
    beforeEach(async () => { await admin((db) => updateDoc(doc(db, 'config/gate'), { selfAdd: false })); });

    it('refuses a new name', async () => {
      await assertFails(selfAddBatch(adder(), 'uGate', 'pat00001').commit());
    });
    it('still lets people claim the names already on the list', async () => {
      await assertSucceeds(claimBatch(dbAsLinked(env, 'uGate', 'riv00001'), 'uGate', 'riv00001').commit());
    });
    it('refuses a new name when the switch is missing altogether', async () => {
      await admin((db) => setDoc(doc(db, 'config/gate'), { word: 'maple-comet-ridge-47' }));
      await assertFails(selfAddBatch(adder(), 'uGate', 'pat00001').commit());
    });
  });
});

describe('resetting a forgotten code (planner)', () => {
  const reset = (db, uid, pid, version = 1) => {
    const b = writeBatch(db);
    b.delete(doc(db, 'members', uid));
    b.update(doc(db, 'roster', pid), { claimed: false, uid: null, authVersion: version, planner: false });
    return b;
  };
  it('lets a planner free a name and remove the old member record', async () => {
    await assertSucceeds(reset(dbAs(env, 'uOkafor'), 'uJane', 'jane0001').commit());
  });
  it('locks the old session out of the content once it is reset', async () => {
    await reset(dbAs(env, 'uOkafor'), 'uJane', 'jane0001').commit();
    await assertFails(getDoc(doc(dbAs(env, 'uJane'), 'cases/case1')));
  });
  it('lets the person claim the name again afterwards, with the new made-up address', async () => {
    await reset(dbAs(env, 'uOkafor'), 'uJane', 'jane0001').commit();
    await assertSucceeds(claimBatch(dbAsLinked(env, 'uGate', 'jane0001', 1), 'uGate', 'jane0001', { role: 'Fellow' }).commit());
  });
  it('is not allowed for an ordinary member', async () => {
    await assertFails(reset(dbAs(env, 'uJane'), 'uAdler', 'adl00001').commit());
  });

  describe('a reset really removes the old account', () => {
    beforeEach(async () => { await reset(dbAs(env, 'uOkafor'), 'uJane', 'jane0001').commit(); });

    it('keeps the old account from claiming the freed name again, though it passed the gate once', async () => {
      await assertFails(claimBatch(dbAsLinked(env, 'uJane', 'jane0001', 0), 'uJane', 'jane0001').commit());
    });
    it('keeps the old account from claiming any other free name', async () => {
      await assertFails(claimBatch(dbAsLinked(env, 'uJane', 'jane0001', 0), 'uJane', 'riv00001').commit());
    });
    it('keeps the old account from adding itself under a new name', async () => {
      await assertFails(selfAddBatch(dbAsLinked(env, 'uJane', 'jane0001', 0), 'uJane', 'pat00001').commit());
    });
  });

  describe('what a planner may and may not do to the code version', () => {
    it('must raise it by exactly one when freeing a name', async () => {
      await assertFails(reset(dbAs(env, 'uOkafor'), 'uJane', 'jane0001', 0).commit());
      await assertFails(reset(dbAs(env, 'uOkafor'), 'uJane', 'jane0001', 2).commit());
    });
    it('must remove the member record in the same step', async () => {
      const db = dbAs(env, 'uOkafor');
      await assertFails(updateDoc(doc(db, 'roster/jane0001'), { claimed: false, uid: null, authVersion: 1, planner: false }));
    });
    it('cannot lower it', async () => {
      await admin((db) => updateDoc(doc(db, 'roster/riv00001'), { authVersion: 3 }));
      await assertFails(updateDoc(doc(dbAs(env, 'uOkafor'), 'roster/riv00001'), { authVersion: 2 }));
    });
    it('may raise it on a name nobody has claimed, to unstick a half-finished sign-up', async () => {
      await assertSucceeds(updateDoc(doc(dbAs(env, 'uOkafor'), 'roster/riv00001'), { authVersion: 1 }));
    });
    it('cannot raise it on a name that is still taken (that would lock its owner out without freeing the name)', async () => {
      await assertFails(updateDoc(doc(dbAs(env, 'uOkafor'), 'roster/jane0001'), { authVersion: 1 }));
    });
    it('cannot mark a free name as taken, or change who owns a taken one', async () => {
      await assertFails(updateDoc(doc(dbAs(env, 'uOkafor'), 'roster/riv00001'), { claimed: true, uid: 'uSomeone' }));
      await assertFails(updateDoc(doc(dbAs(env, 'uOkafor'), 'roster/jane0001'), { uid: 'uSomeoneElse' }));
    });
    it('cannot free a name while leaving an owner on it', async () => {
      await assertFails(updateDoc(doc(dbAs(env, 'uOkafor'), 'roster/jane0001'), { claimed: false }));
    });
  });
});

describe('several writes in one batch cannot be combined into something none of them allows', () => {
  it('a claim cannot carry a change to somebody else\'s entry', async () => {
    const db = dbAsLinked(env, 'uGate', 'riv00001');
    const b = claimBatch(db, 'uGate', 'riv00001');
    b.update(doc(db, 'roster/jane0001'), { role: 'Other' });
    await assertFails(b.commit());
  });
  it('a claim cannot carry a change to the plan', async () => {
    const db = dbAsLinked(env, 'uGate', 'riv00001');
    const b = claimBatch(db, 'uGate', 'riv00001');
    b.update(doc(db, 'plan/event'), { title: 'Mine now' });
    await assertFails(b.commit());
  });
  it('one member record cannot pay for two claimed names', async () => {
    await admin((db) => setDoc(doc(db, 'roster/second0001'), freeName()));
    const db = dbAsLinked(env, 'uGate', 'riv00001');
    const b = claimBatch(db, 'uGate', 'riv00001');
    b.update(doc(db, 'roster/second0001'), { claimed: true, uid: 'uGate', role: 'Fellow' });
    await assertFails(b.commit());
  });
  it('one member record cannot pay for two new names', async () => {
    const db = dbAsLinked(env, 'uGate', 'pat00001');
    const b = selfAddBatch(db, 'uGate', 'pat00001');
    b.set(doc(db, 'roster/pat00002'), selfAddRoster('uGate', { name: 'Pat Two' }));
    await assertFails(b.commit());
  });
  it('a claim cannot be mixed with a new name', async () => {
    const db = dbAsLinked(env, 'uGate', 'riv00001');
    const b = claimBatch(db, 'uGate', 'riv00001');
    b.set(doc(db, 'roster/pat00001'), selfAddRoster('uGate'));
    await assertFails(b.commit());
  });
  it('a whole planner entry cannot be copied over with a full write', async () => {
    const db = dbAsLinked(env, 'uGate', 'oka00001');
    await assertFails(setDoc(doc(db, 'roster/oka00001'), selfAddRoster('uGate', { name: 'Kofi Okafor', planner: true })));
  });
  it('a claim cannot also make the claimant a planner through the roster entry', async () => {
    await assertFails(claimBatch(dbAsLinked(env, 'uGate', 'riv00001'), 'uGate', 'riv00001', { roster: { planner: true } }).commit());
  });
});

describe('what the made-up address looks like (kept in step with the page)', () => {
  it('has no version suffix at version zero and -vN after a reset', () => {
    assert.equal(emailFor('riv00001'), 'riv00001@heme-team.example');
    assert.equal(emailFor('riv00001', 2), 'riv00001-v2@heme-team.example');
  });
});
