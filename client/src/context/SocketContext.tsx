import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { io, type Socket } from 'socket.io-client';
import { BASE_URL, apiPaths } from '../utils/apiPaths';
import api from '../utils/axios';
import { playNotificationChime } from '../utils/audio';
import { UserContext } from './UserContext';

export interface AppNotification {
  _id: string;
  type: string;
  title: string;
  message: string;
  link?: string;
  read: boolean;
  meta?: Record<string, unknown>;
  createdAt: string;
}

interface PresenceEntry {
  userId: string;
  name?: string;
  viewingTaskId?: string | null;
}

interface SocketContextValue {
  socket: Socket | null;
  connected: boolean;
  notifications: AppNotification[];
  unreadCount: number;
  refreshNotifications: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markUnread: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  clearNotifications: (readOnly?: boolean) => Promise<void>;
  presence: Record<string, PresenceEntry>;
}

const SocketContext = createContext<SocketContextValue>({
  socket: null,
  connected: false,
  notifications: [],
  unreadCount: 0,
  refreshNotifications: async () => {},
  markRead: async () => {},
  markUnread: async () => {},
  markAllRead: async () => {},
  deleteNotification: async () => {},
  clearNotifications: async () => {},
  presence: {},
});

export function SocketProvider({ children }: { children: ReactNode }) {
  const { user } = useContext(UserContext);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [presence, setPresence] = useState<Record<string, PresenceEntry>>({});
  const soundPrefsRef = useRef<{ soundEnabled: boolean; doNotDisturb: boolean }>({
    soundEnabled: true,
    doNotDisturb: false,
  });

  const refreshNotifications = useCallback(async () => {
    if (!localStorage.getItem('token')) return;
    try {
      const [listRes, prefRes] = await Promise.all([
        api.get(apiPaths.NOTIFICATIONS.LIST),
        api.get(apiPaths.NOTIFICATIONS.PREFERENCES).catch(() => null),
      ]);
      setNotifications(listRes.data.data?.notifications || []);
      setUnreadCount(listRes.data.data?.unreadCount || 0);
      const prefs = prefRes?.data?.data;
      if (prefs) {
        soundPrefsRef.current = {
          soundEnabled: prefs.soundEnabled ?? true,
          doNotDisturb: prefs.doNotDisturb ?? false,
        };
      }
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    const onPrefsUpdated = (e: Event) => {
      const detail = (
        e as CustomEvent<{ soundEnabled?: boolean; doNotDisturb?: boolean }>
      ).detail;
      if (!detail) return;
      soundPrefsRef.current = {
        soundEnabled: detail.soundEnabled ?? soundPrefsRef.current.soundEnabled,
        doNotDisturb: detail.doNotDisturb ?? soundPrefsRef.current.doNotDisturb,
      };
    };
    window.addEventListener('notification-prefs-updated', onPrefsUpdated);
    return () =>
      window.removeEventListener('notification-prefs-updated', onPrefsUpdated);
  }, []);

  useEffect(() => {
    if (!user?._id) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    void refreshNotifications();
  }, [user?._id, refreshNotifications]);

  useEffect(() => {
    if (!user) {
      socket?.disconnect();
      setSocket(null);
      setConnected(false);
      return;
    }

    const token = localStorage.getItem('token');
    if (!token) return;

    const s = io(BASE_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));

    s.on('notification', (n: AppNotification) => {
      setNotifications((prev) => [n, ...prev].slice(0, 50));
      setUnreadCount((c) => c + 1);
      if (
        soundPrefsRef.current.soundEnabled &&
        !soundPrefsRef.current.doNotDisturb
      ) {
        playNotificationChime();
      }
    });

    s.on(
      'presence_update',
      (p: { userId: string; name?: string; viewingTaskId: string | null }) => {
        setPresence((prev) => {
          const next = { ...prev };
          if (!p.viewingTaskId) {
            delete next[p.userId];
          } else {
            next[p.userId] = {
              userId: p.userId,
              name: p.name,
              viewingTaskId: p.viewingTaskId,
            };
          }
          return next;
        });
      },
    );

    setSocket(s);

    return () => {
      s.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?._id]);

  const markRead = useCallback(async (id: string) => {
    await api.put(apiPaths.NOTIFICATIONS.READ.replace(':id', id));
    setNotifications((prev) =>
      prev.map((n) => (n._id === id ? { ...n, read: true } : n)),
    );
    setUnreadCount((c) => Math.max(0, c - 1));
  }, []);

  const markUnread = useCallback(async (id: string) => {
    await api.put(apiPaths.NOTIFICATIONS.UNREAD.replace(':id', id));
    setNotifications((prev) =>
      prev.map((n) => (n._id === id ? { ...n, read: false } : n)),
    );
    setUnreadCount((c) => c + 1);
  }, []);

  const markAllRead = useCallback(async () => {
    await api.put(apiPaths.NOTIFICATIONS.READ_ALL);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
  }, []);

  const deleteNotification = useCallback(async (id: string) => {
    await api.delete(apiPaths.NOTIFICATIONS.DELETE.replace(':id', id));
    setNotifications((prev) => {
      const item = prev.find((n) => n._id === id);
      if (item && !item.read) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
      return prev.filter((n) => n._id !== id);
    });
  }, []);

  const clearNotifications = useCallback(async (readOnly = true) => {
    await api.delete(`${apiPaths.NOTIFICATIONS.CLEAR}?readOnly=${readOnly}`);
    if (readOnly) {
      setNotifications((prev) => prev.filter((n) => !n.read));
    } else {
      setNotifications([]);
      setUnreadCount(0);
    }
  }, []);

  const value = useMemo(
    () => ({
      socket,
      connected,
      notifications,
      unreadCount,
      refreshNotifications,
      markRead,
      markUnread,
      markAllRead,
      deleteNotification,
      clearNotifications,
      presence,
    }),
    [
      socket,
      connected,
      notifications,
      unreadCount,
      refreshNotifications,
      markRead,
      markUnread,
      markAllRead,
      deleteNotification,
      clearNotifications,
      presence,
    ],
  );

  return (
    <SocketContext.Provider value={value}>{children}</SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}

export default SocketContext;
