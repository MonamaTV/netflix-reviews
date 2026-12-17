import {
  collection,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  writeBatch,
  type DocumentSnapshot,
} from 'firebase/firestore';
import type { TitleInfo } from '@/netflixDom';
import { db } from './firebase';
import { titleData } from './titles';

export const MAX_COMMENT_LENGTH = 500;

export type Sort = 'top' | 'new';

export interface Comment {
  id: string;
  uid: string;
  username: string;
  text: string;
  likes: number;
  dislikes: number;
  createdAt: Date;
}

function toComment(snapshot: DocumentSnapshot): Comment {
  const { uid, username, text, likes, dislikes, createdAt } = snapshot.data()!;
  return {
    id: snapshot.id,
    uid,
    username,
    text,
    likes,
    dislikes,
    createdAt: createdAt.toDate(),
  };
}

/** One comment, or null if it has been deleted. */
export async function getComment(videoId: string, commentId: string): Promise<Comment | null> {
  const snapshot = await getDoc(doc(db, 'titles', videoId, 'comments', commentId));
  return snapshot.exists() ? toComment(snapshot) : null;
}

/** Live list of the first `count` comments. Reports null while Firestore can't be reached. */
export function watchComments(
  videoId: string,
  sort: Sort,
  count: number,
  onChange: (comments: Comment[] | null) => void,
  onError: (error: Error) => void,
): () => void {
  const newest = orderBy('createdAt', 'desc');
  const order = sort === 'top' ? [orderBy('score', 'desc'), newest] : [newest];

  return onSnapshot(
    query(collection(db, 'titles', videoId, 'comments'), ...order, limit(count)),
    // Otherwise there's no event when the server confirms that the list really is empty.
    { includeMetadataChanges: true },
    (snapshot) => {
      if (snapshot.empty && snapshot.metadata.fromCache) return onChange(null);
      onChange(snapshot.docs.map(toComment));
    },
    onError,
  );
}

/** The rules check that the comment, the title's count and the rate-limit stamp change together. */
export async function postComment(
  videoId: string,
  title: TitleInfo | null,
  author: { uid: string; username: string },
  text: string,
): Promise<void> {
  const titleRef = doc(db, 'titles', videoId);
  const commentRef = doc(collection(titleRef, 'comments'));

  await runTransaction(db, async (tx) => {
    const saved = (await tx.get(titleRef)).data();
    const counted = { commentCount: increment(1), lastCommentId: commentRef.id };
    tx.set(titleRef, titleData(saved, title, counted), { merge: true });
    tx.set(commentRef, {
      uid: author.uid,
      username: author.username,
      text,
      likes: 0,
      dislikes: 0,
      score: 0,
      createdAt: serverTimestamp(),
    });
    tx.update(doc(db, 'users', author.uid), { lastCommentAt: serverTimestamp() });
  });
}

/** Disappears from the list immediately, and comes back if the delete is refused. */
export async function deleteComment(videoId: string, commentId: string): Promise<void> {
  const titleRef = doc(db, 'titles', videoId);
  await writeBatch(db)
    .delete(doc(titleRef, 'comments', commentId))
    .update(titleRef, {
      commentCount: increment(-1),
      lastCommentId: commentId,
      updatedAt: serverTimestamp(),
    })
    .commit();
}
