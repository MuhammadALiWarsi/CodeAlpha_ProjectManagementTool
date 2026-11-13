import { Bell } from 'lucide-react';
import { useNavigate } from 'react-router';
import { notificationLink, useNotifications } from '../context/NotificationsContext.jsx';
import { timeAgo } from '../lib/format.js';
import Avatar from './Avatar.jsx';
import Menu from './Menu.jsx';

export default function NotificationBell() {
  const { items, unreadCount, markRead, markAllRead } = useNotifications();
  const navigate = useNavigate();

  return (
    <Menu
      label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}
      panelClassName="fixed! inset-x-3 top-14! sm:absolute! sm:inset-x-auto sm:top-full! sm:right-0 sm:w-96"
      button={
        <span className="relative">
          <Bell className="size-4.5" />
          {unreadCount > 0 && (
            <span className="absolute -top-2 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </span>
      }
    >
      {(close) => (
        <>
          <div className="flex items-center justify-between px-2.5 py-1.5">
            <h2 className="text-sm font-semibold">Notifications</h2>
            {unreadCount > 0 && (
              <button type="button" className="cursor-pointer text-xs font-medium text-accent hover:underline" onClick={markAllRead}>
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 && <p className="px-2.5 py-8 text-center text-sm text-muted">Nothing yet. Assignments and mentions will appear here.</p>}
            {items.map((notification) => (
              <button
                key={notification.id}
                type="button"
                className={`flex w-full cursor-pointer items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-paper ${notification.read ? '' : 'bg-accent-soft/60'}`}
                onClick={() => {
                  markRead(notification);
                  close();
                  navigate(notificationLink(notification));
                }}
              >
                <Avatar user={notification.actor} />
                <span className="min-w-0 flex-1 text-sm">
                  <span className="font-semibold">{notification.actor.name}</span> {notification.message}
                  <span className="mt-0.5 block text-xs text-muted">
                    {notification.project.name} · {timeAgo(notification.createdAt)}
                  </span>
                </span>
                {!notification.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-accent" aria-label="Unread" />}
              </button>
            ))}
          </div>
        </>
      )}
    </Menu>
  );
}
