// The headline of the network check. It must never read "Ready" while a needed row is still undecided.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { verdictOf } from '../../src/nettest/verdict.js';

const CHECKS = [
  { id: 'a', critical: true, label: 'Sign-in service' },
  { id: 'b', critical: true, label: 'Database through the real library' },
  { id: 'c', label: 'claude.ai' },
];
const results = (entries) => new Map(Object.entries(entries));

describe('network check headline', () => {
  it('says to wait until every needed row has a result', () => {
    assert.equal(verdictOf(CHECKS, results({ a: { ok: true } })).cls, 'run');
  });
  it('is green only when every needed row is open', () => {
    const v = verdictOf(CHECKS, results({ a: { ok: true }, b: { ok: true } }));
    assert.equal(v.cls, 'ok');
    assert.equal(v.title, 'Ready');
  });
  it('is amber and names the undecided row when a needed row proves nothing', () => {
    const v = verdictOf(CHECKS, results({ a: { ok: true }, b: { ok: null } }));
    assert.equal(v.cls, 'partial');
    assert.equal(v.title, 'Partly checked');
    assert.match(v.text, /Database through the real library/);
  });
  it('is red and names the blocked row, even when another row is undecided', () => {
    const v = verdictOf(CHECKS, results({ a: { ok: false }, b: { ok: null } }));
    assert.equal(v.cls, 'bad');
    assert.match(v.text, /Sign-in service/);
  });
  it('ignores rows that are only there for comparison', () => {
    const v = verdictOf(CHECKS, results({ a: { ok: true }, b: { ok: true }, c: { ok: false } }));
    assert.equal(v.cls, 'ok');
  });
});
