import { useEffect, useState } from 'react';
import { watchComments, type Comment, type Sort } from '@/services/comments';

const PAGE_SIZE = 20;

/** Key the calling component by videoId and sort, so that changing either starts from page one. */
export function useComments(videoId: string, sort: Sort, active: boolean) {
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [count, setCount] = useState(PAGE_SIZE);
  const [failed, setFailed] = useState(false);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    // A closed panel stays mounted, but shouldn't use up Firestore reads.
    if (!active || failed) return;
    return watchComments(
      videoId,
      sort,
      count,
      (next) => {
        setComments(next);
        setOffline(!next);
      },
      (error) => {
        console.warn('[Second Screen] Could not load comments:', error);
        setFailed(true);
      },
    );
  }, [videoId, sort, count, active, failed]);

  return {
    comments,
    failed,
    offline,
    hasMore: comments !== null && comments.length >= count,
    loadMore: () => setCount((n) => n + PAGE_SIZE),
    retry: () => setFailed(false),
  };
}
