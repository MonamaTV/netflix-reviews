import type { Persistence } from "firebase/auth/web-extension";

type ChangeListener = Parameters<
  typeof browser.storage.local.onChanged.addListener
>[0];

/**
 * Keeps the Firebase session in extension storage. Firebase's built-in options would save it in
 * netflix.com's storage when running in the content script, where the page could read it.
 *
 * Implements Firebase's internal persistence interface (the React Native SDK does the same), so
 * re-test sign-in after major Firebase upgrades. The listeners keep all tabs in sync.
 */
class ExtensionPersistence {
  static type = "LOCAL" as const;
  readonly type = "LOCAL" as const;
  private listeners = new Map<() => void, ChangeListener>();

  async _isAvailable() {
    return true;
  }
  async _set(key: string, value: unknown) {
    await browser.storage.local.set({ [key]: value });
  }
  async _get(key: string) {
    return (await browser.storage.local.get(key))[key] ?? null;
  }
  async _remove(key: string) {
    await browser.storage.local.remove(key);
  }
  _addListener(key: string, listener: () => void) {
    const onChanged: ChangeListener = (changes) => {
      if (key in changes) listener();
    };
    this.listeners.set(listener, onChanged);
    browser.storage.local.onChanged.addListener(onChanged);
  }
  _removeListener(_key: string, listener: () => void) {
    const onChanged = this.listeners.get(listener);
    if (onChanged) browser.storage.local.onChanged.removeListener(onChanged);
    this.listeners.delete(listener);
  }
}

export const extensionPersistence: Persistence = ExtensionPersistence;
