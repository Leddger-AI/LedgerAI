import { AlertCircle, AlertTriangle, Bell, Check, CheckCircle2, Sparkles } from 'lucide-react';
import './pages/HomePages.css';

const ICON = { danger: AlertTriangle, warning: AlertCircle };
const COLOR = { danger: 'var(--text-danger)', warning: 'var(--text-warning)' };
const when = (time) => (time ? new Date(time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '');

// Where to do something about an alert the product created.
const PLACES = [
  ['budget:', 'Budgets', 'Open budgets'],
  ['expensive:', 'Calendar', 'Open calendar'],
  ['calendar-sync:', 'SettingsIntegrations', 'Open integrations'],
];

export default function AlertsView({ alerts, onResolveAlert, onNavigate }) {
  const active = alerts.filter((alert) => !alert.resolved);
  const resolved = alerts.filter((alert) => alert.resolved)
    .sort((a, b) => new Date(b.resolvedAt || b.createdAt) - new Date(a.resolvedAt || a.createdAt)).slice(0, 20);

  return (
    <div className="home-page">
      <div className="home-head">
        <h2>Alerts</h2>
        <p>Projects close to their monthly cap, expensive meetings, and calendar problems.</p>
      </div>
      <div className="split-grid">
        <section className="home-card" aria-label="Active alerts">
          <h3><Bell size={16} aria-hidden="true" style={{ verticalAlign: '-2px' }} /> {active.length} active</h3>
          {active.length === 0 ? (
            <div className="home-empty"><CheckCircle2 size={28} style={{ color: 'var(--text-success)' }} /><p>Nothing needs your attention.</p></div>
          ) : active.map((alert) => {
            const Icon = ICON[alert.type] || Sparkles;
            const place = PLACES.find(([prefix]) => alert.key?.startsWith(prefix));
            return (
              <article key={alert.id} className="home-row" aria-label={alert.title}>
                <Icon size={18} aria-hidden="true" style={{ color: COLOR[alert.type] || 'var(--text-secondary)', flexShrink: 0 }} />
                <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                  <div className="home-title" style={{ overflowWrap: 'anywhere' }}>{alert.title}</div>
                  <div className="home-meta">{alert.desc}</div>
                  <div className="home-meta">{when(alert.createdAt)}</div>
                </div>
                <div className="home-actions">
                  {place && <button type="button" className="home-btn" onClick={() => onNavigate(place[1])}>{place[2]}</button>}
                  <button type="button" className="home-btn teal" aria-label={`Resolve: ${alert.title}`} onClick={() => onResolveAlert(alert.id)}><Check size={14} /> Resolve</button>
                </div>
              </article>
            );
          })}
        </section>
        <section className="home-card" aria-label="Resolved alerts">
          <h3>Resolved</h3>
          {resolved.length === 0 ? <p className="home-empty">Nothing resolved yet.</p> : resolved.map((alert) => (
            <div key={alert.id} className="home-row">
              <div style={{ minWidth: 0 }}>
                <div className="home-title" style={{ overflowWrap: 'anywhere' }}>{alert.title}</div>
                <div className="home-meta">{alert.desc}</div>
                <div className="home-meta">{when(alert.resolvedAt)}</div>
              </div>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
