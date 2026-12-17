import { TOGGLE_PANEL } from '@/messages';

export default defineBackground(() => {
  browser.action.onClicked.addListener((tab) => {
    if (tab.id === undefined) return;
    // Rejects on tabs without our content script (i.e. anything but Netflix).
    browser.tabs.sendMessage(tab.id, TOGGLE_PANEL).catch(() => {});
  });
});
