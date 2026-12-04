// Starts the workspace: watches who is signed in and draws the matching screen.
import './lib/firebase.js';
import { attachAuth, subscribe, getState, contentReady } from './lib/store.js';
import { derivePhase } from './lib/phase.js';
import { parseRoute } from './lib/router.js';
import { mount, h, $$ } from './lib/dom.js';
import { APP_TITLE } from './lib/constants.js';
import { signOutNow, captureJoinLink, dropJoinWord } from './lib/session.js';
import { loadingCard, card } from './ui/components.js';
import { startAccess, renderAccess } from './ui/access.js';
import { renderOrphan } from './ui/orphan.js';
import { renderFirstRun } from './ui/firstRun.js';
import { shell } from './ui/shell.js';
import { homeView } from './ui/home.js';
import { casesView, caseView } from './ui/cases.js';
import { stationsView, stationView } from './ui/stations.js';
import { mapView } from './ui/mapView.js';
import { planView } from './ui/plan.js';
import { teamView } from './ui/team.js';
import { meView } from './ui/me.js';
import { openTour } from './ui/tour.js';
import { watchConnection } from './ui/offline.js';

const SLOW_MS = 12000;
const root = document.getElementById('app');

const VIEWS = {
  home: (s) => homeView(s),
  cases: (s) => casesView(s),
  case: (s, r) => caseView(s, r.id),
  stations: (s) => stationsView(s),
  station: (s, r) => stationView(s, r.id),
  map: (s) => mapView(s),
  plan: (s) => planView(s),
  team: (s) => teamView(s),
  me: (s) => meView(s),
};
const TITLES = { home: 'Home', cases: 'Cases', case: 'Case', stations: 'Stations', station: 'Station', map: 'Map', plan: 'Plan', team: 'Team', me: 'My page' };

// What is on screen right now, so a redraw happens only when something that matters changed.
let drawn = { phase: '', access: null, ready: null, hash: null };
let tourOpenedFor = '';
let slowTimer = 0;
let pending = false;
let pointerDown = false;

const clearSlow = () => { clearTimeout(slowTimer); slowTimer = 0; };

function slowCard() {
  return card(h('h1', {}, 'This is taking longer than expected'),
    h('p', { class: 'lead' }, 'The connection may be slow, or this network may be blocking part of the service.'),
    h('button', { type: 'button', class: 'btn primary', onClick: () => location.reload() }, 'Reload'),
    h('button', { type: 'button', class: 'btn ghost', onClick: () => signOutNow().catch(console.error) }, 'Sign out'));
}

function showLoading(text) {
  mount(root, loadingCard(text));
  if (!slowTimer) slowTimer = setTimeout(() => { slowTimer = 0; mount(root, slowCard()); }, SLOW_MS);
}

function showProblem() {
  mount(root, card(h('h1', {}, 'Something went wrong'), h('p', { class: 'lead' }, 'This page could not be shown.'),
    h('a', { class: 'btn primary', href: '#/' }, 'Go to the home page'), h('button', { type: 'button', class: 'btn ghost', onClick: () => location.reload() }, 'Reload')));
}

const focusables = () => $$('a[href], button:not([disabled]), input, select, textarea, summary', root);
const typingInView = () => {
  const el = document.activeElement;
  if (!el || !root.contains(el)) return false;
  return el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit'].includes(el.type));
};

/** What a redraw would otherwise reset: how far the map is scrolled sideways, and which "details" blocks are open. */
const captureView = () => ({ mapScroll: root.querySelector('.mapwrap')?.scrollLeft ?? 0, open: $$('details', root).map((d) => d.open) });
function restoreView({ mapScroll, open }) {
  const wrap = root.querySelector('.mapwrap');
  if (wrap) wrap.scrollLeft = mapScroll;
  const blocks = $$('details', root);
  if (blocks.length === open.length) blocks.forEach((block, i) => { block.open = open[i]; });
}

