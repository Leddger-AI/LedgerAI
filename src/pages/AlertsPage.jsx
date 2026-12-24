import { useLayoutEffect, useRef } from 'react';
import { Bell, CalendarX, Check, CircleAlert, TriangleAlert } from 'lucide-react';
import { Button, Card, EmptyState, PageHeader, useMoves } from '../ui';
import './time.css';

// What an alert is about, and where it is dealt with. The server makes the first three.
const KINDS = {
  budget_exceeded: { icon: CircleAlert, tone: 'bad', to: '/dashboard/budgets', action: 'Open budgets' },
  budget_warning: { icon: TriangleAlert, tone: 'warn', to: '/dashboard/budgets', action: 'Open budgets' },
  calendar_sync: { icon: CalendarX, tone: 'warn', to: '/dashboard/settings/integrations', action: 'Open integrations' },
};
const OTHER = { icon: Bell, tone: 'plain' };

const dateOf = (a) => (a.created_at ? new Date(a.created_at).toLocaleDateString([], { day: 'numeric', month: 'short' }) : '');

function Row({ alert, children }) {
  const { icon: Icon, tone } = KINDS[alert.type] || OTHER;
  return (
    <li data-row={alert.id} className="time-alert">
      <Icon size={20} aria-hidden="true" className={`time-alert-${tone}`} />
      <div className="time-row-text">
        <strong>{alert.title}</strong>
        {alert.desc && <span>{alert.desc}</span>}
        <span>{dateOf(alert)}</span>
      </div>
      <div className="ui-row">{children}</div>
    </li>
  );
}

/** What needs attention, newest first. All of it comes from the person's own data. */
export default function AlertsPage({ alerts, onSetResolved }) {
  const open = alerts.filter((a) => !a.resolved);
  const resolved = alerts.filter((a) => a.resolved);
  const page = useRef(null);
  const title = useRef(null);
  const next = useRef(null);

  useMoves(page);
  // The resolved row is gone; the keyboard goes on with the one after it.
  useLayoutEffect(() => {
    if (next.current === null) return;
    const rows = page.current.querySelectorAll('.time-inbox > li');
    (rows[Math.min(next.current, rows.length - 1)]?.querySelector('button') || title.current)?.focus();
    next.current = null;
  });

  return (
    <div className="ui-stack" ref={page}>
      <PageHeader titleRef={title} title="Alerts" description={open.length ? `${open.length} open` : 'Budgets close to their limit, and calendar problems.'} />
      {open.length === 0 ? (
        <EmptyState icon={Check} title="No active alerts">You get an alert when a project reaches 80% or 100% of its time budget, and when your calendar can no longer be read.</EmptyState>
      ) : (
        <ul className="time-list ui-card time-inbox">
          {open.map((alert, i) => {
            const { to, action } = KINDS[alert.type] || OTHER;
            return (
              <Row key={alert.id} alert={alert}>
                {to && <Button to={to} aria-label={`${action}: ${alert.title}`}>{action}</Button>}
                <Button kind="quiet" icon={Check} aria-label={`Mark resolved: ${alert.title}`} onClick={() => { next.current = i; onSetResolved(alert, true); }}>Resolve</Button>
              </Row>
            );
          })}
        </ul>
      )}
      {resolved.length > 0 && (
        <Card title="Resolved">
          <ul className="time-list">
            {resolved.map((alert) => (
              <Row key={alert.id} alert={alert}>
                <Button kind="quiet" aria-label={`Open again: ${alert.title}`} onClick={() => onSetResolved(alert, false)}>Open again</Button>
              </Row>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
