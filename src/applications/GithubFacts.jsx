import { useState } from 'react';
import { Button, GitHub } from '../ui';
import { shortDate } from '../app/hiring.js';

const PROBLEMS = {
  404: 'There is no GitHub account with this name.',
  403: 'GitHub allows no more questions right now. Try again in an hour.',
  429: 'GitHub allows no more questions right now. Try again in an hour.',
};

/** Public projects of a GitHub account, asked from this browser and only on request: GitHub learns whom you look up. */
export default function GithubFacts({ username }) {
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const look = async () => {
    setBusy(true);
    try {
      const response = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&sort=pushed`);
      if (!response.ok) throw new Error(PROBLEMS[response.status] || 'GitHub did not answer. Try again.');
      const own = (await response.json()).filter((r) => !r.fork);
      const languages = {};
      own.forEach((r) => { if (r.language) languages[r.language] = (languages[r.language] || 0) + 1; });
      setState({ own, languages: Object.entries(languages).sort((a, b) => b[1] - a[1]).slice(0, 5) });
    } catch (e) { setState({ failed: e instanceof TypeError ? 'GitHub could not be reached. Try again.' : e.message }); }
    setBusy(false);
  };
  return (
    <section className="hire-part">
      <div className="hire-part-head">
        <h3 className="ui-named"><GitHub />Public work on GitHub</h3>
        {!state?.own && <Button busy={busy} aria-label={`Look up ${username}`} onClick={look}>Look up</Button>}
      </div>
      <div role="status">
        {!state && <p className="ui-note">Your browser asks GitHub for the public projects of {username}.</p>}
        {state?.failed && <p className="ui-note ui-note-bad">{state.failed}</p>}
        {state?.own?.length === 0 && <p className="ui-note">This account has no public projects of its own.</p>}
        {state?.own?.length > 0 && (
          <div className="ui-stack">
            <p>
              {state.own.length === 100 ? 'More than 100 projects.' : `${state.own.length} ${state.own.length === 1 ? 'project' : 'projects'} of their own.`}
              {state.languages.length > 0 && ` Mostly ${state.languages.map(([name, n]) => `${name} (${n})`).join(', ')}.`}
            </p>
            <ul className="time-list">
              {state.own.slice(0, 5).map((r) => (
                <li key={r.id} className="app-repo">
                  <a className="ui-link" href={`https://github.com/${encodeURIComponent(username)}/${encodeURIComponent(r.name)}`} target="_blank" rel="noopener noreferrer">{r.name}</a>
                  <span className="ui-note">{[r.language, `changed ${shortDate(r.pushed_at)}`].filter(Boolean).join(', ')}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
