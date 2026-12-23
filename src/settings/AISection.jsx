import { useState } from 'react';
import { Shield, CheckCircle2 } from 'lucide-react';

export default function AISection({ confidenceThreshold = 60, onUpdateSettings }) {
  const [sliderInput, setSliderInput] = useState(confidenceThreshold);
  const [geminiApiKey, setGeminiApiKey] = useState(() => { try { return localStorage.getItem('GEMINI_API_KEY') || ''; } catch { return ''; } });
  const [successMsg, setSuccessMsg] = useState('');

  const handleSave = (e) => {
    e.preventDefault();
    onUpdateSettings({
      confidenceThreshold: parseInt(sliderInput),
    });
    localStorage.setItem('GEMINI_API_KEY', geminiApiKey);
    setSuccessMsg('AI configurations saved successfully!');
    setTimeout(() => setSuccessMsg(''), 3000);
  };

  const handleClearKey = () => {
    setGeminiApiKey('');
    localStorage.removeItem('GEMINI_API_KEY');
    setSuccessMsg('Gemini API Key removed.');
    setTimeout(() => setSuccessMsg(''), 3000);
  };

  return (
    <div>
      {successMsg && (
        <div className="settings-success">
          <CheckCircle2 size={16} />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSave}>
        <div className="settings-card">
          <div className="settings-card-title">
            <Shield size={18} style={{ color: 'var(--color-purple)' }} />
            AI review threshold
          </div>
          <div className="settings-card-desc">
            Decide when a meeting's AI-suggested project needs your review.
          </div>

          <div className="settings-grid-2">
            <div className="settings-field">
              <label className="settings-label" htmlFor="ai-review-threshold" style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Human Review Trigger Threshold</span>
                <strong style={{ color: 'var(--color-cyan)' }}>{sliderInput}%</strong>
              </label>
              <input
                id="ai-review-threshold"
                type="range"
                aria-valuetext={`${sliderInput}%`}
                min="30"
                max="90"
                value={sliderInput}
                onChange={(e) => setSliderInput(parseInt(e.target.value))}
                className="settings-range"
                style={{ marginTop: '14px' }}
              />
              <div className="settings-hint">Meetings with AI confidence below this score are flagged for audit.</div>
            </div>
          </div>
        </div>

        <div className="settings-card">
          <div className="settings-card-title">
            <Shield size={18} style={{ color: 'var(--color-purple)' }} />
            Gemini GenAI Client Keys
          </div>
          <div className="settings-card-desc">
            Configure your Gemini API key and model selection for AI-powered features.
          </div>

          <div className="settings-field">
            <label className="settings-label" htmlFor="ai-gemini-key">Gemini API Key</label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                id="ai-gemini-key"
                type="password"
                className="settings-input"
                placeholder={geminiApiKey ? '••••••••••••••••••••' : 'Paste custom GEMINI_API_KEY...'}
                value={geminiApiKey}
                onChange={(e) => setGeminiApiKey(e.target.value)}
              />
              {geminiApiKey && (
                <button
                  type="button"
                  className="settings-btn settings-btn-danger"
                  onClick={handleClearKey}
                >
                  Clear
                </button>
              )}
            </div>
            <div className="settings-hint">Optional. Stored only in this browser. Without a key, LedgerAI suggests projects with a built-in keyword matcher.</div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="settings-btn settings-btn-primary">
            Save All AI Configurations
          </button>
        </div>
      </form>
    </div>
  );
}
