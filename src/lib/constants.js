// Keep the role list in step with firestore.rules (function roleOk).
export const ROLES = ['Attending physician', 'Fellow', 'Resident', 'Laboratory technologist', 'Education or program staff', 'Other'];

export const ANSWERS = [
  { value: 'yes', label: 'Yes' },
  { value: 'maybe', label: 'Maybe' },
  { value: 'no', label: 'No' },
];

// The rules accept exactly these two availability keys. "lead" is the leading date and "backup" the backup date in plan/event.
export const DATE_KEYS = [
  { key: 'apr10', eventField: 'workingDate', tag: 'Leading date' },
  { key: 'may1', eventField: 'backupDate', tag: 'Backup date' },
];

// word and pendingClaim last for one tab only. signUpsStarted is kept for good: it is what lets the same browser finish a sign-up later.
export const STORAGE = { word: 'heme.teamWord', pendingClaim: 'heme.pendingClaim', signUpsStarted: 'heme.signUpsStarted' };
export const APP_TITLE = 'Hematopathology workshop';

// Keep these in step with firestore.rules.
export const COMMENT_MAX = 500;
export const LIST_MAX = 40;
