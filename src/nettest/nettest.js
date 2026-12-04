// Network check for the team workspace.
// It answers one question: can this computer reach Google's sign-in and database services?
// Every request uses fake keys, so nothing personal is sent and nothing is saved.
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { initializeFirestore, doc, getDoc, setLogLevel } from 'firebase/firestore';
import { verdictOf as decide } from './verdict.js';

setLogLevel('silent');

const TIMEOUT_MS = 15000;
const FAKE = { apiKey: 'nettest-fake-key', projectId: 'nettest-fake-project', authDomain: 'nettest-fake-project.firebaseapp.com' };
// A server answer, even an error, proves the route is open. Only "no answer" means blocked.
const SERVER_ANSWERED_FIRESTORE = ['permission-denied', 'invalid-argument', 'not-found', 'failed-precondition', 'unauthenticated', 'resource-exhausted'];

const withTimeout = (promise, ms, label) =>
  Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error(`${label} timed out after ${ms / 1000} s`)), ms))]);

async function restProbe(url, init) {
  const started = performance.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, mode: 'cors', cache: 'no-store', signal: ctrl.signal });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not JSON: probably a filter page */ }
    const ms = Math.round(performance.now() - started);
    if (json && json.error) return { ok: true, detail: `Google answered (HTTP ${res.status}) in ${ms} ms` };
    return { ok: false, detail: `Something answered (HTTP ${res.status}) but it was not Google. A filter page is likely.` };
  } catch (err) {
    return { ok: false, detail: `No answer: ${err.name === 'AbortError' ? 'timed out' : err.message}` };
  } finally {
    clearTimeout(timer);
  }
}

const POST_JSON = (body) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

async function authLibraryProbe() {
  const started = performance.now();
  try {
    const app = initializeApp(FAKE, 'nettest-auth');
    await withTimeout(signInAnonymously(getAuth(app)), TIMEOUT_MS, 'Sign-in');
    return { ok: true, detail: 'Signed in (unexpected for fake keys, but the route is open)' };
  } catch (err) {
    const ms = Math.round(performance.now() - started);
    if (String(err.code).includes('network-request-failed')) return { ok: false, detail: `No answer from Google (${err.code})` };
    if (err.message && err.message.includes('timed out')) return { ok: false, detail: err.message };
    return { ok: true, detail: `Google answered in ${ms} ms (${err.code || err.message})` };
  }
}

// With fake keys the database library neither succeeds nor fails quickly on an open network: it keeps waiting.
// A fast "unavailable" means the route is cut. A server error code means it is open. A long wait proves nothing.
const DB_SDK_WAIT_MS = 9000;
async function databaseLibraryProbe() {
  const started = performance.now();
  try {
    const app = initializeApp(FAKE, 'nettest-db');
    const db = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
    await withTimeout(getDoc(doc(db, 'probe/x')), DB_SDK_WAIT_MS, 'Database');
    return { ok: true, detail: 'The database answered' };
  } catch (err) {
    const ms = Math.round(performance.now() - started);
    if (SERVER_ANSWERED_FIRESTORE.includes(err.code)) return { ok: true, detail: `Google answered in ${ms} ms (${err.code})` };
    if (err.message && err.message.includes('timed out')) return { ok: null, detail: 'Waited with no error. With fake keys that is normal, so this row proves nothing. It is repeated on the real database later.' };
    return { ok: false, detail: `No answer from Google (${err.code || err.message})` };
  }
}

async function imageProbe(url) {
  const started = performance.now();
  try {
    await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
    return { ok: true, detail: `A server answered in ${Math.round(performance.now() - started)} ms` };
  } catch (err) {
    return { ok: false, detail: `No answer: ${err.name === 'TimeoutError' ? 'timed out' : err.message}` };
  }
}

// critical: needed by the workspace. info: for comparison only.
const CHECKS = [
  { id: 'auth-rest', critical: true, group: 'Needed for the workspace', label: 'Sign-in service', why: 'Google Identity Toolkit, a plain web request', run: () => restProbe('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=nettest-fake-key', POST_JSON({ returnSecureToken: true })) },
  { id: 'token-rest', critical: true, label: 'Sign-in keep-alive service', why: 'Google Secure Token, keeps people signed in', run: () => restProbe('https://securetoken.googleapis.com/v1/token?key=nettest-fake-key', POST_JSON({ grant_type: 'refresh_token', refresh_token: 'x' })) },
  { id: 'db-rest', critical: true, label: 'Database service', why: 'Google Firestore, a plain web request', run: () => restProbe('https://firestore.googleapis.com/v1/projects/nettest-fake-project/databases/(default)/documents/probe/x?key=nettest-fake-key', { method: 'GET' }) },
  { id: 'auth-sdk', critical: true, label: 'Sign-in through the real library', why: 'The same code the workspace will use', run: authLibraryProbe },
  { id: 'db-sdk', critical: true, label: 'Database through the real library', why: 'The same code the workspace will use, with automatic fallback for strict networks. Only a quick error counts here.', run: databaseLibraryProbe },
  { id: 'github-page', group: 'For comparison', label: 'This page', why: 'You are reading it, so GitHub Pages opens here', run: async () => ({ ok: true, detail: location.host }) },
  { id: 'github-api', label: 'GitHub web services', why: 'api.github.com', run: () => restProbe('https://api.github.com/', { method: 'GET' }).then((r) => (r.detail.startsWith('Google') ? { ...r, detail: r.detail.replace('Google', 'GitHub') } : r)).catch((e) => ({ ok: false, detail: e.message })) },
  { id: 'claude', label: 'claude.ai', why: 'Known to be blocked on hospital computers', run: () => imageProbe('https://claude.ai/favicon.ico') },
];

