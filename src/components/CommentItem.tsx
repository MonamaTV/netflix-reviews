import { useState } from 'react';
import { deleteComment, type Comment } from '@/services/comments';
import { reportComment } from '@/services/reports';
import { commentPath, voteOnComment } from '@/services/votes';
import { ConfirmButton } from './ConfirmButton';
import { VoteButtons } from './VoteButtons';

interface Props {
  videoId: string;
  comment: Comment;
  uid: string | null;
  active: boolean;
  now: number;
}

export function CommentItem({ videoId, comment, uid, active, now }: Props) {
  const [reported, setReported] = useState(false);
  const [error, setError] = useState('');

  async function remove() {
    setError('');
    try {
      await deleteComment(videoId, comment.id);
    } catch (e) {
      console.warn('[Second Screen] Could not delete comment:', e);
      setError("Couldn't delete your comment. Try again.");
    }
  }

  async function report(uid: string) {
    setError('');
    try {
      await reportComment(videoId, comment.id, uid);
      setReported(true);
    } catch (e) {
      console.warn('[Second Screen] Could not report comment:', e);
      setError("Couldn't report this comment. Try again.");
    }
  }

  return (
    <li className="comment">
      <div className="row">
        <strong>@{comment.username}</strong>
        <time dateTime={comment.createdAt.toISOString()} title={comment.createdAt.toLocaleString()}>
          {timeAgo(comment.createdAt, now)}
        </time>
      </div>
      <p>{comment.text}</p>
      <div className="actions">
        <VoteButtons
          target={commentPath(videoId, comment.id)}
          uid={uid}
          active={active}
          likes={comment.likes}
          dislikes={comment.dislikes}
          onVote={(uid, from, to) => voteOnComment(videoId, comment.id, uid, from, to)}
        />
        {comment.uid === uid && (
          <ConfirmButton label="Delete" confirmLabel="Delete for good" onConfirm={remove} />
        )}
        {uid && comment.uid !== uid && !reported && (
          <ConfirmButton
            label="Report"
            confirmLabel="Report comment"
            onConfirm={() => report(uid)}
          />
        )}
        {reported && (
          <span className="hint" role="status">
            Reported
          </span>
        )}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </li>
  );
}

function timeAgo(date: Date, now: number): string {
  const minutes = Math.floor((now - date.getTime()) / 60_000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}h`;
  if (minutes < 60 * 24 * 7) return `${Math.floor(minutes / 60 / 24)}d`;
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
