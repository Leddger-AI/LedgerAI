import { useState } from 'react';
import { Download, FileSpreadsheet, FileText, File, Clock, Check, Loader2, AlertTriangle } from 'lucide-react';
import { getAuthToken } from './supabaseAuth';
import './pages/HomePages.css';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const FORMATS = [
  { id: 'csv', label: 'CSV', desc: 'Plain table, opens in Excel or Sheets', icon: FileSpreadsheet },
  { id: 'xlsx', label: 'Excel', desc: 'Excel workbook (.xlsx)', icon: FileSpreadsheet },
  { id: 'pdf', label: 'PDF', desc: 'Print-ready summary', icon: FileText },
  { id: 'json', label: 'JSON', desc: 'For scripts and integrations', icon: File },
];

const SCOPES = [
  { key: 'meetings', label: 'Meetings' },
  { key: 'projects', label: 'Projects & time budgets' },
  { key: 'candidates', label: 'Candidates' },
  { key: 'team', label: 'Team' },
];

/**
 * Exports the user's own records. History lists only exports made in this
 * session — there are no sample entries.
 */
export default function ExportView() {
  const [format, setFormat] = useState('csv');
  const [scope, setScope] = useState(SCOPES[0].key);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [history, setHistory] = useState([]);

  const scopeLabel = SCOPES.find((s) => s.key === scope)?.label || scope;

  const handleExport = async () => {
    setBusy(true);
    setError(null);
    const filename = `ledgerai-${scope}-${new Date().toISOString().slice(0, 10)}.${format}`;
    try {
      const token = await getAuthToken();
      if (!token || token === 'demo-access-token') {
        setError('Sign in to export your data. Demo mode has no data to export.');
        return;
      }
      let size = '';
      if (format === 'xlsx') {
        const res = await fetch(`${API_BASE_URL}/api/export?scope=${scope}&format=json`, { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) throw new Error('export');
        const data = await res.json();
        // Loaded on demand: the spreadsheet library is large
        const XLSX = await import('xlsx');
        const ws = XLSX.utils.json_to_sheet(data.rows?.length ? data.rows : [{ Info: 'No records yet' }]);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, scope);
        XLSX.writeFile(wb, filename);
        size = `${data.rows?.length || 0} rows`;
      } else {
        const res = await fetch(`${API_BASE_URL}/api/export?scope=${scope}&format=${format}`, { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) throw new Error('export');
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        size = `${Math.max(1, Math.round(blob.size / 1024))} KB`;
      }
      setHistory((prev) => [{ id: Date.now(), name: filename, format: format.toUpperCase(), size, at: new Date() }, ...prev]);
    } catch {
      setError('The export failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="home-page">
      <div className="home-head">
        <h2>Export</h2>
        <p>Download your meetings, projects, candidates or team as a file.</p>
      </div>

      {error && <div className="ea-test-status error"><AlertTriangle size={14} />{error}</div>}

      <div className="home-card home-form">
        <fieldset className="plain-fieldset">
          <legend className="home-title">What to export</legend>
          <div className="chip-filter" style={{ marginTop: '8px' }}>
            {SCOPES.map((s) => (
              <button key={s.key} type="button" className={`chip-filter-btn ${scope === s.key ? 'on' : ''}`} aria-pressed={scope === s.key} onClick={() => setScope(s.key)}>
                {s.label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="plain-fieldset">
          <legend className="home-title">Format</legend>
          <div className="option-grid" style={{ marginTop: '8px' }}>
            {FORMATS.map((f) => (
              <button key={f.id} type="button" className={`option-card ${format === f.id ? 'on' : ''}`} aria-pressed={format === f.id} onClick={() => setFormat(f.id)}>
                <f.icon size={18} aria-hidden="true" />
                <span><b>{f.label}</b><small>{f.desc}</small></span>
              </button>
            ))}
          </div>
        </fieldset>

        <div>
          <button type="button" className="home-btn primary" onClick={handleExport} disabled={busy}>
            {busy ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
            {busy ? 'Preparing…' : `Export ${scopeLabel} as ${FORMATS.find((f) => f.id === format)?.label}`}
          </button>
        </div>
      </div>

      <div className="home-card">
        <h3 className="home-title" style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
          <Clock size={15} aria-hidden="true" /> Exports this session
        </h3>
        {history.length === 0 ? (
          <p className="home-meta">Nothing exported yet.</p>
        ) : history.map((item) => (
          <div key={item.id} className="home-row">
            <Check size={15} style={{ color: 'var(--teal-dark)' }} aria-hidden="true" />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="home-title" style={{ overflowWrap: 'anywhere' }}>{item.name}</div>
              <div className="home-meta">{item.size} · {item.at.toLocaleTimeString()}</div>
            </div>
            <span className="home-chip">{item.format}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
