import { useState, useEffect } from 'react';
import { BarChart3, AlertTriangle } from 'lucide-react';
import { ResponsiveContainer, XAxis, YAxis, CartesianGrid, Tooltip, BarChart, Bar } from 'recharts';
import { getAuthToken } from './supabaseAuth';
import './pages/HomePages.css';
import { PageHeader, Skeleton } from './ui';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const STAGES = [
  ['new', 'New'],
  ['needs_contact_review', 'Needs review'],
  ['screening', 'Screening'],
  ['interview', 'Interview'],
  ['offer', 'Offer'],
  ['hired', 'Hired'],
  ['rejected', 'Rejected'],
  ['withdrawn', 'Withdrawn'],
];

/**
 * Recruiting pipeline built only from the user's candidates and interviews.
 * With no candidates it shows an empty state — never sample numbers.
 */
export default function AnalysisView() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const token = await getAuthToken();
        if (!token) { setError('Please sign in to see your recruiting pipeline.'); return; }
        const res = await fetch(`${API_BASE_URL}/api/analysis/recruiting`, { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) throw new Error('load');
        setData(await res.json());
      } catch {
        setError('Could not load recruiting data.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return <div className="home-page"><PageHeader title="Recruiting analysis" /><Skeleton label="Loading recruiting data" /></div>;
  }

  const stages = data?.stages || {};
  const funnel = STAGES.map(([key, label]) => ({ stage: label, count: stages[key] || 0 }));
  const total = data?.totalCandidates || 0;

  return (
    <div className="home-page">
      <PageHeader title="Recruiting analysis" description="Where your candidates are in the pipeline, from your own applications." />

      {error && <div className="ea-test-status error"><AlertTriangle size={14} />{error}</div>}

      {!error && total === 0 ? (
        <div className="home-card">
          <div className="home-empty">
            <BarChart3 size={28} style={{ color: 'var(--ink-3)' }} aria-hidden="true" />
            <p>No candidates yet. Publish a student template and share its link — each application becomes a candidate here.</p>
          </div>
        </div>
      ) : !error && (
        <>
          <div className="home-stat-grid">
            <div className="home-card home-stat"><span className="home-meta">Candidates</span><b>{total}</b></div>
            <div className="home-card home-stat"><span className="home-meta">Hired</span><b>{data.hiredCount || 0}</b></div>
            <div className="home-card home-stat"><span className="home-meta">Hire rate</span><b>{data.conversionRate || 0}%</b></div>
            <div className="home-card home-stat"><span className="home-meta">Avg. time to hire</span><b>{data.hiredCount ? `${data.avgTimeToHireDays} days` : '—'}</b></div>
            <div className="home-card home-stat"><span className="home-meta">Interviews scheduled</span><b>{data.scheduledInterviews || 0}</b></div>
          </div>

          <div className="home-card">
            <h3 className="home-title" style={{ marginBottom: '12px' }}>Pipeline by stage</h3>
            <div style={{ height: 300 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={funnel} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} fontSize={11} stroke="var(--ink-4)" />
                  <YAxis type="category" dataKey="stage" width={96} fontSize={11} stroke="var(--ink-4)" />
                  <Tooltip />
                  <Bar dataKey="count" name="Candidates" fill="var(--teal)" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
