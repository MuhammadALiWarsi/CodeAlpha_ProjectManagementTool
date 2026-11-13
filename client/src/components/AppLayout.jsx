import { useEffect, useState } from 'react';
import { Link, Outlet } from 'react-router';
import { LogOut, UserRound, WifiOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import Avatar from './Avatar.jsx';
import Logo from './Logo.jsx';
import Menu from './Menu.jsx';
import NotificationBell from './NotificationBell.jsx';

const OFFLINE_NOTICE_DELAY_MS = 2500;

// Waits before showing, so the normal moment of connecting on page load doesn't flash a warning.
function useShowOffline(connected) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (connected) {
      setShow(false);
      return undefined;
    }
    const timer = setTimeout(() => setShow(true), OFFLINE_NOTICE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [connected]);
  return show;
}

export default function AppLayout() {
  const { user, logout } = useAuth();
  const { connected } = useSocket();
  const showOffline = useShowOffline(connected);

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-white px-4">
        <Link to="/" aria-label="Your projects">
          <Logo />
        </Link>
        <div className="flex items-center gap-1.5">
          {showOffline && (
            <span className="mr-1 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-900">
              <WifiOff className="size-3.5" /> Reconnecting…
            </span>
          )}
          <NotificationBell />
          <Menu
            label="Account"
            buttonClassName="cursor-pointer rounded-full"
            button={<Avatar user={user} size="md" showStatus title={user.name} />}
          >
            {(close) => (
              <>
                <div className="border-b border-line px-2.5 pt-1 pb-2">
                  <p className="truncate text-sm font-semibold">{user.name}</p>
                  <p className="truncate text-xs text-muted">{user.email}</p>
                </div>
                <div className="pt-1">
                  <Link to="/profile" className="menu-item" onClick={close}>
                    <UserRound className="size-4" /> Profile
                  </Link>
                  <button type="button" className="menu-item" onClick={logout}>
                    <LogOut className="size-4" /> Sign out
                  </button>
                </div>
              </>
            )}
          </Menu>
        </div>
      </header>
      <main className="flex min-h-0 flex-1 flex-col">
        <Outlet />
      </main>
    </div>
  );
}
