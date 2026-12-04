import { initializeApp } from 'firebase/app';
import { initializeAuth, browserLocalPersistence, browserSessionPersistence, connectAuthEmulator } from 'firebase/auth';
import { initializeFirestore, connectFirestoreEmulator, setLogLevel } from 'firebase/firestore';

const config = window.HEME_CONFIG;
if (!config?.firebase) throw new Error('config.js is missing: the app cannot find its Firebase settings.');

export const app = initializeApp(config.firebase);
// Only email sign-in and anonymous sign-in are used, so the pop-up machinery (a hidden frame and extra Google scripts) is left out.
export const auth = initializeAuth(app, { persistence: [browserLocalPersistence, browserSessionPersistence] });
// Strict hospital networks sometimes break streaming connections; this lets the library fall back to plain requests.
export const db = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });

if (config.emulator) {
  const { host, authPort, firestorePort } = config.emulator;
  connectAuthEmulator(auth, `http://${host}:${authPort}`, { disableWarnings: true });
  connectFirestoreEmulator(db, host, firestorePort);
}
setLogLevel('error');
