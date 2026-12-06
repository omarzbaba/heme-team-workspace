// The screens before the workspace: team word, pick your name, access code, first-time set-up, adding a new name.
import { h } from '../lib/dom.js';
import { updateAccess } from '../lib/store.js';
import { openGate, savedWord, forgetWord, takeJoinWord, takeNotice, loadRoster, signInWithCode, claimListedName, addNewName, signOutNow } from '../lib/session.js';
import { checkCode, checkName, findSimilarName, sortRoster, nameMatches, normalizeCode, CODE_MIN, CODE_EXAMPLE, NAME_MAX } from '../lib/validate.js';
import { friendly } from '../lib/errors.js';
import { field, passwordField, roleField, checkField, errorBox, runTask, card, loadingCard, backLink } from './components.js';

const goto = (step, patch = {}) => updateAccess({ step, ...patch });
const CODE_HELP = `${CODE_MIN} or more letters or numbers. Two or three words and a number work well, like ${CODE_EXAMPLE}, but make up your own. Capital letters do not matter.`;
const visible = (roster) => roster.filter((r) => r.hidden !== true);
const NAME_SEARCH_MIN = 8; // up to this many names, the whole list fits on one screen and a search box is only in the way
const plannerNames = (roster) => roster.filter((r) => r.planner === true).map((r) => r.name);

/** Go to the list of names, reading it again so a name taken or reset a moment ago shows as it is now. */
async function showPick() {
  try { goto('pick', { roster: await loadRoster(), error: '' }); } catch { goto('pick', { error: '' }); }
}

/**
 * Called when the access screens start: use a linked or already typed team word if there is one.
 * Its first step (`boot` or `word`) must be set before the first await: app.js restarts these screens whenever it finds a later step with nobody
 * signed in, so an await in front of that first step would make it restart again and again.
 */
export async function startAccess() {
  const word = takeJoinWord() || savedWord();
  if (!word) { goto('word', { error: takeNotice() }); return; }
  goto('boot', { error: '' });
  try {
    goto('pick', { roster: await openGate(word), error: takeNotice() });
  } catch (err) {
    if (err?.code === 'gate/bad-word') forgetWord();
    goto('word', { error: friendly(err) });
  }
}

export function renderAccess(state) {
  const { step, roster, person, error } = state.access;
  switch (step) {
    case 'word': return wordScreen(error);
    case 'pick': return pickScreen(roster, error);
    case 'code': return codeScreen(person, roster);
    case 'setup': return setupScreen(person, roster);
    case 'add': return addScreen(roster);
    default: return loadingCard();
  }
}

function wordScreen(initialError) {
  const word = field({ label: 'Team word', help: 'It is in the invitation you received. You will need it each time you sign in.' });
  const errors = errorBox();
  if (initialError) errors.show(initialError);
  const go = h('button', { type: 'submit', class: 'btn primary' }, 'Continue');
  const form = h('form', { class: 'stack', novalidate: true }, word.el, errors.el, go);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    runTask(go, errors, async () => goto('pick', { roster: await openGate(word.input.value), error: takeNotice() }), 'Checking…');
  });
  queueMicrotask(() => word.input.focus());
  return card(h('h1', {}, 'Welcome'), h('p', { class: 'lead' }, 'This is the private workspace for the hematopathology team. Type the team word to begin.'), form);
}

function pickScreen(roster, notice = '') {
  const names = sortRoster(visible(roster));
  const search = field({ label: 'Find your name', capitalize: 'words', placeholder: 'Start typing…' });
  const list = h('ul', { class: 'namelist', role: 'list' });
  const empty = h('p', { class: 'help', hidden: true }, 'No name matches. Use the button below to add yours.');
  const notes = errorBox();
  if (notice) notes.show(notice);
  const draw = () => {
    const shown = names.filter((n) => nameMatches(search.input.value, n.name));
    list.replaceChildren(...shown.map((n) => h('li', {}, h('button', { type: 'button', class: 'namebtn', onClick: () => goto(n.claimed ? 'code' : 'setup', { person: n, error: '' }) },
      h('span', { class: 'nm' }, n.name), h('span', { class: 'meta' }, n.claimed ? (n.role || 'Sign in') : 'First time here')))));
    empty.hidden = shown.length > 0;
  };
  search.input.addEventListener('input', draw);
  draw();
  const forget = h('button', { type: 'button', class: 'linkish', onClick: async () => { await signOutNow(); goto('word', { error: '' }); } }, 'Not your computer? Forget the team word');
  return card(
    h('h1', {}, 'Who are you?'),
    h('p', { class: 'lead' }, 'Pick your name. If this is your first time, you will make an access code next.'),
    notes.el, names.length > NAME_SEARCH_MIN ? search.el : null, list, empty,
    h('button', { type: 'button', class: 'btn ghost', onClick: () => goto('add', { error: '' }) }, 'My name is not on the list'),
    forget,
  );
}

