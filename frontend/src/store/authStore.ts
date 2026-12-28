import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ALL_DEMO_USERS, getDefaultUserForRole } from '@/data/users';
import type { DemoUser, UserRole } from '@/types';

interface AuthState {
  currentUser: DemoUser | null;
  isAuthenticated: boolean;
  isSimulatedSession: boolean;
  users: DemoUser[];
  loginAsRole: (role: UserRole, customName?: string) => DemoUser;
  loginWithEmail: (email: string) => DemoUser | null;
  registerDemoUser: (payload: {
    name: string;
    email: string;
    phone: string;
    city: string;
    role: UserRole;
  }) => DemoUser;
  logout: () => void;
  updateCurrentUser: (patch: Partial<DemoUser>) => void;
  toggleUserStatus: (userId: string) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      currentUser: getDefaultUserForRole('BUYER'),
      isAuthenticated: true,
      isSimulatedSession: true,
      users: ALL_DEMO_USERS,

      loginAsRole: (role, customName) => {
        const base = get().users.find((u) => u.role === role) ?? getDefaultUserForRole(role);
        const user = customName ? { ...base, name: customName } : base;
        set({ currentUser: user, isAuthenticated: true, isSimulatedSession: true });
        return user;
      },

      loginWithEmail: (email) => {
        const found = get().users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
        if (!found) return null;
        if (found.status === 'SUSPENDED') return null;
        set({ currentUser: found, isAuthenticated: true, isSimulatedSession: true });
        return found;
      },

      registerDemoUser: ({ name, email, phone, city, role }) => {
        const newUser: DemoUser = {
          id: `demo-${Date.now()}`,
          name,
          email,
          phone,
          city,
          role,
          avatar: getDefaultUserForRole(role).avatar,
          status: 'ACTIVE',
          verifiedDemo: false,
          joinedAt: new Date().toISOString().slice(0, 10),
        };
        set((state) => ({
          users: [newUser, ...state.users],
          currentUser: newUser,
          isAuthenticated: true,
          isSimulatedSession: true,
        }));
        return newUser;
      },

      logout: () => set({ currentUser: null, isAuthenticated: false }),

      updateCurrentUser: (patch) =>
        set((state) => {
          if (!state.currentUser) return state;
          const updated = { ...state.currentUser, ...patch };
          return {
            currentUser: updated,
            users: state.users.map((u) => (u.id === updated.id ? updated : u)),
          };
        }),

      toggleUserStatus: (userId) =>
        set((state) => ({
          users: state.users.map((u) =>
            u.id === userId ? { ...u, status: u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' } : u,
          ),
        })),
    }),
    {
      name: 'estatehub-demo-auth',
      partialize: (state) => ({
        currentUser: state.currentUser,
        isAuthenticated: state.isAuthenticated,
      }),
    },
  ),
);
