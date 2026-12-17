// Everything that depends on Netflix's URLs or markup lives here, because they change it often.

export interface TitleInfo {
  displayTitle: string;
  seasonEpisode?: string;
}

export function getVideoId(url: string | URL): string | null {
  return new URL(url).pathname.match(/\/watch\/(\d+)/)?.[1] ?? null;
}

/**
 * Best effort and for display only. The title is in the DOM only while the player controls are
 * visible, so null is normal and callers should retry.
 */
export function readTitleInfo(): TitleInfo | null {
  const el = document.querySelector('[data-uia="video-title"]');
  const heading = el?.querySelector('h4');

  // Episodes: <h4>Show</h4><span>E3</span><span>Episode name</span>. Movies: plain text.
  if (el && heading && text(heading)) {
    const seasonEpisode = [...el.querySelectorAll('span')].map(text).filter(Boolean).join(' · ');
    return { displayTitle: text(heading), ...(seasonEpisode && { seasonEpisode }) };
  }
  if (el && text(el)) return { displayTitle: text(el) };

  const tabTitle = document.title.replace(/(^|\s*[-|–]\s*)Netflix.*$/, '').trim();
  return tabTitle ? { displayTitle: tabTitle } : null;
}

function text(el: Element): string {
  return el.textContent?.trim() ?? '';
}
