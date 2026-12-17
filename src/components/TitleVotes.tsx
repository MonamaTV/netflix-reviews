import { useEffect, useState } from 'react';
import type { TitleInfo } from '@/netflixDom';
import { watchTitle, type TitleDoc } from '@/services/titles';
import { titlePath, voteOnTitle } from '@/services/votes';
import { VoteButtons } from './VoteButtons';

interface Props {
  videoId: string;
  info: TitleInfo | null;
  uid: string | null;
  active: boolean;
}

/** Likes and dislikes for what's being watched. Key it by videoId. */
export function TitleVotes({ videoId, info, uid, active }: Props) {
  // undefined while loading, null if nobody has voted or commented yet.
  const [saved, setSaved] = useState<TitleDoc | null>();

  useEffect(() => {
    if (!active) return;
    return watchTitle(videoId, setSaved, (error) =>
      console.warn('[Second Screen] Could not load title:', error),
    );
  }, [videoId, active]);

  const loaded = saved !== undefined;
  return (
    <section className="title-votes">
      <h2>What did you think?</h2>
      <VoteButtons
        target={titlePath(videoId)}
        uid={uid}
        active={active}
        likes={loaded ? (saved?.likes ?? 0) : undefined}
        dislikes={loaded ? (saved?.dislikes ?? 0) : undefined}
        onVote={(uid, from, to) => voteOnTitle(videoId, saved ?? null, info, uid, from, to)}
      />
    </section>
  );
}
