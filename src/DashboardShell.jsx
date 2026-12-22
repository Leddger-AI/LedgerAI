import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle, BarChart3, Briefcase, Building2, Calendar, Clock, Download, File, FileSpreadsheet, FileText,
  FolderOpen, GraduationCap, LayoutDashboard, Lock, Mail, Menu, Palette, PanelLeftClose, PanelLeftOpen, Plug,
  Scale, Send, Settings, Shield, Sparkles, Table2, Timer, TrendingUp, User, UserSearch, Users, Video, Wallet, X,
} from 'lucide-react';
import { NOT_LIVE, TAB_PATH_MAP } from './dashboardTabs.js';

const SECTIONS = [
  { id: 'Home', icon: LayoutDashboard, groups: [[
    { id: 'Home', label: 'Home', icon: LayoutDashboard },
    { id: 'Command Center', label: 'Command Center', icon: BarChart3 },
    { id: 'Attribution', label: 'Attribution Queue', icon: Scale },
    { id: 'Live Ticker', label: 'Live Ticker', icon: Timer },
    { id: 'Budgets', label: 'Budgets', icon: Wallet },
    { id: 'Alerts', label: 'Alerts', icon: AlertTriangle },
  ]] },
  { id: 'Inbox', icon: Mail, groups: [[
    { id: 'Email Automation', label: 'Email', icon: Mail },
    { id: 'Email Body', label: 'Body', icon: FileText },
    { id: 'Roster Studio', label: 'Roster Studio', icon: Table2 },
  ], [
    { id: 'Sent', label: 'Sent', icon: Send },
    { id: 'Schedule', label: 'Schedule', icon: Clock },
    { id: 'Files', label: 'Files', icon: FolderOpen },
  ]] },
  { id: 'Workspace', icon: Briefcase, groups: [[
    { id: 'Projects', label: 'Projects', icon: Briefcase },
    { id: 'Teams', label: 'Teams', icon: Users },
    { id: 'Sourcing', label: 'Sourcing', icon: UserSearch },
    { id: 'Calendar', label: 'Calendar', icon: Calendar },
    { id: 'Meet', label: 'Meet', icon: Video },
    { id: 'Bulk Campaign', label: 'Bulk Campaign', icon: FileSpreadsheet },
  ]] },
  { id: 'Templates', icon: FileText, groups: [[
    { id: 'Student Template', label: 'Student', icon: GraduationCap },
    { id: 'Employee Template', label: 'Employee', icon: Briefcase },
    { id: 'Team Template', label: 'Team', icon: Users },
  ], [
    { id: 'Drafts', label: 'Drafts', icon: File },
    { id: 'Active Links', label: 'Active', icon: Send },
    { id: 'Scheduled Forms', label: 'Schedule', icon: Clock },
    { id: 'Preview Studio', label: 'Preview Studio', icon: Sparkles },
  ]] },
  { id: 'Analytics', icon: BarChart3, groups: [[
    { id: 'Template Analytics', label: 'Template Analytics', icon: BarChart3 },
    { id: 'Analysis', label: 'Recruiting Analysis', icon: TrendingUp },
    { id: 'Reports', label: 'Reports', icon: FileText },
    { id: 'Export', label: 'Export', icon: Download },
  ]] },
  { id: 'Intelligence', icon: Sparkles, groups: [[
    { id: 'Knowledge Base', label: 'Knowledge Base', icon: Sparkles },
  ]] },
  { id: 'Settings', icon: Settings, groups: [[
    { id: 'SettingsProfile', label: 'Profile & Account', icon: User },
    { id: 'SettingsDepartments', label: 'Departments', icon: Building2 },
    { id: 'SettingsEmail', label: 'Email Configuration', icon: Mail },
    { id: 'SettingsAI', label: 'AI & GenAI Keys', icon: Shield },
    { id: 'SettingsIntegrations', label: 'Integrations', icon: Plug },
  ], [
    { id: 'SettingsAppearance', label: 'Appearance', icon: Palette },
    { id: 'SettingsSecurity', label: 'Account & Security', icon: Lock },
  ]] },
];

// These need the width for their own side panels, so the menu starts folded.
const BUILDERS = ['Student Template', 'Employee Template', 'Team Template', 'Preview Studio'];

const sectionOf = (tab) => SECTIONS.find(({ groups }) => groups.flat().some((item) => item.id === tab)) || SECTIONS[0];

// Matches the 1200px breakpoint in DashboardShell.css.
const narrowQuery = window.matchMedia('(max-width: 1200px)');
const useIsNarrow = () => useSyncExternalStore(
  (onChange) => {
    narrowQuery.addEventListener('change', onChange);
    return () => narrowQuery.removeEventListener('change', onChange);
  },
  () => narrowQuery.matches,
);

