import { useEffect, useState } from 'react';
import { watchIsModerator, watchReports, type ReportedComment } from '@/services/reports';

/** Reported comments waiting for review, or null for anyone who isn't a moderator. */
export function useReports(uid: string | null, active: boolean): ReportedComment[] | null {
  const [isModerator, setIsModerator] = useState(false);
  const [reports, setReports] = useState<ReportedComment[] | null>(null);

  useEffect(() => {
    if (!uid || !active) return;
    return watchIsModerator(uid, setIsModerator, (error) =>
      console.warn('[Second Screen] Could not check for moderator access:', error),
    );
  }, [uid, active]);

  useEffect(() => {
    if (!isModerator || !active) return;
    return watchReports(setReports, (error) =>
      console.warn('[Second Screen] Could not load reports:', error),
    );
  }, [isModerator, active]);

  return uid && isModerator ? reports : null;
}
