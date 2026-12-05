/** Whether this browser could save the app's data. Set by lib/storage.web.ts, shown once on Home. */
import { create } from "zustand";

interface StorageHealth {
  /** True once a save to this browser's storage failed (storage full, or blocked). */
  saveFailed: boolean;
  /** True once the person closed the notice, so it shows once per visit. */
  dismissed: boolean;
  markSaveFailed: () => void;
  dismiss: () => void;
}

export const useStorageHealth = create<StorageHealth>((set, get) => ({
  saveFailed: false,
  dismissed: false,
  markSaveFailed: () => {
    if (!get().saveFailed) set({ saveFailed: true });
  },
  dismiss: () => set({ dismissed: true }),
}));
