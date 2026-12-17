import { useEffect, useState } from 'react';
import { watchVote, type Vote } from '@/services/votes';

interface Props {
  /** Firestore path of the title or comment. */
  target: string;
  uid: string | null;
  active: boolean;
  /** Undefined while loading. */
  likes?: number;
  dislikes?: number;
  onVote: (uid: string, from: Vote, to: Vote) => Promise<void>;
}

export function VoteButtons({ target, uid, active, likes, dislikes, onVote }: Props) {
  const [mine, setMine] = useState<Vote | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!uid || !active) return;
    return watchVote(target, uid, setMine, (error) =>
      console.warn('[Second Screen] Could not load your vote:', error),
    );
  }, [target, uid, active]);

  async function vote(value: Vote) {
    if (!uid || mine === null) return;
    setFailed(false);
    try {
      await onVote(uid, mine, mine === value ? 0 : value);
    } catch (e) {
      console.warn('[Second Screen] Could not save vote:', e);
      setFailed(true);
    }
  }

  const button = (value: Vote, label: string, count?: number) => (
    <button
      className={value === 1 ? 'vote' : 'vote down'}
      aria-label={`${label}, ${count ?? 0}`}
      aria-pressed={mine === value}
      title={uid ? label : 'Choose a username to vote'}
      disabled={!uid || mine === null || count === undefined}
      onClick={() => vote(value)}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M1 21h4V9H1zM23 10a2 2 0 0 0-2-2h-6.3l1-4.6v-.3c0-.4-.2-.8-.5-1.1L14.2 1 7.6 7.6A2 2 0 0 0 7 9v10a2 2 0 0 0 2 2h9c.8 0 1.5-.5 1.8-1.2l3-7c.1-.3.2-.5.2-.8z" />
      </svg>
      <span>{count}</span>
    </button>
  );

  return (
    <>
      <div className="votes">
        {button(1, 'Like', likes)}
        {button(-1, 'Dislike', dislikes)}
      </div>
      {failed && (
        <p className="error" role="alert">
          Couldn't save your vote. Try again.
        </p>
      )}
    </>
  );
}
