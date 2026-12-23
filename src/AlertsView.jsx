import { Bell, AlertTriangle, AlertCircle, Sparkles, Check, CheckCircle2 } from 'lucide-react';

// Map stored alert types to a visual tone
const toneOf = (type) => {
  if (type === 'danger' || type === 'budget_exceeded') return 'danger';
  if (type === 'warning' || type === 'budget_warning') return 'warning';
  return 'info';
};

const TONE_STYLE = {
  danger: { bg: 'rgba(244, 63, 94, 0.1)', fg: 'var(--color-pink)', Icon: AlertTriangle },
  warning: { bg: 'rgba(245, 158, 11, 0.1)', fg: 'var(--color-warning)', Icon: AlertCircle },
  info: { bg: 'rgba(14, 147, 132, 0.1)', fg: 'var(--color-cyan)', Icon: Sparkles },
};

/**
 * Alerts come only from the user's own data (time-budget thresholds and
 * low-confidence attributions). Nothing here is sample data.
 */
export default function AlertsView({ alerts = [], onResolveAlert }) {
  const activeAlerts = alerts.filter((a) => !a.resolved);
  const resolvedAlerts = alerts.filter((a) => a.resolved);

  return (
    <div className="alerts-view-container responsive-two-col">
      <section className="glass-panel" style={{ padding: '24px', minWidth: 0 }} aria-labelledby="alerts-active-title">
        <div className="section-header" style={{ marginBottom: '20px', borderBottom: 'none', paddingBottom: 0, flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ minWidth: 0 }}>
            <h2 className="section-title" id="alerts-active-title">
              <Bell size={18} style={{ color: 'var(--color-pink)', marginRight: '6px' }} aria-hidden="true" />
              Alerts
            </h2>
            <p className="section-subtitle">Time-budget warnings and meetings that need a project.</p>
          </div>
          <span className="confidence-badge low" style={{ padding: '4px 10px', fontSize: '11px', fontWeight: 'bold' }}>
            {activeAlerts.length} active
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {activeAlerts.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '48px 10px' }}>
              <CheckCircle2 size={40} style={{ color: 'var(--color-success)', marginBottom: '12px' }} aria-hidden="true" />
              <h3 style={{ fontSize: '16px', fontWeight: '600', color: 'var(--text-primary)' }}>No active alerts</h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginTop: '4px' }}>
                You&apos;ll see an alert here when a project reaches 80% of its time budget.
              </p>
            </div>
          ) : (
            activeAlerts.map((alert) => {
              const tone = TONE_STYLE[toneOf(alert.type)];
              return (
                <div className="glass-panel alert-item" key={alert.id} style={{ display: 'flex', gap: '16px', padding: '20px', minWidth: 0 }}>
                  <div style={{
                    width: '40px', height: '40px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    backgroundColor: tone.bg, color: tone.fg, flexShrink: 0,
                  }} aria-hidden="true">
                    <tone.Icon size={20} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h4 style={{ fontSize: '15px', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '6px', overflowWrap: 'anywhere' }}>{alert.title}</h4>
                    {alert.desc && (
                      <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: '1.5', marginBottom: '14px' }}>{alert.desc}</p>
                    )}
                    <button
                      type="button"
                      className="table-action-btn"
                      style={{
                        padding: '8px 14px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px',
                        backgroundColor: 'rgba(16, 185, 129, 0.1)', borderColor: 'rgba(16, 185, 129, 0.2)', color: 'var(--color-success)',
                      }}
                      onClick={() => onResolveAlert(alert.id)}
                      aria-label={`Mark resolved: ${alert.title}`}
                    >
                      <Check size={14} aria-hidden="true" /> Mark resolved
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      <section className="glass-panel" style={{ padding: '24px', minWidth: 0 }} aria-labelledby="alerts-resolved-title">
        <h3 id="alerts-resolved-title" style={{ fontSize: '16px', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <CheckCircle2 size={16} style={{ color: 'var(--color-success)' }} aria-hidden="true" />
          Resolved
        </h3>
        {resolvedAlerts.length === 0 ? (
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Alerts you resolve will be listed here.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {resolvedAlerts.map((item) => (
              <div key={item.id} style={{ padding: '14px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                <strong style={{ fontSize: '13px', color: 'var(--text-primary)', overflowWrap: 'anywhere' }}>{item.title}</strong>
                {item.desc && <p style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: '1.4', marginTop: '4px' }}>{item.desc}</p>}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
