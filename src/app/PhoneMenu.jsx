import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, Search } from 'lucide-react';
import { Button, Dialog } from '../ui';
import { Count } from './Sidebar.jsx';
import { GROUPS, pageAt, pagesIn } from './pageList.js';

const TABS = ['Today', 'Time', 'Hiring', 'Email'];
const group = (id) => GROUPS.find((g) => g.id === id);
const SHEETS = {
  Time: ['Time'],
  Hiring: ['Hiring'],
  Email: ['Email'],
  More: ['Forms', 'Insights', 'Settings'],
};

/** The menu on phones and small tablets: a top bar, four tabs and "More". */
export default function PhoneMenu({ page, user, alerts, onSearch }) {
  const [sheet, setSheet] = useState(null);
  const close = () => setSheet(null);
  const current = !page || TABS.includes(page.group) ? page?.group : 'More';

  const tab = (id, Icon) => (
    <button
      key={id}
      type="button"
      className="frame-tab"
      aria-haspopup="dialog"
      aria-current={current === id ? 'true' : undefined}
      onClick={() => setSheet(id)}
    >
      <Icon size={20} aria-hidden="true" />
      <span>{id}</span>
    </button>
  );
  const Today = group('Today').icon;
  const alertsPage = pageAt('/dashboard/alerts');
  const AlertsIcon = alertsPage.icon;

  return (
    <>
      <header className="frame-top">
        <Link to="/dashboard" className="frame-brand">
          <img src="/logo.webp" alt="" width="28" height="28" />
          <span>LedgerAI</span>
        </Link>
        <Link to={alertsPage.path} className="frame-top-alerts" aria-current={page === alertsPage ? 'page' : undefined}>
          <AlertsIcon size={20} aria-hidden="true" />
          <span className="ui-hidden">Alerts</span>
          <Count alerts={alerts} />
        </Link>
        <Button kind="quiet" icon={Search} iconOnly label="Search" onClick={onSearch} />
      </header>

      <nav className="frame-tabs" aria-label="Main, small screen">
        <Link to="/dashboard" className="frame-tab" aria-current={current === 'Today' ? 'true' : undefined}>
          <Today size={20} aria-hidden="true" />
          <span>Today</span>
        </Link>
        {TABS.slice(1).map((id) => tab(id, group(id).icon))}
        {tab('More', Menu)}
      </nav>

      {sheet && (
        <Dialog title={sheet} onClose={close} className="frame-sheet">
          {SHEETS[sheet].map((id) => (
            <nav key={id} aria-label={id}>
              {sheet === 'More' && <h3 className="frame-sheet-title">{id}</h3>}
              {pagesIn(id, user).map((item) => (
                <Link
                  key={item.id}
                  to={item.path}
                  className="frame-link"
                  aria-current={item === page ? 'page' : undefined}
                  onClick={close}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          ))}
        </Dialog>
      )}
    </>
  );
}
