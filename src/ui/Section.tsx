import { Children, isValidElement, useRef, useState, type KeyboardEvent, type ReactElement, type ReactNode } from 'react';

const STORAGE_KEY = 'stripart.tab';

function readTab(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveTab(title: string) {
  try {
    localStorage.setItem(STORAGE_KEY, title);
  } catch {
    // Storage can be blocked; the panel just opens on its first tab next time.
  }
}

/** One tab of a `TabbedPanel`. `title` is the tab's label. */
export function Section({ children }: { title: string; children: ReactNode }) {
  return <div className="section-body">{children}</div>;
}

/** The side panel: one tab per `Section` child. The chosen tab is remembered, and shared by every mode, since they use the same titles. */
export function TabbedPanel({ children }: { children: ReactNode }) {
  const sections = Children.toArray(children).filter(isValidElement) as ReactElement<{ title: string }>[];
  const titles = sections.map((s) => s.props.title);
  const [tab, setTab] = useState(readTab);
  const active = tab && titles.includes(tab) ? tab : titles[0];
  const panelRef = useRef<HTMLElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const select = (title: string) => {
    setTab(title);
    saveTab(title);
    panelRef.current?.scrollTo({ top: 0 });
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const i = (titles.indexOf(active) + step + titles.length) % titles.length;
    select(titles[i]);
    tabRefs.current[i]?.focus();
  };

  return (
    <aside className="panel" ref={panelRef}>
      <div className="panel-tabs" role="tablist" onKeyDown={onKeyDown} style={{ gridTemplateColumns: `repeat(${titles.length}, 1fr)` }}>
        {titles.map((t, i) => (
          <button
            key={t}
            ref={(el) => (tabRefs.current[i] = el)}
            role="tab"
            id={`tab-${t}`}
            aria-selected={t === active}
            aria-controls="panel-tabpanel"
            tabIndex={t === active ? 0 : -1}
            className={t === active ? 'active' : ''}
            onClick={() => select(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="panel-tabpanel" aria-labelledby={`tab-${active}`}>
        {sections.find((s) => s.props.title === active)}
      </div>
    </aside>
  );
}

/** A collapsed group of rarely changed settings inside a section. `open` only sets how it starts. */
export function Sub({ title, children, open = false }: { title: string; children: ReactNode; open?: boolean }) {
  const [isOpen, setOpen] = useState(open);
  return (
    <details className="sub" open={isOpen} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{title}</summary>
      <div className="sub-group">{children}</div>
    </details>
  );
}

/** Indents settings that belong to the option just above them. */
export function Group({ children }: { children: ReactNode }) {
  return <div className="sub-group">{children}</div>;
}
