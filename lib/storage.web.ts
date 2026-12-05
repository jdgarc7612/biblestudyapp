import { useStorageHealth } from "./storage-health";

/**
 * The app's saved data on the web, in localStorage. A browser can refuse (storage full, or
 * blocked in some private modes); then nothing throws, the app keeps working from memory, and
 * Home tells the person once (components/home/storage-notice.tsx).
 */
function local(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

const webStorage = {
  getItem: async (key: string): Promise<string | null> => {
    try {
      return local()?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  setItem: async (key: string, value: string): Promise<void> => {
    if (typeof window === "undefined") return;
    try {
      const store = local();
      if (!store) throw new Error("localStorage unavailable");
      store.setItem(key, value);
    } catch {
      useStorageHealth.getState().markSaveFailed();
    }
  },
  removeItem: async (key: string): Promise<void> => {
    try {
      local()?.removeItem(key);
    } catch {
      // Nothing to do: a failed removal leaves old data, which the next save replaces.
    }
  },
};

export default webStorage;