function codeScreen(person, roster) {
  const code = passwordField({ label: 'Your access code' });
  const remember = checkField({ label: 'Keep me signed in on this computer', help: 'Leave this off on a shared computer.' });
  const errors = errorBox();
  const go = h('button', { type: 'submit', class: 'btn primary' }, 'Sign in');
  const planners = plannerNames(roster);
  const forgot = h('details', { class: 'forgot' }, h('summary', {}, 'Forgot your code?'),
    h('p', {}, planners.length ? `Ask ${planners.join(', ')} to reset it, then pick your name again and make a new one.` : 'Ask one of the planners to reset it, then pick your name again and make a new one.'));
  const form = h('form', { class: 'stack', novalidate: true }, code.el, remember.el, errors.el, go);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    runTask(go, errors, () => signInWithCode({ person, code: code.input.value, remember: remember.input.checked }), 'Signing in…');
  });
  queueMicrotask(() => code.input.focus());
  return card(backLink('Choose another name', showPick), h('h1', {}, `Welcome back, ${person.name}`), form, forgot);
}

function setupScreen(person) {
  const role = roleField(person.role ?? '');
  const code = passwordField({ label: 'Make an access code', help: CODE_HELP });
  const again = passwordField({ label: 'Type it again' });
  const remember = checkField({ label: 'Keep me signed in on this computer', help: 'Leave this off on a shared computer.' });
  const errors = errorBox();
  const go = h('button', { type: 'submit', class: 'btn primary' }, 'Create my access code');
  const form = h('form', { class: 'stack', novalidate: true }, role.el, code.el, again.el, remember.el, errors.el, go);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    errors.clear();
    if (!role.input.value) return errors.show('Please choose your role.');
    const verdict = checkCode(code.input.value, { avoid: [person.name] });
    if (!verdict.ok) return errors.show(verdict.message);
    if (normalizeCode(code.input.value) !== normalizeCode(again.input.value)) return errors.show('The two codes do not match.');
    runTask(go, errors, () => claimListedName({ person, role: role.input.value, code: code.input.value, remember: remember.input.checked }), 'Setting up…');
  });
  return card(backLink('Choose another name', showPick), h('h1', {}, `Hello, ${person.name}`), h('p', { class: 'lead' }, 'Make an access code. You will use it each time you sign in. A planner can reset it if you forget it.'), form);
}

function addScreen(roster) {
  const name = field({ label: 'Your name', capitalize: 'words', placeholder: 'For example, Dr. Lee', maxLength: NAME_MAX, autocomplete: 'name' });
  const role = roleField();
  const code = passwordField({ label: 'Make an access code', help: CODE_HELP });
  const again = passwordField({ label: 'Type it again' });
  const remember = checkField({ label: 'Keep me signed in on this computer', help: 'Leave this off on a shared computer.' });
  const errors = errorBox();
  const go = h('button', { type: 'submit', class: 'btn primary' }, 'Add me and create my access code');
  const form = h('form', { class: 'stack', novalidate: true }, name.el, role.el, code.el, again.el, remember.el, errors.el, go);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    errors.clear();
    const checked = checkName(name.input.value);
    if (!checked.ok) return errors.show(checked.message);
    const twin = findSimilarName(checked.value, roster);
    if (twin) return errors.show(`${twin.name} is already on the list. Go back and pick that name.`);
    if (!role.input.value) return errors.show('Please choose your role.');
    const verdict = checkCode(code.input.value, { avoid: [checked.value] });
    if (!verdict.ok) return errors.show(verdict.message);
    if (normalizeCode(code.input.value) !== normalizeCode(again.input.value)) return errors.show('The two codes do not match.');
    runTask(go, errors, () => addNewName({ name: checked.value, role: role.input.value, code: code.input.value, remember: remember.input.checked }), 'Adding…');
  });
  queueMicrotask(() => name.input.focus());
  return card(backLink('Back to the list', showPick), h('h1', {}, 'Add your name'), h('p', { class: 'lead' }, 'Type your name, choose your role and make an access code.'), form);
}