/**
 * The dashboard frame: menus around the current page.
 * - Laptop: icons and the page list sit beside the page. The list can be folded.
 * - Tablet, or folded: only the icons stay; the list opens over the page.
 * - Phone: a top bar with a button that opens both over the page.
 */
export default function DashboardShell({ activeTab, alertsCount, user, children }) {
  const navigate = useNavigate();
  const isNarrow = useIsNarrow();
  const kind = BUILDERS.includes(activeTab) ? 'builder' : 'page';
  const [folded, setFolded] = useState({ builder: true, page: false });
  // The section opened over the page, and where: it closes when the page changes.
  const [popover, setPopover] = useState(null);
  const listRef = useRef(null);

  const docked = !isNarrow && !folded[kind];
  const isOpen = !docked && popover?.tab === activeTab;
  const activeSection = sectionOf(activeTab);
  const section = isOpen ? SECTIONS.find((s) => s.id === popover.section) : activeSection;
  const activeItem = activeSection.groups.flat().find((item) => item.id === activeTab);
  const close = () => setPopover(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const opener = document.activeElement;
    (listRef.current.querySelector('[aria-current]') || listRef.current.querySelector('.secondary-nav-item'))?.focus();
    const onKeyDown = (event) => { if (event.key === 'Escape') setPopover(null); };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      opener?.focus?.();
    };
  }, [isOpen]);

  const openPage = (tab) => {
    close();
    navigate(TAB_PATH_MAP[tab]);
  };

  const chooseSection = (next) => {
    const items = next.groups.flat();
    if (docked || items.length === 1) openPage(items[0].id);
    else if (isOpen && section.id === next.id && !window.matchMedia('(max-width: 767px)').matches) close();
    else setPopover({ section: next.id, tab: activeTab });
  };

  return (
    <div className={`layout-wrapper ${docked ? 'menu-docked' : ''} ${isOpen ? 'menu-open' : ''}`}>
      <header className="phone-bar" inert={isOpen}>
        <button type="button" aria-label="Open menu" aria-expanded={isOpen} onClick={() => setPopover({ section: activeSection.id, tab: activeTab })}>
          <Menu size={22} />
        </button>
        <span className="phone-bar-title">{activeItem?.label}</span>
      </header>

      {isOpen && <div className="menu-backdrop" onClick={close} />}

      <aside className="mini-sidebar">
        <div className="mini-sidebar-header">
          <img
            src={user?.photoURL || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user?.displayName || user?.email || 'U')}`}
            alt="Profile"
            className="mini-avatar"
            title={user?.displayName || user?.email || 'User'}
          />
        </div>
        <nav className="mini-sidebar-nav" aria-label="Sections">
          {SECTIONS.map((item) => {
            const isActive = section.id === item.id;
            return (
              <button
                type="button"
                key={item.id}
                className={`mini-nav-item ${isActive ? 'active' : ''}`}
                onClick={() => chooseSection(item)}
                aria-label={item.id}
                title={item.id}
              >
                <item.icon size={18} strokeWidth={isActive ? 2.5 : 2} />
                {alertsCount > 0 && item.id === 'Home' && <span className="mini-nav-dot" />}
              </button>
            );
          })}
        </nav>
      </aside>

      <aside className="secondary-sidebar" ref={listRef}>
        <div className="secondary-sidebar-header">
          <h2 className="secondary-title">{section.id}</h2>
          {docked && (
            <button type="button" className="menu-toggle" aria-label="Fold menu" title="Fold menu" onClick={() => { close(); setFolded({ ...folded, [kind]: true }); }}>
              <PanelLeftClose size={18} />
            </button>
          )}
          {!docked && !isNarrow && (
            <button type="button" className="menu-toggle" aria-label="Keep menu open" title="Keep menu open" onClick={() => { close(); setFolded({ ...folded, [kind]: false }); }}>
              <PanelLeftOpen size={18} />
            </button>
          )}
          {isNarrow && (
            <button type="button" className="menu-toggle" aria-label="Close menu" onClick={close}>
              <X size={18} />
            </button>
          )}
        </div>
        <nav className="secondary-sidebar-content" aria-label={section.id}>
          {section.groups.map((items) => (
            <div className="secondary-nav-group" key={items[0].id}>
              {items.map((item) => {
                const isActive = activeTab === item.id;
                const showCount = item.id === 'Alerts' && alertsCount > 0;
                return (
                  <button
                    type="button"
                    key={item.id}
                    className={`secondary-nav-item ${isActive ? 'active' : ''}`}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => openPage(item.id)}
                  >
                    <item.icon size={16} strokeWidth={1.5} />
                    <span>{item.label}</span>
                    {showCount && <span className="nav-count-badge">{alertsCount}</span>}
                    {NOT_LIVE[item.id] && !showCount && <span className="nav-preview-tag">Preview</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>

      <div className="main-content" inert={isOpen}>
        <main className="dashboard-viewport">{children}</main>
      </div>
    </div>
  );
}
