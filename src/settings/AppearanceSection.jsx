import { Palette } from 'lucide-react';

export default function AppearanceSection({ demoActive, onToggleDemo }) {
  return (
    <div>
      <div className="settings-card">
        <div className="settings-card-title">
          <Palette size={18} style={{ color: 'var(--color-cyan)' }} />
          Display preferences
        </div>
        <div className="settings-card-desc">
          Customize how LedgerAI looks and behaves.
        </div>

        <div className="settings-toggle">
          <div>
            <div className="settings-toggle-label" id="demo-toggle-label">Demo mode</div>
            <div className="settings-toggle-hint">
              Explore the interface without an account. Demo mode shows empty screens and saves nothing.
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={!!demoActive}
            aria-labelledby="demo-toggle-label"
            className={`settings-toggle-switch ${demoActive ? 'active' : ''}`}
            onClick={onToggleDemo}
          />
        </div>
      </div>
    </div>
  );
}
