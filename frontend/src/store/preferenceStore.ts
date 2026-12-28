import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface PreferenceState {
  savedPropertyIds: string[];
  comparePropertyIds: string[];
  recentlyViewedIds: string[];
  preferredCities: string[];
  budgetMax: number;
  toggleSavedProperty: (id: string) => boolean;
  toggleCompareProperty: (id: string) => { added: boolean; limitReached: boolean };
  removeCompareProperty: (id: string) => void;
  clearCompare: () => void;
  addRecentlyViewed: (id: string) => void;
  setPreferences: (cities: string[], budgetMax: number) => void;
}

export const usePreferenceStore = create<PreferenceState>()(
  persist(
    (set, get) => ({
      savedPropertyIds: ['prop-001', 'prop-003', 'prop-006', 'prop-010'],
      comparePropertyIds: ['prop-001', 'prop-003'],
      recentlyViewedIds: ['prop-001', 'prop-002', 'prop-004'],
      preferredCities: ['Vijayawada', 'Hyderabad', 'Bengaluru'],
      budgetMax: 20000000,

      toggleSavedProperty: (id) => {
        const exists = get().savedPropertyIds.includes(id);
        set((s) => ({
          savedPropertyIds: exists
            ? s.savedPropertyIds.filter((x) => x !== id)
            : [id, ...s.savedPropertyIds],
        }));
        return !exists;
      },

      toggleCompareProperty: (id) => {
        const current = get().comparePropertyIds;
        if (current.includes(id)) {
          set({ comparePropertyIds: current.filter((x) => x !== id) });
          return { added: false, limitReached: false };
        }
        if (current.length >= 4) {
          return { added: false, limitReached: true };
        }
        set({ comparePropertyIds: [...current, id] });
        return { added: true, limitReached: false };
      },

      removeCompareProperty: (id) =>
        set((s) => ({ comparePropertyIds: s.comparePropertyIds.filter((x) => x !== id) })),

      clearCompare: () => set({ comparePropertyIds: [] }),

      addRecentlyViewed: (id) =>
        set((s) => ({
          recentlyViewedIds: [id, ...s.recentlyViewedIds.filter((x) => x !== id)].slice(0, 8),
        })),

      setPreferences: (preferredCities, budgetMax) => set({ preferredCities, budgetMax }),
    }),
    {
      name: 'estatehub-preferences',
    },
  ),
);
