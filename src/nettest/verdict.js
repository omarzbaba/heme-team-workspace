// The headline of the network check, decided from the individual results. Kept free of the page so it can be tested.
// results maps a check id to { ok: true | false | null, detail }. null means the row could not decide.
export function verdictOf(checks, results) {
  const critical = checks.filter((c) => c.critical);
  if (!critical.every((c) => results.has(c.id))) return { cls: 'run', title: 'Testing…', text: 'Please wait.' };
  const failed = critical.filter((c) => results.get(c.id).ok === false);
  if (failed.length > 0) return { cls: 'bad', title: 'Not ready', text: `Blocked from this computer: ${failed.map((c) => c.label).join('; ')}.` };
  const undecided = critical.filter((c) => results.get(c.id).ok === null);
  if (undecided.length > 0) {
    return {
      cls: 'partial',
      title: 'Partly checked',
      text: `Nothing is blocked so far, but this could not be decided: ${undecided.map((c) => c.label).join('; ')}. It is checked again once the real workspace exists.`,
    };
  }
  return { cls: 'ok', title: 'Ready', text: 'Sign-in and database both reach Google from this computer.' };
}
