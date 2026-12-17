import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { ensureUid } from './auth';
import { db } from './firebase';
import { watchDoc } from './watchDoc';

export const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,20}$/;

export class UsernameTakenError extends Error {}

export function watchUsername(
  uid: string,
  onChange: (username: string | null) => void,
  onError: (error: Error) => void,
): () => void {
  return watchDoc(`users/${uid}`, (data) => onChange(data?.username ?? null), onError);
}

/**
 * Claims a first username (creating the anonymous account) or renames, releasing the old one.
 * Old comments keep the old name.
 */
export async function claimUsername(username: string): Promise<void> {
  const uid = await ensureUid();
  const usernameLower = username.toLowerCase();
  const userRef = doc(db, 'users', uid);
  const nameRef = doc(db, 'usernames', usernameLower);

  await runTransaction(db, async (tx) => {
    const [user, name] = [await tx.get(userRef), await tx.get(nameRef)];
    if (name.exists() && name.data().uid !== uid) throw new UsernameTakenError();

    // Already ours when only the capitalisation changes.
    if (!name.exists()) tx.set(nameRef, { uid, createdAt: serverTimestamp() });

    if (!user.exists()) {
      tx.set(userRef, { username, usernameLower, createdAt: serverTimestamp() });
      return;
    }
    const oldLower: string = user.data().usernameLower;
    if (oldLower !== usernameLower) tx.delete(doc(db, 'usernames', oldLower));
    tx.update(userRef, { username, usernameLower });
  });
}