function drawApp(state, routeChanged) {
  const route = parseRoute(location.hash);
  const scrollY = window.scrollY;
  const focusIndex = routeChanged ? -1 : focusables().indexOf(document.activeElement);
  const view0 = routeChanged ? null : captureView();
  let view;
  try {
    view = shell(state, route, (VIEWS[route.name] ?? VIEWS.home)(state, route));
  } catch (err) {
    console.error(err);
    showProblem();
    return;
  }
  mount(root, view);
  document.title = `${TITLES[route.name] ?? 'Home'} · ${APP_TITLE}`;
  if (routeChanged) {
    window.scrollTo(0, 0);
    const heading = document.querySelector('dialog[open]') ? null : root.querySelector('h1');
    if (heading) { heading.setAttribute('tabindex', '-1'); heading.focus({ preventScroll: true }); }
  } else {
    window.scrollTo(0, scrollY);
    if (view0) restoreView(view0);
    if (focusIndex >= 0) focusables()[focusIndex]?.focus({ preventScroll: true });
  }
  if (state.member.tourDone === false && tourOpenedFor !== state.member.uid) {
    tourOpenedFor = state.member.uid;
    openTour({ uid: state.member.uid });
  }
}

function render({ force = false } = {}) {
  let state = getState();
  const phase = derivePhase(state);
  if (phase !== 'access' && phase !== 'boot') dropJoinWord(); // a word from a link is for the sign-in screens only, never kept for the next person
  const ready = contentReady(state);
  const phaseChanged = phase !== drawn.phase;
  let hash = location.hash;

  // A visitor past the team word whose sign-in is gone (a refused sign-up that was undone, a session that ended) must start again from the word.
  // This cannot rely on the phase changing: on a slow computer making and undoing the sign-in can land in one redraw, and no phase is ever drawn between.
  const signInLost = phase === 'access' && !state.user && !['boot', 'word'].includes(state.access.step);
  const restartAccess = phase === 'access' && (phaseChanged || signInLost);

  // Redraw only when needed: the sign-in screens keep what has been typed, the first-run screen keeps its step.
  const wanted = phaseChanged || restartAccess || phase === 'app'
    || (phase === 'access' && state.access !== drawn.access)
    || (phase === 'firstRun' && ready !== drawn.ready);
  if (!wanted) return;
  if (!force && !phaseChanged && phase === 'app' && (typingInView() || pointerDown)) { pending = true; return; }

  pending = false;
  if (restartAccess) {
    startAccess().catch(console.error); // its first steps run at once (and take any #join= word out of the address) and reset any stale sign-in screen
    state = getState();
    // The next person to sign in on this computer starts at the home page, not wherever the last person left off.
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    hash = location.hash;
  }
  const routeChanged = hash !== drawn.hash;
  drawn = { phase, access: state.access, ready, hash };

  switch (phase) {
    case 'access': clearSlow(); mount(root, renderAccess(state)); document.title = `Sign in · ${APP_TITLE}`; break;
    case 'orphan': clearSlow(); mount(root, renderOrphan()); break;
    case 'firstRun':
      if (!ready) { showLoading('Opening…'); break; }
      clearSlow(); mount(root, renderFirstRun(state)); document.title = `Welcome · ${APP_TITLE}`; break;
    case 'app':
      if (!ready) { showLoading('Opening the workspace…'); break; }
      clearSlow(); drawApp(state, routeChanged || phaseChanged); break;
    default: showLoading('Opening…');
  }
}

// A redraw never interrupts typing or a button press; it waits until both are finished.
const flush = () => { if (pending && !pointerDown && !typingInView()) render(); };
document.addEventListener('pointerdown', () => { pointerDown = true; }, true);
for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => setTimeout(() => { pointerDown = false; flush(); }, 80), true);
document.addEventListener('focusout', () => setTimeout(flush, 150));
window.addEventListener('hashchange', () => {
  // An invitation link opened in a page that is already showing: the word leaves the address bar, and is used if the sign-in screens are up.
  if (captureJoinLink() && derivePhase(getState()) === 'access') startAccess().catch(console.error);
  render({ force: true });
});

subscribe(() => render());
captureJoinLink(); // a #join= word is taken out of the address bar right away, whoever opens the page
watchConnection();
showLoading('Opening…');
attachAuth();
