import { create } from 'zustand';
import { DEMO_NOTIFICATIONS } from '@/data/operations';
import type { AppNotification } from '@/types';

interface NotificationState {
  notifications: AppNotification[];
  addNotification: (n: Omit<AppNotification, 'id' | 'read' | 'createdAt'>) => void;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  toggleRead: (id: string) => void;
  unreadCount: () => number;
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  notifications: DEMO_NOTIFICATIONS,

  addNotification: (n) =>
    set((s) => ({
      notifications: [
        {
          ...n,
          id: `notif-${Date.now()}`,
          read: false,
          createdAt: new Date().toISOString(),
        },
        ...s.notifications,
      ],
    })),

  markAsRead: (id) =>
    set((s) => ({
      notifications: s.notifications.map((item) =>
        item.id === id ? { ...item, read: true } : item,
      ),
    })),

  toggleRead: (id) =>
    set((s) => ({
      notifications: s.notifications.map((item) =>
        item.id === id ? { ...item, read: !item.read } : item,
      ),
    })),

  markAllAsRead: () =>
    set((s) => ({
      notifications: s.notifications.map((item) => ({ ...item, read: true })),
    })),

  unreadCount: () => get().notifications.filter((n) => !n.read).length,
}));
