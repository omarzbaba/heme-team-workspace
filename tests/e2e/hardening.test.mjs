// Fixes that came out of the security and code reviews. Each test describes something a real person could run into.
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  startHarness, seed, WORD, CODE, passGate, typeWord, pickName, setUpCode, answerFirstRun, finishTour, joinListed,
  go, makePlanner, docFields, listDocs, eventually,
} from './helpers.mjs';
import { setSelfAdd } from '../../scripts/lib/gate.mjs';
import { emulatorTarget } from '../../scripts/lib/seedWriter.mjs';

let h;
before(async () => { h = await startHarness(); });
after(async () => { await h.close(); });
beforeEach(async () => { await seed(); });

const AUTH_API = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key';
const row = (page, name) => page.locator('.person', { hasText: name });
const FIRESTORE = '**/google.firestore.v1.Firestore/**';

/** Makes the sign-in account for a name directly, the way somebody who knows the team word could before the real person gets there. */
async function accountMadeElsewhere(personId, password) {
  const res = await fetch(AUTH_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `${personId}@heme-team.example`, password, returnSecureToken: true }) });
  assert.equal(res.status, 200, 'the test account could not be created');
}

/** A sign-up that stops half way: the sign-in account is made, but saving the name never gets through and the tab is closed. Returns the computer. */
async function interruptedSignUp(name, { code = CODE } = {}) {
  const { page, context } = await h.person();
  await passGate(page, h.url);
  await pickName(page, name);
  await page.route(FIRESTORE, (route) => route.abort());
  await setUpCode(page, { code });
  await page.waitForFunction(() => sessionStorage.getItem('heme.pendingClaim')); // written once the account exists, before the name is taken
  await page.close();
  return context;
}

describe('the team word stays off the computer', () => {
  it('is kept for this browser session only, never in permanent storage', async () => {
    const { page } = await h.person();
    await passGate(page, h.url);
    const stored = await page.evaluate(() => ({ permanent: localStorage.getItem('heme.teamWord'), session: sessionStorage.getItem('heme.teamWord') }));
    assert.equal(stored.permanent, null);
    assert.equal(stored.session, WORD);
  });

  it('is asked for again after signing out, and is gone from storage', async () => {
    const { page } = await h.person();
    await joinListed(page, h.url, 'Dr. Rivera');
    await go(page, 'me');
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await page.getByLabel('Team word').waitFor();
    assert.equal(await page.evaluate(() => sessionStorage.getItem('heme.teamWord')), null);
  });

  it('is really checked: a computer left at the names does not accept a made-up word', async () => {
    const { page } = await h.person();
    await passGate(page, h.url);
    await page.evaluate(() => sessionStorage.removeItem('heme.teamWord')); // the word is forgotten, a passed gate lingers
    await page.reload();
    await page.getByLabel('Team word').waitFor();
    await page.getByLabel('Team word').fill('a made up word');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByText('That team word did not match').waitFor();
    assert.equal(await page.getByRole('heading', { name: 'Who are you?' }).count(), 0);
  });

  it('is taken out of the address bar even when the person is already signed in', async () => {
    const { page } = await h.person();
    await joinListed(page, h.url, 'Dr. Rivera', { remember: true });
    await page.goto(`${h.url}?again=1#join=${WORD}`);
    await page.getByRole('heading', { name: 'Hello, Dr. Rivera' }).waitFor();
    assert.ok(!page.url().includes('join='), 'the word must not stay in the address bar');
    assert.equal(await page.evaluate(() => sessionStorage.getItem('heme.teamWord')), null, 'a signed-in person does not keep the word');
  });

  it('is not passed on to the next person when the one who opened the invitation link signs out', async () => {
    const { page } = await h.person();
    await joinListed(page, h.url, 'Dr. Rivera', { remember: true });
    await page.goto(`${h.url}?again=1#join=${WORD}`);
    await page.getByRole('heading', { name: 'Hello, Dr. Rivera' }).waitFor();
    await go(page, 'me');
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await page.getByLabel('Team word').waitFor();
    assert.equal(await page.getByRole('heading', { name: 'Who are you?' }).count(), 0, 'the next person has to type the word');
  });

  it('is taken out of the address bar, and used, when an invitation link is opened in a page that is already open', async () => {
    const { page } = await h.person();
    await page.goto(h.url);
    await page.getByLabel('Team word').waitFor();
    await page.evaluate((word) => { location.hash = `#join=${word}`; }, WORD); // a change after the hash sign only: the page is not reloaded
    await page.getByRole('heading', { name: 'Who are you?' }).waitFor();
    assert.ok(!page.url().includes('join='), 'the word must not stay in the address bar');
  });
});

