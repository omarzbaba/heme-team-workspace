// The team word: how it is compared, and how it arrives in an invitation link (an address ending in #join=the-word).
const JOIN = /(?:^|[#&])join=([^&]+)/;

export const normalizeWord = (raw) => String(raw ?? '').trim().toLowerCase();

/** True when a page address carries a word (even a damaged one), so that it is taken out of the address bar. */
export const hasJoinWord = (hash) => JOIN.test(String(hash ?? ''));

/** The word carried by a page address, or an empty string when there is none (or it is damaged). */
export function wordFromHash(hash) {
  const match = JOIN.exec(String(hash ?? ''));
  if (!match) return '';
  try { return normalizeWord(decodeURIComponent(match[1])); } catch { return ''; }
}
