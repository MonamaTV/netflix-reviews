import { FirebaseError } from 'firebase/app';
import { useState, type FormEvent } from 'react';
import type { TitleInfo } from '@/netflixDom';
import { MAX_COMMENT_LENGTH, postComment } from '@/services/comments';

interface Props {
  videoId: string;
  title: TitleInfo | null;
  author: { uid: string; username: string };
  onPosted: () => void;
}

export function Composer({ videoId, title, author, onPosted }: Props) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await postComment(videoId, title, author, text.trim());
      setText('');
      onPosted();
    } catch (e) {
      console.warn('[Second Screen] Could not post comment:', e);
      // The rate limit is the only rule someone can break from this form.
      const tooSoon = e instanceof FirebaseError && e.code === 'permission-denied';
      setError(
        tooSoon
          ? 'You can comment once every 15 seconds. Wait a moment and try again.'
          : "Couldn't post your comment. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="composer" onSubmit={submit}>
      <textarea
        aria-label="Comment"
        placeholder="Add a comment"
        rows={2}
        maxLength={MAX_COMMENT_LENGTH}
        value={text}
        readOnly={busy}
        onChange={(e) => setText(e.target.value)}
      />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        <span className="hint">
          {text.length}/{MAX_COMMENT_LENGTH}
        </span>
        <button className="primary" disabled={busy || !text.trim()}>
          Post
        </button>
      </div>
    </form>
  );
}