describe('a sign-up that stopped halfway', () => {
  it('is finished with the same code when it was started in this browser, with no planner needed', async () => {
    const computer = await interruptedSignUp('Dr. Rivera');
    const page = await h.tab(computer);
    await passGate(page, h.url);
    await pickName(page, 'Dr. Rivera');
    await setUpCode(page);
    await page.getByRole('heading', { name: /Welcome, Dr\. Rivera/ }).waitFor();
    await eventually(async () => {
      assert.equal((await docFields('roster', 'riv00001')).claimed.booleanValue, true);
      assert.equal((await listDocs('members')).length, 1);
      assert.equal(await page.evaluate(() => localStorage.getItem('heme.signUpsStarted')), null, 'a finished sign-up leaves nothing behind');
    });
  });

  it('says so when this browser uses a different code the second time, and the first code still finishes it', async () => {
    const computer = await interruptedSignUp('Dr. Rivera');
    const page = await h.tab(computer);
    await passGate(page, h.url);
    await pickName(page, 'Dr. Rivera');
    await setUpCode(page, { code: 'green fox 99 lamp' });
    await page.getByText(/was started here with a different access code/).waitFor();
    await page.getByLabel('Make an access code').fill(CODE);
    await page.getByLabel('Type it again').fill(CODE);
    await page.getByRole('button', { name: 'Create my access code' }).click();
    await page.getByRole('heading', { name: /Welcome, Dr\. Rivera/ }).waitFor();
  });

  it('is not finished by another browser: an account somebody else made is never taken over, even with the same code', async () => {
    await accountMadeElsewhere('riv00001', CODE);
    const { page } = await h.person();
    await passGate(page, h.url);
    await pickName(page, 'Dr. Rivera');
    await setUpCode(page); // the very same code the other account was made with
    await page.getByText(/unfinished sign-up that was started on another computer or browser/).waitFor();
    assert.equal(await page.getByRole('heading', { name: /Welcome, Dr\. Rivera/ }).count(), 0);
    assert.notEqual((await docFields('roster', 'riv00001')).claimed.booleanValue, true, 'the name must stay free');
    assert.equal((await listDocs('members')).length, 0);
  });

  it('gives a clear message when somebody else made the account, and a planner can reset it', async () => {
    await accountMadeElsewhere('riv00001', 'somebody elses code 1');
    const stuck = await h.person();
    await passGate(stuck.page, h.url);
    await pickName(stuck.page, 'Dr. Rivera');
    await setUpCode(stuck.page);
    await stuck.page.getByText(/unfinished sign-up that was started on another computer or browser/).waitFor();
    assert.equal(await stuck.page.getByRole('heading', { name: 'Your access needs attention' }).count(), 0);

    const planner = await h.person();
    await joinListed(planner.page, h.url, 'Dr. Okafor');
    await makePlanner('oka00001');
    await go(planner.page, 'team');
    planner.page.on('dialog', (d) => d.accept());
    await row(planner.page, 'Dr. Rivera').getByRole('button', { name: /^Manage/ }).click();
    await planner.page.getByRole('button', { name: 'Reset sign-up' }).click();
    await planner.page.getByRole('dialog').waitFor({ state: 'detached' });

    await stuck.page.getByRole('button', { name: /Choose another name/ }).click();
    await pickName(stuck.page, 'Dr. Rivera');
    await setUpCode(stuck.page);
    await stuck.page.getByRole('heading', { name: /Welcome, Dr\. Rivera/ }).waitFor();
    await eventually(async () => assert.equal((await docFields('roster', 'riv00001')).authVersion.integerValue, '1'));
  });

  it('leaves nothing stored for good after a sign-up that went through', async () => {
    const { page } = await h.person();
    await joinListed(page, h.url, 'Dr. Rivera');
    await eventually(async () => assert.equal(await page.evaluate(() => localStorage.getItem('heme.signUpsStarted')), null));
  });

  it('shows a taken name as taken after going back to the list', async () => {
    const early = await h.person();
    await passGate(early.page, h.url);
    await pickName(early.page, 'Dr. Rivera');
    const other = await h.person();
    await joinListed(other.page, h.url, 'Dr. Rivera');
    await early.page.getByRole('button', { name: /Choose another name/ }).click();
    await early.page.locator('.namebtn', { hasText: 'Dr. Rivera' }).getByText('Fellow').waitFor();
  });
});

