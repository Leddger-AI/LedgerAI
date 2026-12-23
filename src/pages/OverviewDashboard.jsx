import { useState, useEffect, useMemo } from 'react';
import {
  ResponsiveContainer, AreaChart, Area,
} from 'recharts';
import {
  Search, Mic, CalendarDays, ArrowRight, Lock, Mail, ShieldCheck,
} from 'lucide-react';
import { getAuthToken } from '../supabaseAuth';
import { api } from '../utils/api.js';
import { UNASSIGNED, money, spentThisMonth } from '../utils/meetings.js';
import './OverviewDashboard.css';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const ACCENT = '#E4573D';

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x.getTime();
}

// Enter and Space both press a button; stop Space from scrolling the page.
const isPress = (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return false;
  event.preventDefault();
  return true;
};

export default function OverviewDashboard({ dynamicData, projectSpendsSum, meetings, onChanged, onNavigate }) {
  const [senderOk, setSenderOk] = useState(null);
  const [query, setQuery] = useState('');
  const [chip, setChip] = useState('All');
  const [range, setRange] = useState('Today');
  const [model, setModel] = useState('approval');
  const [dayFilter, setDayFilter] = useState(null);
  const [rolesSummary, setRolesSummary] = useState(null);
  const [threshold, setThreshold] = useState('');
  const [thresholdMsg, setThresholdMsg] = useState(null);
  const [now] = useState(() => Date.now());
  const go = (tab) => onNavigate && onNavigate(tab);

  const today = new Date();
  const year = today.getFullYear();
  const monthIdx = today.getMonth();
  const dayNum = today.getDate();
  const weekday = today.toLocaleDateString('en-US', { weekday: 'short' });
  const monthName = today.toLocaleDateString('en-US', { month: 'long' });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const token = await getAuthToken();
        if (!token) return;
        const [aRes, dRes] = await Promise.all([
          fetch(`${API_BASE_URL}/api/email/accounts`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => null),
          fetch(`${API_BASE_URL}/api/drafts`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => null),
        ]);
        if (cancelled) return;
        if (aRes && aRes.ok) {
          const d = await aRes.json().catch(() => ({}));
          setSenderOk((d.accounts || []).length > 0);
        }
        if (dRes && dRes.ok) {
          const d = await dRes.json().catch(() => ({}));
          const drafts = d.drafts || [];
          setRolesSummary({
            active: drafts.filter((x) => x.status === 'active').length,
            drafts: drafts.filter((x) => x.status === 'draft').length,
          });
        }
      } catch { /* widgets stay in local-data mode */ }
    })();
    return () => { cancelled = true; };
  }, []);

  const activeDays = useMemo(() => {
    const set = new Set();
    meetings.forEach((m) => {
      const t = m.start_time;
      const d = t ? new Date(t).getTime() : NaN;
      if (!Number.isNaN(d)) set.add(startOfDay(d));
    });
    return set;
  }, [meetings]);

  const monthCells = useMemo(() => {
    const first = new Date(year, monthIdx, 1).getDay();
    const days = new Date(year, monthIdx + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < (first + 6) % 7; i++) cells.push(null);
    for (let d = 1; d <= Math.min(days, 31); d++) cells.push(d);
    // 6 rows: 31-day months starting on a weekend need up to 42 cells
    return cells.slice(0, 42);
  }, [year, monthIdx]);

  const hasDay = (d) => {
    if (!d) return false;
    return activeDays.has(startOfDay(new Date(year, monthIdx, d)));
  };

  const activity = useMemo(() => {
    const q = query.toLowerCase();
    return meetings
      .filter((m) => (m.title || '').toLowerCase().includes(q) || m.projectCosts.some((part) => part.project.toLowerCase().includes(q)))
      .filter((m) => {
        if (dayFilter) {
          const t = m.start_time;
          const d = t ? new Date(t).getTime() : NaN;
          if (Number.isNaN(d) || startOfDay(d) !== dayFilter) return false;
        }
        if (chip === 'Team') return m.attendeeCount > 1;
        if (chip === 'Insights') return m.status === 'needs_review';
        if (chip === 'Today') {
          const t = m.start_time;
          const d = t ? new Date(t).getTime() : NaN;
          return !Number.isNaN(d) && startOfDay(d) === startOfDay(new Date());
        }
        return true;
      })
      .slice(0, 5);
  }, [meetings, query, chip, dayFilter]);

  const top4 = useMemo(() => {
    const total = projectSpendsSum.reduce((a, p) => a + p.cost, 0) || 1;
    return projectSpendsSum.slice(0, 4).map((p) => ({ ...p, share: Math.round((p.cost / total) * 100) }));
  }, [projectSpendsSum]);

  const maxAct = Math.max(1, ...activity.map((m) => Number(m.cost) || 0));
  const trend = dynamicData.costOverTime || [];
  // No fabricated fallback: with no data there is no trend to report.
  const delta = trend.length > 1 && trend[0].cost > 0
    ? Math.round(((trend[trend.length - 1].cost - trend[0].cost) / trend[0].cost) * 100)
    : null;
  const reviewOpen = dynamicData.anomalies;

  // Only meetings that have started: later ones have not cost anything yet.
  const rangedMeetings = useMemo(() => {
    const started = meetings.filter((m) => m.start_time && !m.isPlanned);
    if (range === 'All') return started;
    if (range === 'Month') return spentThisMonth(started);
    const from = startOfDay(now) - (range === 'Week' ? 6 : 0) * 86400000;
    return started.filter((m) => new Date(m.start_time).getTime() >= from);
  }, [meetings, range, now]);
  const rangedCost = rangedMeetings.reduce((a, m) => a + m.cost, 0);
  const rangedMinutes = rangedMeetings.reduce((a, m) => a + m.minutes, 0);
  const burnPerMin = rangedMinutes ? rangedCost / rangedMinutes : 0;
  const share = (sum) => (rangedMeetings.length ? Math.round(sum / rangedMeetings.length) : null);
  const approvalRate = share(rangedMeetings.filter((m) => m.status === 'approved').length * 100);
  const avgConf = share(rangedMeetings.reduce((a, m) => a + m.confidence, 0));
  const shownAccuracy = model === 'approval' ? approvalRate : avgConf;
  const accuracyLabel = shownAccuracy === null ? '—' : `${shownAccuracy}%`;
  const needsReview = meetings.filter((m) => m.status === 'needs_review').slice(0, 4);
  const topProject = top4.find((project) => project.name !== UNASSIGNED);

  const setCap = async () => {
    const monthlyCap = Number(threshold);
    if (!monthlyCap || monthlyCap <= 0) { setThresholdMsg('Enter an amount first.'); return; }
    try {
      await api('/budgets', { method: 'POST', body: { project: topProject.name, monthlyCap } });
      setThresholdMsg(`Monthly cap saved: ${money(monthlyCap)}. You get an alert at 80% and 100%.`);
      setThreshold('');
      onChanged?.();
    } catch (error) {
      setThresholdMsg(error.message);
    }
  };

  return (
    <div className="ov-wrap">
      <div className="ov-topbar">
        <div className="ov-date">
          <span className="ov-daynum">{dayNum}</span>
          <span className="ov-daymeta">{weekday},<br />{monthName}</span>
        </div>
        <button type="button" className="ov-tasks" onClick={() => go('Attribution')}>
          Show my Tasks {reviewOpen > 0 && <span className="ov-countbadge">{reviewOpen}</span>} <ArrowRight size={15} />
        </button>
        <button type="button"
          className="ov-iconbtn"
          onClick={() => go('Calendar')}
          title={meetings.filter((m) => { const t = m.start_time; return t && startOfDay(t) === startOfDay(new Date()); }).length + ' meetings today'}
        >
          <CalendarDays size={16} />
          {activeDays.size > 0 && <span className="ov-dot" />}
        </button>
        <button type="button" className="ov-ask" onClick={() => go('Knowledge Base')}>
          <b>Hey, Need help? <span role="img" aria-label="wave">👋</span></b>
          <span>Just ask me anything!</span>
        </button>
        <button type="button" className="ov-iconbtn" title="Ask the knowledge base" onClick={() => go('Knowledge Base')}><Mic size={16} /></button>
      </div>

      <div className="ov-bento">
        <div className="ov-card b-wallet">
          <div className="ov-cardhead"><span className="ov-label">Meeting spend this month</span></div>
          <div className="ov-sub">Time-cost, not money out</div>
          <div className="ov-cardnum">{money(dynamicData.totalCost)}</div>
          <div className="ov-sub"><b>${burnPerMin.toFixed(2)}/min</b> on average, {range === 'All' ? 'all time' : range === 'Today' ? 'today' : `this ${range.toLowerCase()}`}</div>
          <div className="ov-btnrow">
            <button type="button" className="ov-pill dark" onClick={() => go('Live Ticker')}>Tick</button>
            <button type="button" className="ov-pill" onClick={() => go('Budgets')}>Cap</button>
          </div>
          <div className="ov-feerow">
            <span className="ov-sub">Accuracy <b>{accuracyLabel}</b></span>
            <button type="button" className="ov-link" onClick={() => go('Budgets')}>Edit caps limitation</button>
          </div>
        </div>

        <div className="ov-card b-attr">
          <div className="ov-kv"><span className="ov-label">Meeting cost</span>
            <select className="ov-mini" value={range} onChange={(e) => setRange(e.target.value)} aria-label="Range">
              {['Today', 'Week', 'Month', 'All'].map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div className="ov-big">{money(rangedCost)}</div>
          <div className="ov-kv" style={{ marginTop: '10px' }}><span className="ov-label">Accuracy</span>
            <select className="ov-mini" value={model} onChange={(e) => setModel(e.target.value)} aria-label="Model" title={model === 'approval' ? 'Share of approved meetings' : 'Average AI confidence'}>
              <option value="approval">Approvals</option>
              <option value="confidence">AI confidence</option>
            </select>
          </div>
          <div className="ov-big">{accuracyLabel}</div>
          <div className="ov-sub">To review <b style={{ color: '#B93A22' }}>{dynamicData.anomalies}</b> · Unattributed <b>{dynamicData.unattributedHours}h</b></div>
          <button type="button" className="ov-link" onClick={() => go('Template Analytics')}>View on chart mode</button>
        </div>

        <div className="ov-card b-trend" role="button" tabIndex={0} title="Open Template Analytics" onClick={() => go('Template Analytics')} onKeyDown={(e) => { if (isPress(e)) go('Template Analytics'); }} style={{ cursor: 'pointer' }}>
          <div className="ov-cardhead"><b>Trend</b>{delta === null ? <span className="ov-sub">{trend.length ? 'this month' : 'no data'}</span> : <span className={`ov-delta ${delta >= 0 ? 'up' : 'down'}`}>{delta >= 0 ? '+' : ''}{delta}%</span>}</div>
          <div style={{ height: '110px' }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 5, right: 0, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="ovSpark" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={ACCENT} stopOpacity={0.35} />
                    <stop offset="95%" stopColor={ACCENT} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <Area type="monotone" dataKey="cost" stroke={ACCENT} strokeWidth={2} fill="url(#ovSpark)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="ov-card b-lock ov-center" role="button" tabIndex={0} title="Row-level security — open Security settings" onClick={() => go('SettingsSecurity')} onKeyDown={(e) => { if (isPress(e)) go('SettingsSecurity'); }} style={{ cursor: 'pointer' }}>
          <Lock size={15} />
          <div className="ov-label">Data Lock</div>
          <div className="ov-ring"><span>RLS<br />ON</span></div>
        </div>

        <div className="ov-card b-days">
          <div className="ov-label">{activeDays.size} Active days</div>
          <div className="ov-sub">{monthName} {year}{dayFilter ? ' · filtered — click again to clear' : ' · click a day'}</div>
          <div className="ov-dots">
            {monthCells.map((d, i) => {
              const className = `ov-dotcell ${d === dayNum ? 'today' : ''}`;
              if (!d || !hasDay(d)) return <span key={i} className={className} />;
              const key = startOfDay(new Date(year, monthIdx, d));
              const label = `Meetings on ${monthName} ${d}`;
              return (
                <button
                  key={i}
                  type="button"
                  className={`plain-button ${className} on clickable`}
                  aria-label={label}
                  aria-pressed={dayFilter === key}
                  title={label}
                  onClick={() => setDayFilter((prev) => (prev === key ? null : key))}
                />
              );
            })}
          </div>
        </div>

        <div className="ov-card b-rings">
          <div className="ov-cardhead"><b>Cost concentric</b><button type="button" className="ov-mini" onClick={() => go('Budgets')}>Caps ▾</button></div>
          {top4.length === 0 ? (
            <div className="ov-empty">No spend yet — <button type="button" className="ov-link" onClick={() => go('Live Ticker')}>tick a meeting</button></div>
          ) : (
            <>
              <div className="ov-rings">
                {top4.map((p, i) => (
                  <div key={p.name} className="ov-ring-i clickable" role="button" tabIndex={0} title={`Filter activity: ${p.name}`} onClick={() => setQuery(p.name)} onKeyDown={(e) => { if (isPress(e)) setQuery(p.name); }} style={{ width: `${150 - i * 28}px`, height: `${150 - i * 28}px`, background: `rgba(228,87,61,${0.16 + (3 - i) * 0.2})`, cursor: 'pointer' }}>
                    <span>${p.cost >= 1000 ? `${(p.cost / 1000).toFixed(1)}K` : Math.round(p.cost)}</span>
                  </div>
                ))}
              </div>
              <div className="ov-legend">{top4.map((p) => <span key={p.name} className="clickable" role="button" tabIndex={0} onClick={() => setQuery(p.name)} onKeyDown={(e) => { if (isPress(e)) setQuery(p.name); }} style={{ cursor: 'pointer' }}>{p.name}</span>)}</div>
            </>
          )}
        </div>

        <div className="ov-card b-activity">
          <div className="ov-cardhead"><b>Activity manager</b><span className="ov-icons">⋮ ✦ Filters</span></div>
          <div className="ov-search"><Search size={14} /><input aria-label="Search in activities" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search in activities…" /></div>
          <div className="ov-chips">
            {['All', 'Team', 'Insights', 'Today'].map((c) => (
              <button type="button" key={c} className={`ov-chip ${c === chip ? 'on' : ''}`} onClick={() => setChip(c)}>{c} ×</button>
            ))}
          </div>
          <div className="ov-split">
            <div className="ov-minibars">
              <div className="ov-big" style={{ fontSize: '22px' }}>{money(activity.reduce((a, m) => a + m.cost, 0))}</div>
              <div className="ov-bars">
                {activity.length === 0
                  ? <span className="ov-sub">No bars yet</span>
                  : activity.map((m, i) => (
                    <span key={m.id || i} className="ov-bar clickable" role="button" tabIndex={0} aria-label={`Filter activity: ${m.title}`} title={m.title} onClick={() => setQuery(m.title || '')} onKeyDown={(e) => { if (isPress(e)) setQuery(m.title || ''); }} style={{ height: `${12 + ((maxAct ? (Number(m.cost) || 0) / maxAct : 0) * 44)}px`, background: i % 2 ? ACCENT : '#141414', cursor: 'pointer' }} />
                  ))}
              </div>
            </div>
            <div className="ov-plans">
              <b>Open roles</b>
              {rolesSummary === null
                ? <span className="ov-sub">Loading…</span>
                : <><span><i />{rolesSummary.active} live links</span><span><i />{rolesSummary.drafts} drafts</span></>}
              <button type="button" className="ov-link" onClick={() => go('Drafts')}>Manage templates</button>
            </div>
            <div className="ov-verify">
              <b>Sender verification</b>
              <span className="ov-sub">{senderOk === null ? 'Checking…' : senderOk ? 'A sender is active' : 'No sender yet'}</span>
              <button type="button" className="ov-pill dark" style={{ background: ACCENT }} onClick={() => go('SettingsEmail')}>
                <ShieldCheck size={14} /> {senderOk ? 'Verify' : 'Enable'}
              </button>
            </div>
          </div>
          <div className="ov-activity">
            {activity.length === 0 ? (
              <div className="ov-empty">No meetings here. <button type="button" className="ov-link" onClick={() => go('Calendar')}>Open calendar</button></div>
            ) : activity.map((m, i) => (
              <div className="ov-actrow" key={m.id || i}>
                <span className="ov-acttitle">{m.title}</span>
                <span className="ov-actcost">{money(m.cost)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="ov-card b-verify">
          <div className="ov-cardhead"><b>Top project</b><Mail size={15} /></div>
          {top4.length === 0
            ? <span className="ov-sub">No spend this month yet.</span>
            : <><div className="ov-big" style={{ fontSize: '20px' }}>{top4[0].name}</div><span className="ov-sub">{money(top4[0].cost)} this month</span></>}
          {topProject && (
            <div className="ov-thresh">
              <input className="ov-input" aria-label={`Monthly cap for ${topProject.name} in dollars`} type="number" min="1" value={threshold} onChange={(e) => setThreshold(e.target.value)} placeholder="Monthly cap $" />
              <button type="button" className="ov-pill" onClick={setCap}>Set cap</button>
            </div>
          )}
          {thresholdMsg && <span className="ov-sub">{thresholdMsg}</span>}
          <div className="ov-rate">
            <span className="ov-sub">Needs review</span>
            {needsReview.length === 0
              ? <b>All clear ✓</b>
              : <><b>{needsReview.length} item{needsReview.length !== 1 ? 's' : ''} await you</b>
                <div className="ov-reviewlist">
                  {needsReview.map((m, i) => (
                    <button type="button" key={m.id || i} className="ov-link" style={{ display: 'block', textAlign: 'left', marginTop: '4px' }} onClick={() => go('Attribution')}>{m.title || 'Untitled'}</button>
                  ))}
                </div></>}
            <button type="button" className="ov-pill dark" style={{ marginTop: '8px', alignSelf: 'flex-start' }} onClick={() => go('Attribution')}>Open queue</button>
          </div>
        </div>
      </div>
    </div>
  );
}
