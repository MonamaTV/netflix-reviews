import { onAuthStateChanged, signInAnonymously } from 'firebase/auth/web-extension';
import { getAuth } from './firebase';

/** Returns this browser's anonymous account, creating it the first time. */
export async function ensureUid(): Promise<string> {
  return (await signInAnonymously(getAuth())).user.uid;
}

/** Reports the uid, or null if there's no account yet. Also fires for changes in other tabs. */
export function watchUid(onChange: (uid: string | null) => void): () => void {
  return onAuthStateChanged(getAuth(), (user) => onChange(user?.uid ?? null));
}
