import { Link } from 'react-router-dom';
import { GROUPS, pagesIn } from './pageList.js';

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

/** The two menus on wide screens: an icon per group, and beside it the pages of the group you are in. */
export default function Sidebar({ page, user, alerts }) {
  const group = page?.group || 'Today';
  return (
    <div className="frame-side">
      <nav className="frame-box frame-mini" aria-label="Main">
        <Link to="/dashboard/settings/profile">
          <Avatar user={user} />
          <span className="frame-mini-name"><span className="ui-hidden">Your profile: </span>{user?.displayName || user?.email || ''}</span>
        </Link>
        {GROUPS.map(({ id, icon: Icon }) => (
          <Link key={id} to={pagesIn(id, user)[0].path} aria-current={page?.group === id ? 'true' : undefined}>
            <Icon size={18} strokeWidth={page?.group === id ? 2.5 : 2} aria-hidden="true" />
            <span className="frame-mini-name">{id}</span>
            {id === 'Today' && alerts > 0 && <span className="frame-dot"><span className="ui-hidden">, {alerts} open alerts</span></span>}
          </Link>
        ))}
      </nav>

      <nav className="frame-box frame-pages" aria-label={`Pages in ${group}`}>
        <p className="frame-pages-title" aria-hidden="true">{group}</p>
        <div className="frame-list">
          {pagesIn(group, user).map((item) => (
            <Link key={item.id} to={item.path} className="frame-link" aria-current={item === page ? 'page' : undefined}>
              <item.icon size={16} aria-hidden="true" />
              <span>{item.label}</span>
              {item.id === 'Alerts' && <Count alerts={alerts} />}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
