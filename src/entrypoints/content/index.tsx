import { createRoot, type Root } from 'react-dom/client';
import { Panel } from '@/components/Panel';
import { TOGGLE_PANEL } from '@/messages';
import { getVideoId, readTitleInfo, type TitleInfo } from '@/netflixDom';
import { loadFont } from './font';
import './style.css';

const KEY_EVENTS = ['keydown', 'keypress', 'keyup'] as const;
const POINTER_EVENTS = [
  'click',
  'dblclick',
  'mousedown',
  'mouseup',
  'pointerdown',
  'pointerup',
  'wheel',
] as const;

export default defineContentScript({
  // All of Netflix, not just /watch/: it's a SPA, so playback usually starts without a page load.
  matches: ['https://www.netflix.com/*'],
  // Our window key listeners must be registered before Netflix's.
  runAt: 'document_start',
  cssInjectionMode: 'ui',

  async main(ctx) {
    let open = false;
    let videoId = getVideoId(location.href);
    let title: TitleInfo | null = null;
    let root: Root | undefined;
    let host: HTMLElement | undefined;

    // Capture on window runs before any page listener, so Netflix never sees keys typed in the
    // panel. Typing still works because it's a default action, not a listener. Consequence: React
    // onKey* handlers inside the panel never fire, so handle shortcuts here.
    for (const type of KEY_EVENTS) {
      ctx.addEventListener(
        window,
        type,
        (e) => {
          if (host && e.target === host) e.stopImmediatePropagation();
          if (open && type === 'keydown' && e.key === 'Escape') setOpen(false);
        },
        { capture: true },
      );
    }

    const ui = await createShadowRootUi(ctx, {
      name: 'second-screen-panel',
      position: 'inline',
      anchor: 'body',
      onMount: (container) => {
        loadFont();
        root = createRoot(container);
      },
      onRemove: () => root?.unmount(),
    });
    host = ui.shadowHost;

    // In fullscreen the panel sits inside the player, where clicks would bubble up and pause it.
    for (const type of POINTER_EVENTS) {
      host.addEventListener(type, (e) => e.stopPropagation());
    }

    function render() {
      root?.render(
        <Panel open={open} videoId={videoId} title={title} onClose={() => setOpen(false)} />,
      );
    }

    /** Only the fullscreen element's subtree is visible in fullscreen, so the host moves into it. */
    function attach() {
      if (!root) return;
      const parent = document.fullscreenElement ?? document.body;
      if (ui.shadowHost.parentElement !== parent) parent.append(ui.shadowHost);
    }

    function refreshTitle() {
      if (!open || !videoId) return;
      const next = readTitleInfo();
      if (!next || JSON.stringify(next) === JSON.stringify(title)) return;
      title = next;
      render();
    }

    function setOpen(next: boolean) {
      open = next;
      if (open && !root) ui.mount();
      attach();
      render();
      refreshTitle();
    }

    ctx.addEventListener(document, 'fullscreenchange', attach);
    ctx.setInterval(refreshTitle, 1000);

    // WXT fires this on any SPA navigation; a content script can't patch the page's own history.
    ctx.addEventListener(window, 'wxt:locationchange', ({ newUrl }) => {
      const next = getVideoId(newUrl);
      if (next === videoId) return;
      videoId = next;
      title = null;
      attach();
      render();
    });

    browser.runtime.onMessage.addListener((message) => {
      if (message === TOGGLE_PANEL) setOpen(!open);
    });
  },
});
