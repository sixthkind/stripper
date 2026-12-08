import { useStore } from '../state/store';
import type { Issue } from '../core/validate';
import { TopbarMenu } from './TopbarMenu';

/** The issues list; hovering an issue highlights its strip or rib. */
export function ChecksList({ issues, okText }: { issues: Issue[]; okText: string }) {
  const setHover = useStore((s) => s.setHoverStrip);
  if (issues.length === 0) return <p className="ok">{okText}</p>;
  return (
    <ul className="issues">
      {issues.map((i, n) => (
        <li key={n} className={i.severity} onMouseEnter={() => i.strip !== undefined && setHover(i.strip)} onMouseLeave={() => setHover(null)}>
          {i.message}
        </li>
      ))}
    </ul>
  );
}

/** Status badge for the top bar; click it to see the checks. */
export function ChecksBadge({ issues, okText }: { issues: Issue[]; okText: string }) {
  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  const notes = issues.length - errors - warnings;
  const label = errors
    ? `${errors} error${errors > 1 ? 's' : ''}`
    : warnings
      ? `${warnings} warning${warnings > 1 ? 's' : ''}`
      : notes
        ? `All good · ${notes} note${notes > 1 ? 's' : ''}`
        : 'All good';
  return (
    <TopbarMenu
      label={label}
      triggerClassName={`badge ${errors ? 'error' : warnings ? 'warning' : 'ok'}`}
      panelClassName="checks-popover"
      closeOnSelect={false}
      title="Show the checks"
    >
      <ChecksList issues={issues} okText={okText} />
    </TopbarMenu>
  );
}