/** On the list of names: ask to be added as a new name. */
async function tryToAddNewName(page, name = 'Dr. Lee Park') {
  await page.getByRole('button', { name: 'My name is not on the list' }).click();
  await page.getByRole('heading', { name: 'Add your name' }).waitFor();
  await page.getByLabel('Your name').fill(name);
  await page.getByLabel('Your role').selectOption('Fellow');
  await page.getByLabel('Make an access code').fill(CODE);
  await page.getByLabel('Type it again').fill(CODE);
  await page.getByRole('button', { name: 'Add me and create my access code' }).click();
}

describe('when new names are switched off', () => {
  it('says so plainly, leaves no broken screen behind, and listed names still work', async () => {
    await setSelfAdd(emulatorTarget(), false);
    const { page } = await h.person();
    await passGate(page, h.url);
    await tryToAddNewName(page);
    await page.getByRole('heading', { name: 'Who are you?' }).waitFor();
    await page.getByText(/Adding new names is closed right now/).waitFor();
    assert.equal(await page.getByRole('heading', { name: 'Your access needs attention' }).count(), 0);
    await pickName(page, 'Dr. Rivera');
    await setUpCode(page);
    await page.getByRole('heading', { name: /Welcome, Dr\. Rivera/ }).waitFor();
  });

  it('does the same on a slow computer, where making and undoing the sign-in land in one redraw', async () => {
    await setSelfAdd(emulatorTarget(), false);
    const { page } = await h.person();
    // The short "opening" screen between the two steps is then never drawn, and the page must not be left on the form with no sign-in behind it.
    await page.addInitScript(() => {
      const redraw = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (callback) => setTimeout(() => redraw(callback), 600);
    });
    await passGate(page, h.url);
    await tryToAddNewName(page);
    await page.getByRole('heading', { name: 'Who are you?' }).waitFor();
    await page.getByText(/Adding new names is closed right now/).waitFor();
    await pickName(page, 'Dr. Rivera');
    await setUpCode(page);
    await page.getByRole('heading', { name: /Welcome, Dr\. Rivera/ }).waitFor();
  });
});

describe('connection trouble', () => {
  it('shows "opening", not "your access needs attention", when the database cannot be reached on load', async () => {
    const { page } = await h.person();
    await joinListed(page, h.url, 'Dr. Rivera', { remember: true });
    await page.route(FIRESTORE, (route) => route.abort());
    await page.reload();
    await page.waitForTimeout(3500);
    assert.equal(await page.getByRole('heading', { name: 'Your access needs attention' }).count(), 0);
    assert.ok(await page.getByText(/Opening/).count() > 0);
    await page.unroute(FIRESTORE);
    await page.getByRole('heading', { name: 'Hello, Dr. Rivera' }).waitFor({ timeout: 45000 });
  });

  it('tells the person when the computer goes offline, and stops when it is back', async () => {
    const { page, context } = await h.person();
    await joinListed(page, h.url, 'Dr. Rivera');
    await context.setOffline(true);
    await page.getByText(/You are offline/).waitFor();
    await context.setOffline(false);
    await page.getByText(/You are offline/).waitFor({ state: 'hidden' });
  });
});

