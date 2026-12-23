import { Palette } from 'lucide-react';

export default function AppearanceSection({ demoActive, onToggleDemo }) {
  return (
    <div>
      <div className="settings-card">
        <div className="settings-card-title">
          <Palette size={18} style={{ color: 'var(--color-cyan)' }} />
          Display Preferences
        </div>
        <div className="settings-card-desc">
          Customize how Leddger-AI looks and behaves.
        </div>

        <div className="settings-toggle">
          <div>
            <div className="settings-toggle-label">Demo Mode</div>
            <div className="settings-toggle-hint">Load pre-compiled mock datasets into the workspace.</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={!!demoActive}
            aria-label="Demo Mode"
            className={`plain-button settings-toggle-switch ${demoActive ? 'active' : ''}`}
            onClick={onToggleDemo}
          />
        </div>
      </div>
    </div>
  );
}
