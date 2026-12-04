// Shared set-up for the browser tests: a static server for dist-emulator/, a browser, a fresh emulator database, and small user flows.
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../../scripts/static-server.mjs';
import { buildSeed } from '../../scripts/lib/seedData.mjs';
import { writeDocs, emulatorTarget } from '../../scripts/lib/seedWriter.mjs';
import { setPlanner } from '../../scripts/lib/promote.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const WORD = 'test-word-12';
export const CODE = 'blue heron 7';
export const ROSTER = [{ id: 'adl00001', name: 'Dr. Adler' }, { id: 'riv00001', name: 'Dr. Rivera' }, { id: 'oka00001', name: 'Dr. Okafor' }];
const target = emulatorTarget();

/** Five invented cases across five invented stations, so the map has its full 5 x 5 shape. */
export function fakePlan() {
  const stations = [1, 2, 3, 4, 5].map((n) => ({ n, short: `Station ${n}`, name: `Station number ${n}`, kind: 'Kind', lead: `Lead ${n}`, see: [`See ${n}`], prep: [`Prep ${n}`], push: `Adds ${n}` }));
  const cases = [1, 2, 3, 4, 5].map((n) => ({
    n, dx: `Diagnosis ${n}`, who: `Patient ${n}`, looks: `Looks like ${n}`, answer: `Answer ${n}`, intro: `Story ${n}`, key: ((n + 1) % 5) + 1,
    pieces: stations.map((s) => `Piece ${n}-${s.n}`), short: stations.map((s) => `Label ${n}-${s.n}`), file: [`File ${n}`],
  }));
  return {
    event: { title: 'Test day', org: 'Test', hours: '8:30 to 2:30', workingDate: '2027-04-10', backupDate: '2027-05-01' },
    schedule: [{ t: '8:30', min: 30, name: 'Doors open', detail: 'Coffee.', where: 'Room A', lead: 'Dr. A' }],
    stations, cases,
    gates: [{ id: 'g1', name: 'Decide', offset: -113, note: 'Date and cases' }, { id: 'g2', name: 'Draft', offset: -78, note: 'Cases drafted' }],
    objectives: [['Identify', 'the normal cells.', 'Station 1']],
  };
}

export async function resetEmulators() {
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/demo-heme/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/demo-heme/accounts`, { method: 'DELETE' });
}

export async function seed({ word = WORD, roster = ROSTER } = {}) {
  await resetEmulators();
  await writeDocs(target, buildSeed(fakePlan(), { word, roster }).docs, { overwrite: true });
}

async function openPage(context) {
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.problems = [];
  page.on('pageerror', (e) => page.problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') page.problems.push(`console: ${m.text()}`); });
  return page;
}

export async function startHarness() {
  const server = await serve(path.join(root, 'dist-emulator'));
  const browser = await chromium.launch();
  const contexts = [];
  return {
    url: `http://127.0.0.1:${server.port}/`,
    browser,
    /** A separate "computer": its own storage, as if another person were using it. */
    async person(viewport = { width: 1100, height: 900 }) {
      const context = await browser.newContext({ viewport });
      contexts.push(context);
      return { page: await openPage(context), context };
    },
    /** A new tab on the same "computer": it shares what is stored for good, but not what lasts for one tab only. */
    tab: openPage,
    async close() { await Promise.all(contexts.map((c) => c.close())); await browser.close(); await server.close(); },
  };
}

// ---- small flows ----
export async function passGate(page, url, word = WORD) {
  await page.goto(url);
  await typeWord(page, word);
}

/** On the word screen: type the team word and arrive at the list of names. */
export async function typeWord(page, word = WORD) {
  await page.getByLabel('Team word').fill(word);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('heading', { name: 'Who are you?' }).waitFor();
}

export const pickName = (page, name) => page.locator('.namebtn', { hasText: name }).click();

export async function setUpCode(page, { role = 'Fellow', code = CODE, remember = false } = {}) {
  await page.getByLabel('Your role').selectOption(role);
  await page.getByLabel('Make an access code').fill(code);
  await page.getByLabel('Type it again').fill(code);
  if (remember) await page.getByLabel('Keep me signed in on this computer').check();
  await page.getByRole('button', { name: 'Create my access code' }).click();
}

export async function answerFirstRun(page, { interest = 'Yes, count me in', apr = 'Yes', may = 'Maybe', comment = '' } = {}) {
  await page.getByRole('button', { name: interest }).click();
  await page.getByRole('group', { name: /Leading date/ }).locator('label', { hasText: apr }).click();
  await page.getByRole('group', { name: /Backup date/ }).locator('label', { hasText: may }).click();
  if (comment) await page.getByLabel(/Anything we should know/).fill(comment);
  await page.getByRole('button', { name: 'Continue' }).click();
}

export async function finishTour(page) {
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  for (let i = 0; i < 4; i += 1) await dialog.getByRole('button', { name: 'Next' }).click();
  await dialog.getByRole('button', { name: 'Start' }).click();
  await dialog.waitFor({ state: 'detached' });
}

/** Whole journey for a listed name: team word, pick, make a code, first-time questions, walkthrough. Ends on the home page. */
export async function joinListed(page, url, name, options = {}) {
  await passGate(page, url);
  await pickName(page, name);
  await setUpCode(page, options);
  await answerFirstRun(page, options.answers);
  await finishTour(page);
  await page.getByRole('heading', { name: new RegExp(`Hello, ${name}`) }).waitFor();
}

export async function signInWithCode(page, url, name, code = CODE, { remember = false } = {}) {
  await passGate(page, url);
  await pickName(page, name);
  await page.getByLabel('Your access code').fill(code);
  if (remember) await page.getByLabel('Keep me signed in on this computer').check();
  await page.getByRole('button', { name: 'Sign in' }).click();
}

// ---- administrator helpers (rules do not apply) ----
export async function listDocs(collection) {
  const res = await fetch(`http://127.0.0.1:8080/v1/projects/demo-heme/databases/(default)/documents/${collection}?pageSize=300`, { headers: { Authorization: 'Bearer owner' } });
  const { documents = [] } = await res.json();
  return documents.map((d) => ({ id: d.name.split('/').pop(), fields: d.fields }));
}
/** Makes a signed-in person a planner the way an administrator does (the page itself never can). */
export const makePlanner = (personId) => setPlanner(target, personId, true);

/** Retries a check until it passes, for things that are saved a moment after the screen changes. */
export async function eventually(check, { timeout = 6000, interval = 100 } = {}) {
  const deadline = Date.now() + timeout;
  for (;;) {
    try { return await check(); } catch (err) {
      if (Date.now() > deadline) throw err;
      await new Promise((resolve) => setTimeout(resolve, interval));
    }
  }
}

export const go = (page, route) => page.evaluate((r) => { location.hash = `#/${r}`; }, route);

/** Two people who have both finished joining, each on their own "computer". */
export async function twoPeople(h, first = 'Dr. Rivera', second = 'Dr. Okafor') {
  const a = await h.person();
  const b = await h.person();
  await joinListed(a.page, h.url, first);
  await joinListed(b.page, h.url, second);
  return { a: a.page, b: b.page };
}

export async function docFields(collection, id) {
  const doc = (await listDocs(collection)).find((d) => d.id === id);
  return doc?.fields ?? null;
}
