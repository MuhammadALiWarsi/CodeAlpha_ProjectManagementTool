import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api.js';
import { useAuth } from './AuthContext.jsx';
import { useSocket } from './SocketContext.jsx';
import { useToast } from './ToastContext.jsx';

const NotificationsContext = createContext(null);

export function notificationLink(notification) {
  const base = `/projects/${notification.projectId}`;
  return notification.taskId ? `${base}?task=${notification.taskId}` : base;
}

export function NotificationsProvider({ children }) {
  const { user } = useAuth();
  const { socket } = useSocket();
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const userId = user?.id;

  const load = useCallback(async () => {
    try {
      const data = await api('/notifications');
      setItems(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch {
      // The bell simply stays as it was; the next reconnect tries again.
    }
  }, []);

  useEffect(() => {
    if (userId) {
      load();
    } else {
      setItems([]);
      setUnreadCount(0);
    }
  }, [userId, load]);

  useEffect(() => {
    if (!socket) return undefined;

    const onCreated = (notification) => {
      setItems((current) => [notification, ...current.filter((n) => n.id !== notification.id)]);
      setUnreadCount((count) => count + 1);
      toast.info(`${notification.actor.name} ${notification.message}`, { to: notificationLink(notification) });
    };

    socket.on('notification:created', onCreated);
    socket.io.on('reconnect', load);
    return () => {
      socket.off('notification:created', onCreated);
      socket.io.off('reconnect', load);
    };
  }, [socket, toast, load]);

  const markRead = useCallback(async (notification) => {
    if (notification.read) return;
    setItems((current) => current.map((n) => (n.id === notification.id ? { ...n, read: true } : n)));
    setUnreadCount((count) => Math.max(0, count - 1));
    await api(`/notifications/${notification.id}/read`, { method: 'POST' }).catch(() => {});
  }, []);

  const markAllRead = useCallback(async () => {
    setItems((current) => current.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
    await api('/notifications/read-all', { method: 'POST' }).catch(() => {});
  }, []);

  const value = useMemo(
    () => ({ items, unreadCount, markRead, markAllRead }),
    [items, unreadCount, markRead, markAllRead],
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export const useNotifications = () => useContext(NotificationsContext);
