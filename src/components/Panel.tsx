import { useRef, useState } from 'react';
import { useReports } from '@/hooks/useReports';
import { useSession } from '@/hooks/useSession';
import type { TitleInfo } from '@/netflixDom';
import type { Sort } from '@/services/comments';
import { Account } from './Account';
import { CommentList } from './CommentList';
import { Composer } from './Composer';
import { ReportList } from './ReportList';
import { TitleVotes } from './TitleVotes';

interface Props {
  open: boolean;
  videoId: string | null;
  title: TitleInfo | null;
  onClose: () => void;
}

export function Panel({ open, videoId, title, onClose }: Props) {
  const session = useSession();
  const uid = session.status === 'ready' ? session.uid : null;
  const [sort, setSort] = useState<Sort>('top');
  const reports = useReports(uid, open);
  const [reviewing, setReviewing] = useState(false);
  const scroller = useRef<HTMLElement>(null);

  // A new comment has no likes, so under Top its author might not see it.
  function showNewest() {
    setSort('new');
    scroller.current?.scrollTo({ top: 0 });
  }

  return (
    <aside className={open ? 'panel open' : 'panel'} aria-label="Second Screen">
      <header className="header">
        <div className="heading">
          <h1>{(videoId && title?.displayTitle) || 'Second Screen'}</h1>
          {videoId && title?.seasonEpisode && <p>{title.seasonEpisode}</p>}
        </div>
        <button className="close" onClick={onClose} aria-label="Close">
          <svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" strokeWidth="2">
            <path d="M1 1l12 12M13 1L1 13" />
          </svg>
        </button>
      </header>
      {reports && (
        <button className="review" onClick={() => setReviewing(!reviewing)}>
          {reviewing ? 'Back to comments' : `Review reports (${reports.length})`}
        </button>
      )}
      {reports && reviewing ? (
        <main className="comments">
          <ReportList reports={reports} />
        </main>
      ) : videoId ? (
        <>
          <TitleVotes key={videoId} videoId={videoId} info={title} uid={uid} active={open} />
          <div className="sort">
            <button aria-pressed={sort === 'top'} onClick={() => setSort('top')}>
              Top
            </button>
            <button aria-pressed={sort === 'new'} onClick={() => setSort('new')}>
              New
            </button>
          </div>
          <main className="comments" ref={scroller}>
            <CommentList
              key={`${videoId}-${sort}`}
              videoId={videoId}
              sort={sort}
              active={open}
              uid={uid}
            />
          </main>
        </>
      ) : (
        <main className="message">
          <h2>Nothing playing yet</h2>
          <p>Start an episode or movie to see what people think of it.</p>
        </main>
      )}
      <Account session={session}>
        {videoId && session.status === 'ready' && (
          // Keyed so a half-written comment can't end up on the next episode.
          <Composer
            key={videoId}
            videoId={videoId}
            title={title}
            author={session}
            onPosted={showNewest}
          />
        )}
      </Account>
    </aside>
  );
}
