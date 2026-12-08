import { useEffect, useRef, useState, type ReactNode } from 'react';

interface Props {
  label: ReactNode;
  active?: boolean;
  children: ReactNode;
  /** Replaces the trigger's default class (e.g. to style it as a badge). */
  triggerClassName?: string;
  panelClassName?: string;
  /** Close when anything inside the panel is clicked (default). Off for panels that are read, not picked from. */
  closeOnSelect?: boolean;
  title?: string;
}

/** Small dropdown for the top bar. Closes on outside click, Escape, or item selection. */
export function TopbarMenu({ label, active, children, triggerClassName, panelClassName, closeOnSelect = true, title }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className="topbar-menu" ref={ref}>
      <button
        type="button"
        className={triggerClassName ?? (active ? 'menu-trigger active' : 'menu-trigger')}
        aria-haspopup="true"
        aria-expanded={open}
        title={title}
        onClick={() => setOpen((o) => !o)}
      >
        {label}
        <span className="caret" aria-hidden="true">
          ▾
        </span>
      </button>
      {open && (
        <div className={panelClassName ? `menu-panel ${panelClassName}` : 'menu-panel'} onClick={closeOnSelect ? () => setOpen(false) : undefined}>
          {children}
        </div>
      )}
    </div>
  );
}
