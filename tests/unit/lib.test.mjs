import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { emailFor, EMAIL_DOMAIN } from '../../src/lib/emailFor.js';
import { normalizeCode, checkCode, checkName, findSimilarName, newPersonId, sortRoster, nameMatches, stripInvisible, cleanText, CODE_MIN, CODE_EXAMPLE } from '../../src/lib/validate.js';
import { buildMap, readiness } from '../../src/lib/mapModel.js';
import { formatLongDate, formatShortDate, addDays, daysBetween, dueStatus, dueDateFor } from '../../src/lib/dates.js';
import { derivePhase } from '../../src/lib/phase.js';
import { parseRoute, hrefFor } from '../../src/lib/router.js';

describe('emailFor', () => {
  it('builds a plain address from the person id', () => {
    assert.equal(emailFor('riv00001', 0), `riv00001@${EMAIL_DOMAIN}`);
  });
  it('adds the code version once a planner has reset the code', () => {
    assert.equal(emailFor('riv00001', 2), `riv00001-v2@${EMAIL_DOMAIN}`);
  });
  it('treats a missing version as zero', () => {
    assert.equal(emailFor('riv00001'), `riv00001@${EMAIL_DOMAIN}`);
  });
  it('refuses an id that is not a plain lowercase code', () => {
    assert.throws(() => emailFor('Riv 1', 0));
    assert.throws(() => emailFor('', 0));
  });
});

describe('access codes', () => {
  it('trims, lowercases and collapses spaces', () => {
    assert.equal(normalizeCode('  Blue   Heron  7 '), 'blue heron 7');
  });
  it('accepts ten or more ordinary characters', () => {
    assert.equal(CODE_MIN, 10);
    assert.deepEqual(checkCode('heron77777'), { ok: true });
    assert.deepEqual(checkCode('blue heron 7'), { ok: true });
  });
  it('asks for at least ten characters', () => {
    for (const short of ['abc12', 'heron7', 'abc123456', 'heron7777']) {
      const r = checkCode(short);
      assert.equal(r.ok, false, short);
      assert.match(r.message, /10/);
    }
  });
  it('refuses very common, repeated or patterned codes', () => {
    const bad = ['1234567890', 'passwordpassword', 'password12', 'qwertyuiop', 'aaaaaaaaaa', '1111111111', 'abcdefghij', 'iloveyou12', 'xyxyxyxyxyxy', '0123456789', 'hematology1', 'letmein1234', 'workshop123'];
    for (const code of bad) assert.equal(checkCode(code).ok, false, code);
  });
  it('refuses a code that contains the person\'s own name', () => {
    assert.equal(checkCode('rivera 2027 blue', { avoid: ['Dr. Rivera'] }).ok, false);
    assert.match(checkCode('Rivera2027blue', { avoid: ['Dr. Rivera'] }).message, /own name/);
    assert.equal(checkCode('blue heron 777', { avoid: ['Dr. Rivera'] }).ok, true);
  });
  it('ignores very short parts of a name, such as an initial or a title', () => {
    assert.equal(checkCode('blue heron 7 doc', { avoid: ['Dr. J. Lee'] }).ok, true);
  });
  it('still accepts a code made of a few real words and a number', () => {
    for (const code of ['copper kettle 31', 'falcon-2027-x', 'Heron blue 7777']) assert.equal(checkCode(code).ok, true, code);
  });
  it('refuses the example shown in the hint, because people copy it and anyone could then guess it', () => {
    assert.equal(checkCode(CODE_EXAMPLE).ok, false);
    assert.equal(checkCode(`  ${CODE_EXAMPLE.toUpperCase().replace(/ /g, '   ')} `).ok, false);
    assert.match(checkCode(CODE_EXAMPLE).message, /example/i);
    assert.equal(checkCode(`${CODE_EXAMPLE} again`).ok, true, 'only the example itself is refused');
  });
  it('counts the code after spaces are tidied, so padding cannot make a short code long', () => {
    assert.equal(checkCode('   abc123   ').ok, false);
  });
  it('refuses a code that is far too long', () => {
    assert.equal(checkCode('x'.repeat(65) + 'y').ok, false);
  });
});

