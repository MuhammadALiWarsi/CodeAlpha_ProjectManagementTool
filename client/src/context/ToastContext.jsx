import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { X } from 'lucide-react';

const ToastContext = createContext(null);
const TOAST_MS = 5000;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback(
    (message, options = {}) => {
      const id = nextId.current++;
      setToasts((current) => [...current.slice(-3), { id, message, ...options }]);
      setTimeout(() => dismiss(id), TOAST_MS);
    },
    [dismiss],
  );

  const value = useMemo(
    () => ({ info: (message, options) => show(message, options), error: (message) => show(message, { tone: 'error' }) }),
    [show],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed right-4 bottom-4 z-[70] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2" aria-live="polite">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`slide-up pointer-events-auto flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-sm shadow-lift ${
              toast.tone === 'error' ? 'bg-danger text-white' : 'bg-ink text-white'
            }`}
          >
            {toast.to ? (
              <Link to={toast.to} onClick={() => dismiss(toast.id)} className="min-w-0 flex-1 hover:underline">
                {toast.message}
              </Link>
            ) : (
              <p className="min-w-0 flex-1">{toast.message}</p>
            )}
            <button type="button" onClick={() => dismiss(toast.id)} aria-label="Dismiss" className="cursor-pointer opacity-70 hover:opacity-100">
              <X className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
