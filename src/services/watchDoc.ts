import { doc, onSnapshot, type DocumentData } from 'firebase/firestore';
import { db } from './firebase';

/**
 * Live document; undefined means it doesn't exist. While offline, Firestore also says that about
 * documents it simply hasn't loaded, so "doesn't exist" only counts once the server has answered.
 */
export function watchDoc(
  path: string,
  onChange: (data: DocumentData | undefined) => void,
  onError: (error: Error) => void,
): () => void {
  let answered = false;
  return onSnapshot(
    doc(db, path),
    // Otherwise there's no event when the server confirms what the cache already said.
    { includeMetadataChanges: true },
    (snapshot) => {
      if (!answered && snapshot.metadata.fromCache && !snapshot.exists()) return;
      answered = true;
      onChange(snapshot.data());
    },
    onError,
  );
}
