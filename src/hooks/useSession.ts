import { useEffect, useState } from 'react';
import { watchUid } from '@/services/auth';
import { watchUsername } from '@/services/usernames';

export type Session =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'needsUsername' }
  | { status: 'ready'; uid: string; username: string };

export function useSession(): Session {
  const [session, setSession] = useState<Session>({ status: 'loading' });

  useEffect(() => {
    let stopUsername = () => {};

    const stopUid = watchUid((uid) => {
      stopUsername();
      stopUsername = () => {};
      if (!uid) return setSession({ status: 'needsUsername' });

      // Don't go back to 'loading' here: the account appears while the username form is being
      // submitted, and unmounting the form would lose what was typed if the name is taken.
      stopUsername = watchUsername(
        uid,
        (username) =>
          setSession(username ? { status: 'ready', uid, username } : { status: 'needsUsername' }),
        (error) => {
          console.warn('[Second Screen] Could not load profile:', error);
          setSession({ status: 'error' });
        },
      );
    });

    return () => {
      stopUid();
      stopUsername();
    };
  }, []);

  return session;
}
