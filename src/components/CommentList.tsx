import { useEffect, useRef, useState } from 'react';
import { useComments } from '@/hooks/useComments';
import type { Sort } from '@/services/comments';
import { CommentItem } from './CommentItem';

interface Props {
  videoId: string;
  sort: Sort;
  active: boolean;
  uid: string | null;
}

export function CommentList({ videoId, sort, active, uid }: Props) {
  const { comments, failed, offline, hasMore, loadMore, retry } = useComments(
    videoId,
    sort,
    active,
  );
  const end = useRef<HTMLDivElement>(null);
  const now = useNow();

  useEffect(() => {
    if (!hasMore || !end.current) return;
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && loadMore(), {
      root: end.current.closest('.comments'),
      rootMargin: '300px',
    });
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [hasMore]);

  if (failed) {
    return (
      <div className="message">
        <h2>Couldn't load comments</h2>
        <p>Something went wrong on our side.</p>
        <button className="link" onClick={retry}>
          Try again
        </button>
      </div>
    );
  }
  if (offline) {
    return (
      <div className="message">
        <h2>Can't connect</h2>
        <p>Comments will appear when you're back online.</p>
      </div>
    );
  }
  if (!comments) {
    return (
      <div aria-label="Loading comments">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="skeleton" />
        ))}
      </div>
    );
  }
  if (!comments.length) {
    return (
      <div className="message">
        <h2>No comments yet</h2>
        <p>Be the first to say something.</p>
      </div>
    );
  }
  return (
    <>
      <ul>
        {comments.map((comment) => (
          <CommentItem
            key={comment.id}
            videoId={videoId}
            comment={comment}
            uid={uid}
            active={active}
            now={now}
          />
        ))}
      </ul>
      {hasMore && <div ref={end} className="skeleton" />}
    </>
  );
}

/** Keeps "5m" style times moving. */
function useNow() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
