import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { watchDoc } from './watchDoc';

/** A reported comment, with the IDs of every report made about it. */
export interface ReportedComment {
  videoId: string;
  commentId: string;
  reportIds: string[];
}

/** The ID allows one report per person per comment; reporting again just refreshes it. */
export function reportComment(videoId: string, commentId: string, uid: string): Promise<void> {
  return setDoc(doc(db, 'reports', `${videoId}_${commentId}_${uid}`), {
    uid,
    videoId,
    commentId,
    createdAt: serverTimestamp(),
  });
}

/** Moderators are added by hand in the Firebase console (see the README). */
export function watchIsModerator(
  uid: string,
  onChange: (isModerator: boolean) => void,
  onError: (error: Error) => void,
): () => void {
  return watchDoc(`moderators/${uid}`, (data) => onChange(data !== undefined), onError);
}

/** Only moderators may read these. Handled reports are deleted, which brings in older ones. */
export function watchReports(
  onChange: (reported: ReportedComment[]) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(100)),
    (snapshot) => {
      const byComment = new Map<string, ReportedComment>();
      for (const report of snapshot.docs) {
        const { videoId, commentId } = report.data();
        const entry: ReportedComment = byComment.get(commentId) ?? {
          videoId,
          commentId,
          reportIds: [],
        };
        entry.reportIds.push(report.id);
        byComment.set(commentId, entry);
      }
      onChange([...byComment.values()]);
    },
    onError,
  );
}

export async function clearReports({ reportIds }: ReportedComment): Promise<void> {
  const batch = writeBatch(db);
  for (const id of reportIds) batch.delete(doc(db, 'reports', id));
  await batch.commit();
}
