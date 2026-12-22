import { useState } from 'react';
import { Palette } from 'lucide-react';
import { showSuccess } from '../utils/feedback.js';

export default function AppearanceSection({ demoActive, onToggleDemo, defaultRate = 75, onUpdateSettings }) {
  const [rateInput, setRateInput] = useState(defaultRate);

  const handleSaveRate = (e) => {
    e.preventDefault();
    onUpdateSettings({ defaultRate: parseInt(rateInput) });
    showSuccess('Preferences saved!');
  };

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

      <form onSubmit={handleSaveRate}>
        <div className="settings-card">
          <div className="settings-card-title">
            <Palette size={18} style={{ color: 'var(--color-purple)' }} />
            Default Billing Rate
          </div>
          <div className="settings-card-desc">
            Set the default hourly rate used for cost calculations.
          </div>

          <div className="settings-field">
            <label htmlFor="appearance-default-hourly-rate" className="settings-label">Default Hourly Rate ($)</label>
            <input id="appearance-default-hourly-rate"
              type="number"
              className="settings-input"
              value={rateInput}
              onChange={(e) => setRateInput(e.target.value)}
            />
            <div className="settings-hint">Used as fallback when individual cost rates are unavailable.</div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="settings-btn settings-btn-primary">
              Save
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