describe('names', () => {
  it('trims and collapses spaces', () => {
    assert.deepEqual(checkName('  Pat   Lee '), { ok: true, value: 'Pat Lee' });
  });
  it('wants at least two characters and at most eighty', () => {
    assert.equal(checkName('A').ok, false);
    assert.equal(checkName('x'.repeat(81)).ok, false);
    assert.equal(checkName('   ').ok, false);
  });
  it('finds a name already on the list, ignoring case, titles and punctuation', () => {
    const roster = [{ id: 'riv00001', name: 'Dr. Rivera' }, { id: 'oka00001', name: 'Dr. Okafor' }];
    assert.equal(findSimilarName('dr rivera', roster)?.id, 'riv00001');
    assert.equal(findSimilarName('Rivera', roster)?.id, 'riv00001');
    assert.equal(findSimilarName('Pat Lee', roster), null);
  });
  it('finds a name even when accents differ', () => {
    const roster = [{ id: 'nun00001', name: 'Dr. José Núñez' }];
    assert.equal(findSimilarName('Jose Nunez', roster)?.id, 'nun00001');
    assert.equal(findSimilarName('nunez', roster)?.id, 'nun00001');
  });
  it('does not mistake the surname Do for a title, or call two different people twins', () => {
    const roster = [{ id: 'do000001', name: 'Dr. Linh Do' }];
    assert.equal(findSimilarName('Ann Linh', roster), null);
    assert.equal(findSimilarName('Linh Do', roster)?.id, 'do000001');
  });
  it('matches the picker search without caring about accents or capitals', () => {
    assert.equal(nameMatches('nunez', 'Dr. José Núñez'), true);
    assert.equal(nameMatches('JOSE', 'Dr. José Núñez'), true);
    assert.equal(nameMatches('oberg', 'Anna Öberg'), true);
    assert.equal(nameMatches('smith', 'Dr. José Núñez'), false);
    assert.equal(nameMatches('', 'Anyone'), true);
  });
  it('sorts accented and titled names under the right letter', () => {
    const roster = [{ name: 'Anna Öberg' }, { name: 'Dr. Linh Do' }, { name: 'Dr. José Núñez' }, { name: 'Pat Adams' }, { name: 'Sam Nolan' }];
    assert.deepEqual(sortRoster(roster).map((r) => r.name), ['Pat Adams', 'Dr. Linh Do', 'Sam Nolan', 'Dr. José Núñez', 'Anna Öberg']);
  });
  it('removes characters nobody can see, which could be used to make two names look alike', () => {
    const sneaky = 'Dr.\u202E Le\u200Be\u00AD';
    assert.equal(stripInvisible(sneaky), 'Dr. Lee');
    assert.deepEqual(checkName('Pat\u200B Lee'), { ok: true, value: 'Pat Lee' });
    assert.equal(stripInvisible('Line one\nLine two\tend'), 'Line one\nLine two\tend');
  });
  it('refuses a name that is nothing but invisible characters', () => {
    assert.equal(checkName('\u200B\u200B\u200B').ok, false);
  });
  it('also removes the blank-looking fillers and deprecated formatting characters', () => {
    const fillers = ['\u3164', '\uFFA0', '\u115F', '\u1160', '\u2800', '\u034F', '\u180E', '\u17B4', '\u17B5', '\u206A', '\u206B', '\u206C', '\u206D', '\u206E', '\u206F'];
    for (const filler of fillers) assert.equal(stripInvisible(`Pat${filler} Lee`), 'Pat Lee', `U+${filler.codePointAt(0).toString(16).toUpperCase()}`);
    assert.equal(checkName('\u3164\u3164').ok, false, 'a name made only of fillers is empty');
  });
  it('keeps the two joiners that some scripts need to spell a name', () => {
    assert.equal(stripInvisible('\u0915\u094D\u200D\u0937'), '\u0915\u094D\u200D\u0937');
    assert.equal(stripInvisible('a\u200Cb'), 'a\u200Cb');
  });
  it('cleans free text (comments) the same way and trims it', () => {
    assert.equal(cleanText('  Weekends\u3164 are\u200B fine \u202E '), 'Weekends are fine');
    assert.equal(cleanText(undefined), '');
    assert.equal(cleanText('line one\nline two'), 'line one\nline two');
  });
  it('sorts by the last word of the name, then the full name', () => {
    const roster = [{ name: 'Dr. Rivera' }, { name: 'Dr. Adler' }, { name: 'Kofi Okafor' }];
    assert.deepEqual(sortRoster(roster).map((r) => r.name), ['Dr. Adler', 'Kofi Okafor', 'Dr. Rivera']);
  });
  it('does not change the list it was given', () => {
    const roster = Object.freeze([Object.freeze({ name: 'B' }), Object.freeze({ name: 'A' })]);
    assert.doesNotThrow(() => sortRoster(roster));
  });
});

describe('person ids', () => {
  it('makes a 10 character lowercase code that fits the rules', () => {
    const id = newPersonId();
    assert.match(id, /^[a-z0-9]{10}$/);
  });
  it('does not repeat', () => {
    assert.notEqual(newPersonId(), newPersonId());
  });
});

