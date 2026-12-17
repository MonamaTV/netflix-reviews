import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, initializeAuth, type Auth } from 'firebase/auth/web-extension';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { extensionPersistence } from './sessionStorage';

const useEmulators = import.meta.env.WXT_USE_EMULATORS === 'true';

const app = initializeApp({
  apiKey: import.meta.env.WXT_FIREBASE_API_KEY,
  projectId: import.meta.env.WXT_FIREBASE_PROJECT_ID,
  appId: import.meta.env.WXT_FIREBASE_APP_ID,
});

export const db = getFirestore(app);
if (useEmulators) connectFirestoreEmulator(db, '127.0.0.1', 8080);

let auth: Auth | undefined;

/** Lazy because starting auth makes a request, which shouldn't happen until the panel is opened. */
export function getAuth(): Auth {
  if (!auth) {
    auth = initializeAuth(app, { persistence: extensionPersistence });
    if (useEmulators) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  }
  return auth;
}
