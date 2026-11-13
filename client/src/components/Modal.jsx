import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Only the topmost open modal responds to Escape and traps focus.
const openModals = [];

export default function Modal({ title, onClose, children, wide = false }) {
  const panelRef = useRef(null);
  const tokenRef = useRef({});
  const onCloseRef = useRef(onClose);
  const titleId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const token = tokenRef.current;
    const previouslyFocused = document.activeElement;
    openModals.push(token);

    const panel = panelRef.current;
    (panel.querySelector('[data-autofocus]') ?? panel).focus();

    const onKeyDown = (event) => {
      if (openModals.at(-1) !== token) return;
      if (event.key === 'Escape') {
        onCloseRef.current();
      } else if (event.key === 'Tab') {
        const focusable = [...panel.querySelectorAll(FOCUSABLE)];
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      openModals.splice(openModals.indexOf(token), 1);
      previouslyFocused?.focus?.();
    };
  }, []);

  return createPortal(
    <div
      className="fade-in fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/40 p-4 sm:py-12"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`slide-up w-full rounded-2xl bg-white shadow-lift outline-none ${wide ? 'max-w-4xl' : 'max-w-md'}`}
      >
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
          <h2 id={titleId} className="min-w-0 truncate text-lg font-semibold">
            {title}
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X className="size-4.5" />
          </button>
        </div>
        <div className="px-5 pb-5">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
