import { serverTimestamp, type DocumentData } from 'firebase/firestore';
import type { TitleInfo } from '@/netflixDom';
import { watchDoc } from './watchDoc';

export interface TitleDoc {
  displayTitle: string;
  likes: number;
  dislikes: number;
}

/** Reports null while nobody has voted or commented on the title yet. */
export function watchTitle(
  videoId: string,
  onChange: (title: TitleDoc | null) => void,
  onError: (error: Error) => void,
): () => void {
  return watchDoc(
    `titles/${videoId}`,
    // The defaults cover titles saved before they had likes.
    (data) => onChange(data ? { displayTitle: '', likes: 0, dislikes: 0, ...data } : null),
    onError,
  );
}

/**
 * What to write (with `merge`) so that `changes` apply to a title, creating it if needed.
 * The rules allow labels to be filled in only while they're missing.
 */
export function titleData(
  saved: { displayTitle?: string } | null | undefined,
  info: TitleInfo | null,
  changes: DocumentData,
): DocumentData {
  const empty = {
    displayTitle: '',
    likes: 0,
    dislikes: 0,
    commentCount: 0,
    lastCommentId: '',
  };
  return {
    ...(!saved && empty),
    ...(!saved?.displayTitle && info),
    ...changes,
    updatedAt: serverTimestamp(),
  };
}
