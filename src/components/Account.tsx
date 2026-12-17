import { useState, type ReactNode } from 'react';
import type { Session } from '@/hooks/useSession';
import { UsernameForm } from './UsernameForm';

/** Panel footer: choose a username, then comment (`children`) and see or change the username. */
export function Account({ session, children }: { session: Session; children?: ReactNode }) {
  const [renaming, setRenaming] = useState(false);

  return (
    <footer className="footer">
      {session.status === 'loading' && <p className="hint">Loading…</p>}

      {session.status === 'error' && (
        <p className="hint">Couldn't load your profile. Reload the page to try again.</p>
      )}

      {session.status === 'needsUsername' && (
        <>
          <h2>Choose a username to join in</h2>
          <p className="hint">No sign-up needed. Your username stays with this browser.</p>
          <UsernameForm submitLabel="Continue" />
        </>
      )}

      {children}

      {session.status === 'ready' && renaming && (
        <>
          <h2>Change username</h2>
          <p className="hint">Comments you've already posted keep your old name.</p>
          <UsernameForm
            current={session.username}
            submitLabel="Save"
            onDone={() => setRenaming(false)}
          />
          <button className="link" onClick={() => setRenaming(false)}>
            Cancel
          </button>
        </>
      )}

      {session.status === 'ready' && !renaming && (
        <div className="row">
          <strong>@{session.username}</strong>
          <button className="link" onClick={() => setRenaming(true)}>
            Change
          </button>
        </div>
      )}
    </footer>
  );
}
