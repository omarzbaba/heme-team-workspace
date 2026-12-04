// The sign-in addresses this browser has made an account for and not yet finished (the name itself is taken in a second step).
// Only these may be carried on with the same code. An account this browser did not make is never taken over, because somebody
// who knows the team word can make one for any name on purpose.
export const STARTED_MAX = 10;

/** Reads the stored list; anything damaged counts as an empty list. */
export function parseStarted(raw) {
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list.filter((entry) => typeof entry === 'string') : [];
  } catch { return []; }
}

/** A new list with the address added as the newest. Only the newest few are kept, so a shared computer does not collect them forever. */
export const withStarted = (list, email) => [...list.filter((entry) => entry !== email), email].slice(-STARTED_MAX);

export const withoutStarted = (list, email) => list.filter((entry) => entry !== email);