describe('the map', () => {
  const cases = [{ n: 2, id: 'case2', keyStation: 1 }, { n: 1, id: 'case1', keyStation: 2 }];
  const stations = [{ n: 2, id: 'station2' }, { n: 1, id: 'station1' }];
  const cells = [
    { id: 'c1s1', caseN: 1, stationN: 1, piece: 'Giant oval red cells', short: 'Six lobes' },
    { id: 'c1s2', caseN: 1, stationN: 2, piece: '   ', short: '' },
    { id: 'c2s1', caseN: 2, stationN: 1, piece: 'Blasts', short: 'Blasts' },
  ];
  it('orders cases and stations by number and fills every cell', () => {
    const m = buildMap(cases, stations, cells);
    assert.deepEqual(m.rows.map((r) => r.case.n), [1, 2]);
    assert.deepEqual(m.columns.map((s) => s.n), [1, 2]);
    assert.equal(m.rows[0].cells.length, 2);
  });
  it('marks the key piece of each case', () => {
    const m = buildMap(cases, stations, cells);
    assert.deepEqual(m.rows[0].cells.map((c) => c.isKey), [false, true]);
    assert.deepEqual(m.rows[1].cells.map((c) => c.isKey), [true, false]);
  });
  it('counts filled cells and gaps, treating blank text and missing cells as gaps', () => {
    const m = buildMap(cases, stations, cells);
    assert.deepEqual(m.counts, { total: 4, filled: 2, gaps: 2 });
    assert.equal(m.rows[1].cells[1].cell, null);
  });
  it('does not change its inputs', () => {
    const c = Object.freeze(cases.map(Object.freeze));
    const s = Object.freeze(stations.map(Object.freeze));
    const k = Object.freeze(cells.map(Object.freeze));
    assert.doesNotThrow(() => buildMap(c, s, k));
  });
});

describe('how complete a case is', () => {
  it('says Ready when every station has a piece written', () => {
    assert.deepEqual(readiness(5, 5), { text: 'Ready', kind: 'good' });
  });
  it('says how many are written while some are missing', () => {
    assert.deepEqual(readiness(3, 5), { text: '3 of 5 written', kind: 'warn' });
    assert.deepEqual(readiness(0, 5), { text: '0 of 5 written', kind: 'warn' });
  });
  it('says nothing when there are no stations to count', () => {
    assert.equal(readiness(0, 0), null);
  });
});

describe('dates', () => {
  it('writes a Saturday in full', () => {
    assert.equal(formatLongDate('2027-04-10'), 'Saturday, April 10, 2027');
    assert.equal(formatLongDate('2027-05-01'), 'Saturday, May 1, 2027');
  });
  it('writes a short date', () => {
    assert.equal(formatShortDate('2026-12-18'), 'Fri, Dec 18');
  });
  it('adds days across month ends and counts them back', () => {
    assert.equal(addDays('2027-04-10', -113), '2026-12-18');
    assert.equal(addDays('2027-04-10', 21), '2027-05-01');
    assert.equal(daysBetween('2026-12-03', '2026-12-18'), 15);
  });
  it('turns a deadline offset into a date for the working date', () => {
    assert.equal(dueDateFor('2027-04-10', -92), '2027-01-08');
  });
  it('labels a deadline relative to today', () => {
    assert.equal(dueStatus('2026-12-01', '2026-12-03'), 'overdue');
    assert.equal(dueStatus('2026-12-05', '2026-12-03'), 'week');
    assert.equal(dueStatus('2026-12-20', '2026-12-03'), 'soon');
    assert.equal(dueStatus('2027-03-01', '2026-12-03'), 'later');
    assert.equal(dueStatus('2026-12-03', '2026-12-03'), 'week');
  });
});

describe('which screens to show', () => {
  const base = { authReady: true, user: { isAnonymous: false }, memberLoaded: true, member: { onboardedAt: 1 } };
  it('waits for the sign-in library first', () => assert.equal(derivePhase({ ...base, authReady: false }), 'boot'));
  it('shows the access screens to nobody or an anonymous visitor', () => {
    assert.equal(derivePhase({ ...base, user: null }), 'access');
    assert.equal(derivePhase({ ...base, user: { isAnonymous: true } }), 'access');
  });
  it('waits for the member record of a signed-in person', () => assert.equal(derivePhase({ ...base, memberLoaded: false }), 'loading'));
  it('catches a signed-in person who has no member record', () => assert.equal(derivePhase({ ...base, member: null }), 'orphan'));
  it('sends a new member to the first-time questions', () => assert.equal(derivePhase({ ...base, member: {} }), 'firstRun'));
  it('opens the workspace for everyone else', () => assert.equal(derivePhase(base), 'app'));
});

describe('routes', () => {
  it('reads each page from the address', () => {
    assert.deepEqual(parseRoute(''), { name: 'home' });
    assert.deepEqual(parseRoute('#/'), { name: 'home' });
    assert.deepEqual(parseRoute('#/cases'), { name: 'cases' });
    assert.deepEqual(parseRoute('#/cases/3'), { name: 'case', id: '3' });
    assert.deepEqual(parseRoute('#/stations/2'), { name: 'station', id: '2' });
    for (const p of ['map', 'plan', 'team', 'me']) assert.deepEqual(parseRoute(`#/${p}`), { name: p });
  });
  it('falls back to home for anything unknown', () => assert.deepEqual(parseRoute('#/nope/1'), { name: 'home' }));
  it('builds addresses', () => {
    assert.equal(hrefFor('home'), '#/');
    assert.equal(hrefFor('cases', 4), '#/cases/4');
    assert.equal(hrefFor('map'), '#/map');
  });
});