/** Makes the browser behave as it does when site data is blocked: even looking at the storage throws. */
const blockStorage = (context, ...names) => context.addInitScript((blocked) => {
  for (const name of blocked) {
    Object.defineProperty(window, name, { configurable: true, get() { throw new DOMException('Access is denied for this document.', 'SecurityError'); } });
  }
}, names);

describe('a browser that blocks site data', () => {
  it('says so plainly at the team word, instead of "something went wrong"', async () => {
    const { page, context } = await h.person();
    await blockStorage(context, 'sessionStorage', 'localStorage');
    await page.goto(h.url);
    await page.getByLabel('Team word').fill(WORD);
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByText(/blocking the site data/).waitFor();
    assert.equal(await page.getByText(/Something went wrong/).count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Continue' }).isEnabled(), true, 'the person can still try again after allowing site data');
  });

  it('still lets someone join when only the long-lasting storage is blocked', async () => {
    const { page, context } = await h.person();
    await blockStorage(context, 'localStorage');
    await joinListed(page, h.url, 'Dr. Rivera');
    assert.deepEqual(page.problems, []);
  });
});

describe('notes', () => {
  it('empties the box at once and posts only one note, even on a slow connection', async () => {
    const { page } = await h.person();
    await joinListed(page, h.url, 'Dr. Rivera');
    await go(page, 'cases/1');
    await page.getByRole('heading', { name: 'Diagnosis 1' }).waitFor();
    await page.route(FIRESTORE, async (route) => {
      if (route.request().url().includes('/Write/')) await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue().catch(() => {}); // the page may have moved on while the request was held back
    });
    await page.getByLabel('Write a note').fill('A slow note');
    await page.getByRole('button', { name: 'Add note' }).click();
    await eventually(async () => assert.equal(await page.getByLabel('Write a note').inputValue(), ''), { timeout: 800 });
    assert.equal(await page.getByRole('button', { name: 'Add note' }).isDisabled(), true, 'a second tap must not post again');
    await page.unroute(FIRESTORE);
    await eventually(async () => assert.equal((await listDocs('notes')).length, 1), { timeout: 15000 });
  });

  it('does not carry an unsent note from one person to the next on the same computer', async () => {
    const { page } = await h.person();
    await joinListed(page, h.url, 'Dr. Rivera');
    await go(page, 'cases/1');
    await page.getByLabel('Write a note').fill('A half-written private thought');
    await go(page, 'me');
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await typeWord(page);
    await pickName(page, 'Dr. Okafor');
    await setUpCode(page);
    await answerFirstRun(page);
    await finishTour(page);
    await go(page, 'cases/1');
    await page.getByRole('heading', { name: 'Diagnosis 1' }).waitFor();
    assert.equal(await page.getByLabel('Write a note').inputValue(), '');
  });

  it('removes characters nobody can see before saving a note', async () => {
    const { page } = await h.person();
    await joinListed(page, h.url, 'Dr. Rivera');
    await go(page, 'cases/1');
    await page.getByLabel('Write a note').fill('Hello‮ there​');
    await page.getByRole('button', { name: 'Add note' }).click();
    await eventually(async () => {
      const [note] = await listDocs('notes');
      assert.equal(note.fields.text.stringValue, 'Hello there');
    });
  });
});

describe('comments on the answers', () => {
  it('lose the characters nobody can see when they are saved with the first-time questions', async () => {
    const { page } = await h.person();
    await passGate(page, h.url);
    await pickName(page, 'Dr. Rivera');
    await setUpCode(page);
    await answerFirstRun(page, { comment: 'Fine​ with me‮' });
    await eventually(async () => {
      const [member] = await listDocs('members');
      assert.equal(member.fields.comment.stringValue, 'Fine with me');
    });
  });

  it('lose them as well when the answers are changed later', async () => {
    const { page } = await h.person();
    await joinListed(page, h.url, 'Dr. Rivera');
    await go(page, 'me');
    await page.getByRole('button', { name: 'Change my answers' }).click();
    await page.getByRole('dialog').getByLabel(/Anything we should know/).fill('Later⁠ note‏');
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    await eventually(async () => {
      const [member] = await listDocs('members');
      assert.equal(member.fields.comment.stringValue, 'Later note');
    });
  });
});

describe('windows and pages', () => {
  it('does not close an edit window when a tap lands in its margin, but does when it lands outside', async () => {
    const { page } = await h.person();
    await joinListed(page, h.url, 'Dr. Rivera');
    await go(page, 'me');
    await page.getByRole('button', { name: 'Change my answers' }).click();
    const dialog = page.getByRole('dialog');
    const box = await dialog.boundingBox();
    await page.mouse.click(box.x + 8, box.y + box.height / 2);
    assert.equal(await dialog.isVisible(), true, 'a tap in the margin must not close the window');
    await page.mouse.click(box.x - 30, box.y + 30);
    await dialog.waitFor({ state: 'detached' });
  });

  it('opens an edit window with the cursor in its first field', async () => {
    const { page } = await h.person();
    await joinListed(page, h.url, 'Dr. Rivera');
    await go(page, 'me');
    await page.getByRole('button', { name: 'Change my name and role' }).click();
    await page.getByRole('dialog').getByLabel('Your name').waitFor();
    assert.equal(await page.evaluate(() => document.activeElement?.id === document.querySelector('dialog label[for]')?.getAttribute('for')), true);
  });

  it('keeps the map where it was scrolled when somebody else saves something', async () => {
    const a = await h.person({ width: 800, height: 800 }); // wide enough for the grid, which a phone replaces with a list
    const b = await h.person();
    await joinListed(a.page, h.url, 'Dr. Rivera');
    await joinListed(b.page, h.url, 'Dr. Okafor');
    await go(a.page, 'map');
    await a.page.locator('.mapwrap').waitFor();
    // Make the grid wider than the screen so there is something to scroll. A stylesheet built in script is not an inline style, so the page's policy allows it, and it survives the redraw.
    await a.page.evaluate(() => { const sheet = new CSSStyleSheet(); sheet.replaceSync('.map { min-width: 1400px; }'); document.adoptedStyleSheets = [sheet]; });
    await a.page.evaluate(() => { const wrap = document.querySelector('.mapwrap'); wrap.scrollLeft = 300; wrap.dataset.old = 'yes'; });
    await go(b.page, 'cases/2');
    await b.page.getByLabel('Write a note').fill('Something new');
    await b.page.getByRole('button', { name: 'Add note' }).click();
    await a.page.waitForFunction(() => document.querySelector('.mapwrap') && !document.querySelector('.mapwrap').dataset.old);
    assert.equal(await a.page.evaluate(() => document.querySelector('.mapwrap').scrollLeft), 300);
  });

  it('shows nothing when the workspace is loaded inside another page', async () => {
    const { page } = await h.person();
    await page.setContent(`<iframe id="inner" src="${h.url}" width="800" height="600"></iframe>`);
    const frame = await (await page.waitForSelector('#inner')).contentFrame();
    await frame.waitForLoadState('load');
    await page.waitForTimeout(800);
    assert.equal(await frame.locator('.access-card').count(), 0);
    assert.equal(await frame.locator('input').count(), 0);
  });
});
