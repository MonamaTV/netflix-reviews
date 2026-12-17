import { useEffect, useState } from 'react';
import { deleteComment, getComment, type Comment } from '@/services/comments';
import { clearReports, type ReportedComment } from '@/services/reports';
import { ConfirmButton } from './ConfirmButton';

/** Where moderators delete or keep reported comments. */
export function ReportList({ reports }: { reports: ReportedComment[] }) {
  if (!reports.length) {
    return (
      <div className="message">
        <h2>No reports to review</h2>
        <p>Comments people report will show up here.</p>
      </div>
    );
  }
  return (
    <ul>
      {reports.map((report) => (
        <ReportItem key={report.commentId} report={report} />
      ))}
    </ul>
  );
}

function ReportItem({ report }: { report: ReportedComment }) {
  // undefined while loading, null if the comment has been deleted since.
  const [comment, setComment] = useState<Comment | null>();
  const [error, setError] = useState('');
  const { videoId, commentId, reportIds } = report;

  useEffect(() => {
    getComment(videoId, commentId).then(setComment, (e) => {
      console.warn('[Second Screen] Could not load reported comment:', e);
      setError("Couldn't load this comment. Reload the page to try again.");
    });
  }, [videoId, commentId]);

  async function finish(remove: boolean) {
    setError('');
    try {
      if (remove) {
        await deleteComment(videoId, commentId);
        setComment(null);
      }
      await clearReports(report);
    } catch (e) {
      console.warn('[Second Screen] Could not handle report:', e);
      setError("That didn't work. Try again.");
    }
  }

  return (
    <li className="comment">
      <div className="row">
        <strong>{comment ? `@${comment.username}` : 'Reported comment'}</strong>
        <span className="count">
          {reportIds.length === 1 ? '1 report' : `${reportIds.length} reports`}
        </span>
      </div>
      {comment && <p>{comment.text}</p>}
      {comment === null && <p>This comment has already been deleted.</p>}
      {comment && (
        <div className="actions">
          <ConfirmButton
            label="Delete comment"
            confirmLabel="Delete for good"
            onConfirm={() => finish(true)}
          />
          <button className="link" onClick={() => finish(false)}>
            Keep comment
          </button>
        </div>
      )}
      {comment === null && (
        <div className="actions">
          <button className="link" onClick={() => finish(false)}>
            Clear
          </button>
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </li>
  );
}