// api.github.com answers with JSON that has no "error" key, so treat any readable answer as open.
CHECKS.find((c) => c.id === 'github-api').run = async () => {
  const started = performance.now();
  try {
    const res = await fetch('https://api.github.com/', { mode: 'cors', cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
    await res.json();
    return { ok: true, detail: `GitHub answered in ${Math.round(performance.now() - started)} ms` };
  } catch (err) {
    return { ok: false, detail: `No answer: ${err.name === 'TimeoutError' ? 'timed out' : err.message}` };
  }
};

const $ = (sel) => document.querySelector(sel);
const rowsEl = $('#rows tbody');
const state = new Map();

function tagFor(check, result) {
  if (!result) return ['run', 'Testing…'];
  if (result.ok === null) return ['info', 'Not decisive'];
  if (result.ok) return ['ok', 'Open'];
  return check.critical ? ['bad', 'Blocked'] : ['info', 'No answer'];
}

function renderRows() {
  rowsEl.replaceChildren();
  let lastGroup = null;
  for (const check of CHECKS) {
    if (check.group && check.group !== lastGroup) {
      lastGroup = check.group;
      const g = document.createElement('tr');
      g.className = 'group';
      const cell = document.createElement('td');
      cell.colSpan = 3;
      cell.textContent = check.group;
      g.append(cell);
      rowsEl.append(g);
    }
    const result = state.get(check.id);
    const [cls, text] = tagFor(check, result);
    const tr = document.createElement('tr');
    const name = document.createElement('td');
    name.textContent = check.label;
    const why = document.createElement('span');
    why.className = 'why';
    why.textContent = check.why;
    name.append(why);
    const tag = document.createElement('td');
    const span = document.createElement('span');
    span.className = `tag ${cls}`;
    span.textContent = text;
    tag.append(span);
    const detail = document.createElement('td');
    detail.textContent = result ? result.detail : '';
    tr.append(name, tag, detail);
    rowsEl.append(tr);
  }
}

const verdictOf = () => decide(CHECKS, state);

function renderVerdict() {
  const v = verdictOf();
  const el = $('#verdict');
  el.className = `verdict ${v.cls}`;
  el.replaceChildren();
  const strong = document.createElement('strong');
  strong.textContent = v.title;
  const span = document.createElement('span');
  span.textContent = v.text;
  el.append(strong, span);
}

function resultsText() {
  const v = verdictOf();
  const lines = [
    'Heme team workspace: network check',
    `Time: ${new Date().toISOString()}`,
    `Page: ${location.href}`,
    `Browser: ${navigator.userAgent}`,
    `Online flag: ${navigator.onLine}`,
    '',
    `Verdict: ${v.title}. ${v.text}`,
    '',
  ];
  for (const c of CHECKS) {
    const r = state.get(c.id);
    const [, label] = tagFor(c, r);
    lines.push(`[${label}] ${c.label}: ${r ? r.detail : 'not run'}`);
  }
  return lines.join('\n');
}

async function runAll() {
  state.clear();
  $('#start').disabled = true;
  $('#copy').disabled = true;
  renderRows();
  renderVerdict();
  await Promise.all(CHECKS.map(async (check) => {
    let result;
    try { result = await check.run(); } catch (err) { result = { ok: false, detail: `Error: ${err.message}` }; }
    state.set(check.id, result);
    renderRows();
    renderVerdict();
  }));
  $('#start').disabled = false;
  $('#start').textContent = 'Run again';
  $('#copy').disabled = false;
  $('#meta').textContent = `Finished ${new Date().toLocaleTimeString()}.`;
  document.body.dataset.done = 'true';
  document.body.dataset.verdict = verdictOf().cls;
}

$('#start').addEventListener('click', runAll);
$('#copy').addEventListener('click', async () => {
  const text = resultsText();
  try {
    await navigator.clipboard.writeText(text);
    $('#meta').textContent = 'Copied. Paste it into your message.';
  } catch {
    const box = document.createElement('textarea');
    box.value = text; box.readOnly = true; box.rows = 12; box.style.cssText = 'width:100%;margin-top:10px';
    $('main').append(box);
    box.select();
    $('#meta').textContent = 'Select the text below, copy it and paste it into your message.';
  }
});
renderRows();
