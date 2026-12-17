import { doc, increment, serverTimestamp, writeBatch } from 'firebase/firestore';
import type { TitleInfo } from '@/netflixDom';
import { db } from './firebase';
import { titleData, type TitleDoc } from './titles';
import { watchDoc } from './watchDoc';

/** 1 is a like, -1 a dislike and 0 no vote. */
export type Vote = 1 | -1 | 0;

export const titlePath = (videoId: string) => `titles/${videoId}`;
export const commentPath = (videoId: string, commentId: string) =>
  `titles/${videoId}/comments/${commentId}`;

/** Reports this user's own vote on a title or comment. */
export function watchVote(
  target: string,
  uid: string,
  onChange: (vote: Vote) => void,
  onError: (error: Error) => void,
): () => void {
  return watchDoc(`${target}/votes/${uid}`, (data) => onChange(data?.value ?? 0), onError);
}

// Votes are batches rather than transactions: just as atomic, but Firestore shows a batch in our
// own listeners straight away and undoes it if the rules refuse it. If `from` is out of date, the
// counters won't match the stored vote, so the rules do refuse it.

export function voteOnComment(
  videoId: string,
  commentId: string,
  uid: string,
  from: Vote,
  to: Vote,
): Promise<void> {
  const target = commentPath(videoId, commentId);
  return batchWithVote(target, uid, to)
    .update(doc(db, target), { ...counterChanges(from, to), score: increment(to - from) })
    .commit();
}

export function voteOnTitle(
  videoId: string,
  saved: TitleDoc | null,
  info: TitleInfo | null,
  uid: string,
  from: Vote,
  to: Vote,
): Promise<void> {
  const target = titlePath(videoId);
  return batchWithVote(target, uid, to)
    .set(doc(db, target), titleData(saved, info, counterChanges(from, to)), { merge: true })
    .commit();
}

function batchWithVote(target: string, uid: string, value: Vote) {
  const ref = doc(db, target, 'votes', uid);
  const batch = writeBatch(db);
  return value ? batch.set(ref, { value, updatedAt: serverTimestamp() }) : batch.delete(ref);
}

function counterChanges(from: Vote, to: Vote) {
  return {
    likes: increment(Number(to === 1) - Number(from === 1)),
    dislikes: increment(Number(to === -1) - Number(from === -1)),
  };
}
