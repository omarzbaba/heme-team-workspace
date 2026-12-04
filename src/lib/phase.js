// Which screen family to show, decided from facts only.
export function derivePhase({ authReady, user, memberLoaded, member }) {
  if (!authReady) return 'boot';
  if (!user || user.isAnonymous) return 'access';
  if (!memberLoaded) return 'loading';
  if (!member) return 'orphan';
  if (!member.onboardedAt) return 'firstRun';
  return 'app';
}
