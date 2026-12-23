import { useEffect, useState } from 'react';
import { DollarSign, Loader2, Sparkles } from 'lucide-react';
import { api } from '../utils/api.js';
import { showError, showSuccess } from '../utils/feedback.js';

const FIELDS = ['defaultHourlyRate', 'expensiveMeetingCost', 'confidenceThreshold', 'aiTagging'];

export default function AISection({ onChanged }) {
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    localStorage.removeItem('GEMINI_API_KEY'); // an earlier version kept a key in the browser
    api('/meeting-settings').then(setSettings, (failure) => setError(failure.message));
  }, []);

  if (error) return <div className="settings-card" role="alert">{error}</div>;
  if (!settings) return <div className="settings-card" role="status"><Loader2 size={16} className="spin" /> Loading settings…</div>;

  const set = (name, value) => setSettings({ ...settings, [name]: value });
  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      setSettings(await api('/meeting-settings', { method: 'PUT', body: Object.fromEntries(FIELDS.map((name) => [name, settings[name]])) }));
      showSuccess('Settings saved.');
      onChanged?.();
    } catch (failure) {
      showError(failure.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save}>
      <div className="settings-card">
        <div className="settings-card-title"><DollarSign size={18} aria-hidden="true" /> Meeting cost</div>
        <div className="settings-card-desc">A new rate applies to coming meetings. Past ones keep their cost.</div>
        <div className="settings-grid-2">
          <div className="settings-field">
            <label htmlFor="ai-default-rate" className="settings-label">Default hourly rate per person ($)</label>
            <input id="ai-default-rate" type="number" min="0" step="0.01" required className="settings-input" value={settings.defaultHourlyRate} onChange={(event) => set('defaultHourlyRate', event.target.value)} />
            <div className="settings-hint">For people without their own or a department rate. Set those in Teams.</div>
          </div>
          <div className="settings-field">
            <label htmlFor="ai-expensive" className="settings-label">Alert me when one meeting costs ($)</label>
            <input id="ai-expensive" type="number" min="0" step="0.01" required className="settings-input" value={settings.expensiveMeetingCost} onChange={(event) => set('expensiveMeetingCost', event.target.value)} />
            <div className="settings-hint">This much or more. Enter 0 for no alerts.</div>
          </div>
        </div>
      </div>

      <div className="settings-card">
        <div className="settings-card-title"><Sparkles size={18} aria-hidden="true" /> Choosing a project</div>
        <div className="settings-card-desc">Your earlier choices and your project keywords are used first. AI is only asked about meetings they do not cover.</div>
        <div className="settings-toggle">
          <div>
            <div className="settings-toggle-label">Ask AI about the rest</div>
            <div className="settings-toggle-hint">
              {settings.aiAvailable
                ? 'Sends meeting titles and your project names, descriptions and keywords to Google Gemini. No attendees, emails or times.'
                : 'Not available: an administrator has to add a Gemini key to the server first.'}
            </div>
          </div>
          <button type="button" role="switch" aria-checked={settings.aiTagging} aria-label="Ask AI about the rest" disabled={!settings.aiAvailable && !settings.aiTagging} className={`plain-button settings-toggle-switch ${settings.aiTagging ? 'active' : ''}`} onClick={() => set('aiTagging', !settings.aiTagging)} />
        </div>
        <div className="settings-field" style={{ marginTop: '18px' }}>
          <label htmlFor="ai-threshold" className="settings-label">Send to review when less sure than {settings.confidenceThreshold}%</label>
          <input id="ai-threshold" type="range" min="30" max="95" step="5" className="settings-range" value={settings.confidenceThreshold} onChange={(event) => set('confidenceThreshold', Number(event.target.value))} />
          <div className="settings-hint">Higher means you check more meetings yourself in the Attribution Queue.</div>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="submit" className="settings-btn settings-btn-primary" disabled={saving}>{saving && <Loader2 size={14} className="spin" />} Save settings</button>
      </div>
    </form>
  );
}
