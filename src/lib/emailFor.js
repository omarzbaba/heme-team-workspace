// The sign-in service wants an email address. People never see or type this one: it is built from the name's id.
// A planner resetting a forgotten code raises authVersion, which changes the address and so retires the old code.
export const EMAIL_DOMAIN = 'heme-team.example';
const ID_PATTERN = /^[a-z0-9]{6,24}$/;

export function emailFor(personId, authVersion = 0) {
  if (typeof personId !== 'string' || !ID_PATTERN.test(personId)) throw new Error('Not a valid person id');
  const suffix = Number.isInteger(authVersion) && authVersion > 0 ? `-v${authVersion}` : '';
  return `${personId}${suffix}@${EMAIL_DOMAIN}`;
}
