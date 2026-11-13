import { useEffect, useRef, useState } from 'react';

/**
 * A button with a popover. `children` receives a `close` function.
 * `panelClassName` positions and sizes the popover.
 */
export default function Menu({ button, buttonClassName = 'icon-btn', label, panelClassName = 'right-0 w-52', children }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        className={buttonClassName}
        aria-label={label}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {button}
      </button>
      {open && (
        <div className={`fade-in absolute top-full z-40 mt-1.5 rounded-xl border border-line bg-white p-1.5 shadow-lift ${panelClassName}`}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
