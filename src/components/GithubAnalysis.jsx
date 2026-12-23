import { useState, useEffect } from 'react';

const COLORS = ['var(--teal)', 'var(--indigo)', 'var(--warn-bright)', 'var(--accent)', 'var(--bad-bright)', 'var(--ink-3)'];

/**
 * Public GitHub facts for a candidate: language mix and recent repositories,
 * straight from the GitHub API. No invented scores, activity grids or
 * "AI assessments" — if GitHub has no data, we say so.
 */
export default function GithubAnalysis({ githubUsername }) {
  const username = String(githubUsername || '').trim().replace(/^@/, '');
  const [state, setState] = useState({ status: username ? 'loading' : 'none', repos: [], languages: [] });

  useEffect(() => {
    if (!username) {
      setState({ status: 'none', repos: [], languages: [] });
      return undefined;
    }
    if (!/^[a-zA-Z0-9-]{1,39}$/.test(username)) {
      setState({ status: 'invalid', repos: [], languages: [] });
      return undefined;
    }
    const controller = new AbortController();
    setState((s) => ({ ...s, status: 'loading' }));
    (async () => {
      try {
        const res = await fetch(
          `https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&sort=updated`,
          { signal: controller.signal },
        );
        if (res.status === 404) { setState({ status: 'notfound', repos: [], languages: [] }); return; }
        if (res.status === 403) { setState({ status: 'ratelimited', repos: [], languages: [] }); return; }
        if (!res.ok) throw new Error('github');
        const list = (await res.json()).filter((r) => !r.fork);
        const counts = {};
        list.forEach((r) => { if (r.language) counts[r.language] = (counts[r.language] || 0) + 1; });
        const total = Object.values(counts).reduce((a, b) => a + b, 0);
        const languages = Object.entries(counts)
          .sort((a, b) => b[1] - a[1])
          .map(([name, n], i) => ({ name, percentage: Math.round((n / total) * 100), color: COLORS[i % COLORS.length] }));
        setState({ status: list.length ? 'ok' : 'empty', repos: list.slice(0, 5), languages });
      } catch (err) {
        if (err.name !== 'AbortError') setState({ status: 'error', repos: [], languages: [] });
      }
    })();
    return () => controller.abort();
  }, [username]);

  const box = { padding: '16px', border: '1px solid var(--border-color)', borderRadius: '12px', background: 'var(--surface)' };
  const muted = { fontSize: '13px', color: 'var(--text-secondary)', margin: 0 };

  const messages = {
    none: 'No GitHub username was provided.',
    invalid: 'The GitHub username looks invalid.',
    loading: 'Loading public GitHub data…',
    notfound: `No GitHub user named “${username}”.`,
    ratelimited: 'GitHub is limiting requests right now. Try again in a few minutes.',
    error: 'Could not load GitHub data.',
    empty: `@${username} has no public repositories of their own.`,
  };

  if (state.status !== 'ok') {
    return <div style={box}><p style={muted} role="status">{messages[state.status]}</p></div>;
  }

  return (
    <div style={{ ...box, display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
        <strong style={{ fontSize: '14px' }}>Public GitHub activity</strong>
        <a href={`https://github.com/${username}`} target="_blank" rel="noopener noreferrer" style={{ fontSize: '13px', color: 'var(--teal-dark)' }}>
          @{username} ↗
        </a>
      </div>

      {state.languages.length > 0 && (
        <div>
          <div style={{ display: 'flex', height: '8px', borderRadius: '4px', overflow: 'hidden' }} aria-hidden="true">
            {state.languages.map((l) => <span key={l.name} style={{ width: `${l.percentage}%`, background: l.color }} />)}
          </div>
          <ul style={{ listStyle: 'none', padding: 0, margin: '8px 0 0', display: 'flex', flexWrap: 'wrap', gap: '6px 14px' }}>
            {state.languages.slice(0, 6).map((l) => (
              <li key={l.name} style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: l.color }} aria-hidden="true" />
                {l.name} {l.percentage}%
              </li>
            ))}
          </ul>
          <p style={{ ...muted, fontSize: '11px', marginTop: '4px' }}>Share of repositories by main language.</p>
        </div>
      )}

      <div>
        <div style={{ fontSize: '12px', fontWeight: 600, marginBottom: '6px' }}>Recently updated repositories</div>
        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {state.repos.map((r) => (
            <li key={r.id} style={{ fontSize: '13px', display: 'flex', justifyContent: 'space-between', gap: '8px', minWidth: 0 }}>
              <a href={r.html_url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {r.name}
              </a>
              <span style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap', fontSize: '12px' }}>
                {r.language || '—'} · ★ {r.stargazers_count} · {new Date(r.pushed_at || r.updated_at).toLocaleDateString()}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
