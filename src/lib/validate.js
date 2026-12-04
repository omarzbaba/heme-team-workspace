// Pure checks for names and access codes. No browser or Firebase needed.
export const CODE_MIN = 10;
export const CODE_MAX = 64;
/** The example shown in the hints. People copy examples, so it is refused as a code: anyone could guess it. */
export const CODE_EXAMPLE = 'river lamp 42';
export const NAME_MIN = 2;
export const NAME_MAX = 80;
const ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

// ---- access codes ----
// Anyone who knows the team word can try codes against the sign-in service, so the code has to be hard to guess:
// long enough, not a well known word with digits added, not a repeat or a run on the keyboard.
const COMMON_WORDS = new Set(['password', 'passw0rd', 'iloveyou', 'letmein', 'welcome', 'qwerty', 'admin', 'login', 'master', 'monkey', 'dragon', 'sunshine', 'princess', 'football', 'baseball', 'changeme', 'trustno',
  'hematology', 'hematopathology', 'pathology', 'workshop', 'michigan', 'detroit', 'student', 'doctor', 'resident', 'fellow', 'teamword', 'team']);
const KEYBOARD_ROWS = 'qwertyuiopasdfghjklzxcvbnm1234567890';
const RUN_UP = '0123456789abcdefghijklmnopqrstuvwxyz';

export const normalizeCode = (raw) => String(raw ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

const isRepeat = (code) => /^(.{1,12})\1+$/.test(code);
const isRun = (code) => RUN_UP.includes(code) || [...RUN_UP].reverse().join('').includes(code) || KEYBOARD_ROWS.includes(code);
const isCommonWordWithDigits = (code) => COMMON_WORDS.has(code.replace(/[\d\s\W_]+$/u, '').trim());

function tooEasy(code) {
  const compact = code.replace(/\s+/g, '');
  return new Set(compact).size === 1 || isRepeat(compact) || isRun(compact) || isCommonWordWithDigits(code) || COMMON_WORDS.has(compact);
}

const MIN_NAME_PART = 4;

/** Words of a person's own name that the code must not contain (it is the first thing anyone would try). */
const namePartsOf = (names) => names.flatMap((name) => plain(name).split(' ')).filter((part) => part.length >= MIN_NAME_PART);

/** `avoid` is a list of names (usually just the person's own) whose words must not appear in the code. */
export function checkCode(raw, { avoid = [] } = {}) {
  const code = normalizeCode(raw);
  if (code.length < CODE_MIN) return { ok: false, message: `Use at least ${CODE_MIN} letters or numbers.` };
  if (code.length > CODE_MAX) return { ok: false, message: `Use ${CODE_MAX} characters or fewer.` };
  if (code === CODE_EXAMPLE) return { ok: false, message: 'That is the example from the hint, so other people may pick it too. Please choose your own words and a number.' };
  if (tooEasy(code)) return { ok: false, message: `That code is too easy to guess. Try two or three words and a number, as in the hint (${CODE_EXAMPLE}), but your own.` };
  const compact = fold(code).replace(/\s+/g, '');
  if (namePartsOf(avoid).some((part) => compact.includes(part))) return { ok: false, message: 'Please do not use your own name in the code. Try two or three other words and a number.' };
  return { ok: true };
}

// ---- names ----
// Characters with no visible shape, that flip the reading direction, or that draw as blank filler. They let two different
// names look the same. The two joiners (U+200C, U+200D) stay, because some scripts need them to spell a name correctly.
// Tab, new line and carriage return stay too. Written with escapes on purpose: the characters themselves cannot be seen here.
// eslint-disable-next-line no-control-regex
const INVISIBLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180E\u200B\u200E\u200F\u202A-\u202E\u2060-\u206F\u2800\u3164\uFEFF\uFFA0\u{E0000}-\u{E007F}]/gu;
export const stripInvisible = (text) => String(text ?? '').replace(INVISIBLE, '');
/** Free text such as a comment: nothing invisible, no spaces at the edges. New lines inside stay. */
export const cleanText = (text) => stripInvisible(text).trim();

export function checkName(raw) {
  const value = stripInvisible(raw).trim().replace(/\s+/g, ' ');
  if (value.length < NAME_MIN) return { ok: false, message: 'Please type your name.' };
  if (value.length > NAME_MAX) return { ok: false, message: `Please keep the name under ${NAME_MAX + 1} characters.` };
  return { ok: true, value };
}

const LEADING_TITLES = new Set(['dr', 'mr', 'ms', 'mrs', 'prof']);
const TRAILING_CREDENTIALS = new Set(['md', 'phd']);
const fold = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** A name reduced to what identifies the person: no accents, capitals, punctuation, leading title or trailing degree. */
function plain(name) {
  const words = fold(name).replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean);
  while (words.length > 1 && LEADING_TITLES.has(words[0])) words.shift();
  while (words.length > 1 && TRAILING_CREDENTIALS.has(words[words.length - 1])) words.pop();
  return words.join(' ');
}

/** An entry already on the list that looks like the typed name, or null. */
export function findSimilarName(typed, roster) {
  const a = plain(typed);
  if (!a) return null;
  return roster.find((entry) => {
    const b = plain(entry.name);
    return b === a || b.split(' ').pop() === a || a.split(' ').pop() === b;
  }) ?? null;
}

/** For the search box on the list of names: accents and capitals do not matter. */
export function nameMatches(needle, name) {
  const wanted = fold(needle).trim();
  return !wanted || fold(name).includes(wanted);
}

const lastWord = (name) => plain(name).split(' ').pop() ?? '';
export function sortRoster(roster) {
  return [...roster].sort((x, y) => lastWord(x.name).localeCompare(lastWord(y.name)) || String(x.name).localeCompare(String(y.name)));
}

export function newPersonId(random = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  return Array.from(random(10), (b) => ID_ALPHABET[b % ID_ALPHABET.length]).join('');
}
