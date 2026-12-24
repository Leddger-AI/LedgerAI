import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { getAuthToken } from '../supabaseAuth';
import { Dialog } from '../ui';
import { pagesFor } from './pageList.js';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const MOST_PER_KIND = 6;

const pageItems = (user) => pagesFor(user).map((p) => ({
  kind: 'Pages', key: p.id, name: p.label, note: p.group === p.label ? '' : p.group, also: p.also, to: p.path,
}));

// What people can look up besides pages. Each opens the page that shows it.
const RECORDS = [
  {
    kind: 'Projects',
    path: '/api/projects',
    items: ({ projects = [] }) => projects.map((p) => ({
      key: p._id, name: p.name, note: p.code, also: p.lead, to: `/dashboard/projects?project=${p._id}`,
    })),
  },
  {
    kind: 'Candidates',
    path: '/api/candidates',
    items: ({ candidates = [] }) => candidates.map((c) => ({
      key: c.id, name: c.name || c.email || 'Name needs review', note: c.name ? c.email : '', to: `/dashboard/sourcing?candidate=${c.id}`,
    })),
  },
  {
    kind: 'Forms',
    path: '/api/drafts',
    items: ({ drafts = [] }) => drafts.map((d) => ({
      key: d.draftId, name: d.title || 'Untitled form', note: d.status, to: `/dashboard/templates/studio?draft=${d.draftId}`,
    })),
  },
];

/** 0 is the best match; undefined is none. Every typed word must be found somewhere. */
function rank(item, words) {
  const name = item.name.toLowerCase();
  const all = `${name} ${item.note || ''} ${item.also || ''}`.toLowerCase();
  if (!words.every((w) => all.includes(w))) return undefined;
  if (name.startsWith(words[0])) return 0;
  return name.split(/\s+/).some((part) => part.startsWith(words[0])) ? 1 : 2;
}

function find(items, typed) {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return items.filter((i) => i.kind === 'Pages');
  const found = items.map((item) => ({ item, r: rank(item, words) })).filter(({ r }) => r !== undefined);
  const kinds = ['Pages', ...RECORDS.map((k) => k.kind)].map((kind) => {
    const list = found.filter(({ item }) => item.kind === kind).sort((a, b) => a.r - b.r).slice(0, MOST_PER_KIND);
    return { best: list[0]?.r ?? 9, list };
  });
  return kinds.sort((a, b) => a.best - b.best).flatMap(({ list }) => list.map(({ item }) => item));
}

/** Opens any page, project, candidate or form by typing part of its name. */
export default function SearchDialog({ user, onClose }) {
  const navigate = useNavigate();
  const id = useId();
  const listRef = useRef(null);
  const [typed, setTyped] = useState('');
  const [chosen, setChosen] = useState(0);
  const [records, setRecords] = useState([]);
  const [waiting, setWaiting] = useState(true);
  const [missing, setMissing] = useState([]);

  useEffect(() => {
    let live = true;
    (async () => {
      const token = await getAuthToken();
      await Promise.all(RECORDS.map(async ({ kind, path, items }) => {
        try {
          const res = await fetch(`${API_BASE_URL}${path}`, { headers: { Authorization: `Bearer ${token}` } });
          if (!res.ok) throw new Error(kind);
          const list = items(await res.json()).map((item) => ({ ...item, kind }));
          if (live) setRecords((before) => [...before, ...list]);
        } catch {
          if (live) setMissing((before) => [...before, kind.toLowerCase()]);
        }
      }));
      if (live) setWaiting(false);
    })();
    return () => { live = false; };
  }, []);

  const results = find([...pageItems(user), ...records], typed);
  const current = Math.min(chosen, results.length - 1);

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [current, typed]);

  const go = (item) => {
    onClose();
    navigate(item.to);
  };
  const onKeyDown = (e) => {
    if (e.nativeEvent.isComposing || !results.length) return;
    if (e.key === 'ArrowDown') setChosen((current + 1) % results.length);
    else if (e.key === 'ArrowUp') setChosen((current - 1 + results.length) % results.length);
    else if (e.key === 'Enter') go(results[current]);
    else return;
    e.preventDefault();
  };

  let message = '';
  if (!results.length) message = waiting ? 'Looking…' : `Nothing is called “${typed.trim()}”.`;
  const kinds = [...new Set(results.map((r) => r.kind))];

  return (
    <Dialog title="Search" onClose={onClose} className="frame-find">
      <div className="ui-input-wrap">
        <Search size={16} aria-hidden="true" className="ui-input-icon" />
        <input
          className="ui-input ui-input-with-icon"
          role="combobox"
          aria-label="Search pages, projects, candidates and forms"
          aria-expanded={results.length > 0}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={results.length ? `${id}-${current}` : undefined}
          placeholder="Pages, projects, candidates, forms"
          autoComplete="off"
          spellCheck={false}
          data-autofocus
          value={typed}
          onChange={(e) => { setTyped(e.target.value); setChosen(0); }}
          onKeyDown={onKeyDown}
        />
      </div>
      <div ref={listRef} id={`${id}-list`} role="listbox" aria-label="Results" className="frame-results" tabIndex={-1}>
        {kinds.map((kind) => (
          <div key={kind} role="group" aria-labelledby={`${id}-${kind}`}>
            <div id={`${id}-${kind}`} className="frame-results-kind">{kind}</div>
            {results.map((item, i) => item.kind === kind && (
              <div
                key={item.key}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === current}
                className="frame-result"
                onClick={() => go(item)}
                onPointerMove={() => { if (i !== current) setChosen(i); }}
              >
                <span>{item.name}</span>
                {item.note && <span className="frame-result-note">{item.note}</span>}
              </div>
            ))}
          </div>
        ))}
      </div>
      <p role="status" className="frame-find-message">{message}</p>
      {missing.length > 0 && <p className="ui-note ui-note-bad">Could not search {missing.join(' or ')} right now.</p>}
    </Dialog>
  );
}
