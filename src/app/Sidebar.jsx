import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Search } from 'lucide-react';
import { GROUPS, pagesIn } from './pageList.js';

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

export function Count({ alerts }) {
  if (!alerts) return null;
  return <span className="frame-count">{alerts}<span className="ui-hidden"> open</span></span>;
}

/** A person's photo, or their initials. Nothing is asked of another website. */
function Avatar({ user }) {
  const name = user?.displayName || user?.email || '';
  if (user?.photoURL) return <img className="frame-avatar" src={user.photoURL} alt="" referrerPolicy="no-referrer" />;
  const initials = name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  return <span className="frame-avatar" aria-hidden="true">{initials}</span>;
}

/** The menu on wide screens. One group is open at a time, starting with the current one. */
export default function Sidebar({ page, user, alerts, onSearch }) {
  const [open, setOpen] = useState(page?.group);
  const [seenPage, setSeenPage] = useState(page);
  if (page !== seenPage) {
    setSeenPage(page);
    setOpen(page?.group);
  }

  const link = (item) => {
    const Icon = item.icon;
    return (
      <Link key={item.id} to={item.path} className="frame-link" aria-current={item === page ? 'page' : undefined}>
        {Icon && <Icon size={16} aria-hidden="true" />}
        <span>{item.label}</span>
        {item.id === 'Alerts' && <Count alerts={alerts} />}
      </Link>
    );
  };

  return (
    <aside className="frame-side">
      <Link to="/dashboard" className="frame-brand">
        <img src="/logo.webp" alt="" width="28" height="28" />
        <span>LedgerAI</span>
      </Link>
      <button type="button" className="frame-search" onClick={onSearch} aria-keyshortcuts="Control+K Meta+K">
        <Search size={16} aria-hidden="true" />
        <span>Search</span>
        <kbd aria-hidden="true">{isMac ? '⌘ K' : 'Ctrl K'}</kbd>
      </button>

      <nav className="frame-nav" aria-label="Main">
        {pagesIn('Today', user).map(link)}
        {GROUPS.slice(1).map(({ id, icon: Icon }) => (
          <div key={id} className={id === 'Settings' ? 'frame-group frame-group-last' : 'frame-group'}>
            <button
              type="button"
              className="frame-link"
              aria-expanded={open === id}
              aria-controls={`menu-${id}`}
              data-current={page?.group === id || undefined}
              onClick={() => setOpen(open === id ? null : id)}
            >
              <Icon size={16} aria-hidden="true" />
              <span>{id}</span>
              <ChevronDown size={14} aria-hidden="true" className="frame-chevron" />
            </button>
            <div id={`menu-${id}`} className="frame-sub" hidden={open !== id}>
              {pagesIn(id, user).map(link)}
            </div>
          </div>
        ))}
      </nav>

      <Link to="/dashboard/settings/profile" className="frame-account">
        <Avatar user={user} />
        <span>
          <span className="ui-hidden">Your profile: </span>
          {user?.displayName || user?.email || ''}
        </span>
      </Link>
    </aside>
  );
}
