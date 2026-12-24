// Every dashboard page: its address, its name, and its place in the menu.
// The browser tests open each of these, so a page added here is tested too.
import {
  BarChart3, Bell, Clock, FileText, Mail, Settings, Sun, Users,
} from 'lucide-react';

export const GROUPS = [
  { id: 'Today', icon: Sun },
  { id: 'Time', icon: Clock },
  { id: 'Hiring', icon: Users },
  { id: 'Forms', icon: FileText },
  { id: 'Email', icon: Mail },
  { id: 'Insights', icon: BarChart3 },
  { id: 'Settings', icon: Settings },
];

// needsData: shows meetings or alerts, so it waits for them instead of showing zeros.
// also: other words people may type in the search box to find the page.
export const PAGES = [
  { id: 'Home', path: '/dashboard', label: 'Today', group: 'Today', icon: Sun, needsData: true, also: 'home start dashboard' },
  { id: 'Alerts', path: '/dashboard/alerts', label: 'Alerts', group: 'Today', icon: Bell, needsData: true, also: 'warnings notifications' },

  { id: 'Command Center', path: '/dashboard/command-center', label: 'Time overview', group: 'Time', needsData: true, also: 'command center person-hours' },
  { id: 'Calendar', path: '/dashboard/calendar', label: 'Calendar', group: 'Time', needsData: true, also: 'meetings add meeting google' },
  { id: 'Attribution', path: '/dashboard/attribution', label: 'Attribution queue', group: 'Time', needsData: true, also: 'review meetings assign project' },
  { id: 'Live Ticker', path: '/dashboard/live-ticker', label: 'Live timer', group: 'Time', also: 'ticker stopwatch' },
  { id: 'Budgets', path: '/dashboard/budgets', label: 'Time budgets', group: 'Time', also: 'limits hours' },
  { id: 'Projects', path: '/dashboard/projects', label: 'Projects', group: 'Time', needsData: true, also: 'codes' },
  { id: 'Teams', path: '/dashboard/teams', label: 'Team', group: 'Time', also: 'members people' },

  { id: 'Sourcing', path: '/dashboard/sourcing', label: 'Sourcing', group: 'Hiring', also: 'candidates applicants applications' },
  { id: 'Meet', path: '/dashboard/meet', label: 'Interviews', group: 'Hiring', also: 'meet video jitsi schedule' },

  { id: 'Forms', path: '/dashboard/forms', label: 'Forms', group: 'Forms', also: 'drafts scheduled active live ended links templates' },
  { id: 'Form Builder', path: '/dashboard/forms/builder', label: 'Form builder', group: 'Forms', also: 'new form student employee team template preview studio design' },

  { id: 'Email Automation', path: '/dashboard/email-automation', label: 'Email automation', group: 'Email', also: 'send write templates' },
  { id: 'Email Body', path: '/dashboard/templates/email-body', label: 'Email body', group: 'Email', also: 'write editor message' },
  { id: 'Bulk Campaign', path: '/dashboard/bulk-campaign', label: 'Bulk campaign', group: 'Email', also: 'many people send' },
  { id: 'Roster Studio', path: '/dashboard/roster-studio', label: 'Roster Studio', group: 'Email', also: 'spreadsheet excel' },
  { id: 'Files', path: '/dashboard/files', label: 'Files', group: 'Email', also: 'uploads spreadsheets' },
  { id: 'Sent', path: '/dashboard/sent', label: 'Sent', group: 'Email', also: 'delivery history retry' },
  { id: 'Schedule', path: '/dashboard/schedule', label: 'Scheduled emails', group: 'Email', also: 'later campaigns' },

  { id: 'Analysis', path: '/dashboard/analysis', label: 'Recruiting analysis', group: 'Insights', needsData: true, also: 'pipeline funnel stages' },
  { id: 'Template Analytics', path: '/dashboard/template-analytics', label: 'Form analytics', group: 'Insights', also: 'template submissions' },
  { id: 'Reports', path: '/dashboard/reports', label: 'Reports', group: 'Insights', needsData: true, also: 'print pdf csv' },
  { id: 'Export', path: '/dashboard/export', label: 'Export', group: 'Insights', needsData: true, also: 'download csv' },
  { id: 'Knowledge Base', path: '/dashboard/knowledge-base', label: 'Knowledge base', group: 'Insights', also: 'documents ask slack' },

  { id: 'SettingsProfile', path: '/dashboard/settings/profile', label: 'Profile', group: 'Settings', also: 'account photo name' },
  { id: 'SettingsDepartments', path: '/dashboard/settings/departments', label: 'Departments', group: 'Settings' },
  { id: 'SettingsEmail', path: '/dashboard/settings/email', label: 'Email accounts', group: 'Settings', also: 'smtp sender' },
  { id: 'SettingsAI', path: '/dashboard/settings/ai', label: 'AI settings', group: 'Settings', also: 'keys gemini' },
  { id: 'SettingsIntegrations', path: '/dashboard/settings/integrations', label: 'Integrations', group: 'Settings', also: 'google github drive connect' },
  { id: 'SettingsAppearance', path: '/dashboard/settings/appearance', label: 'Appearance', group: 'Settings' },
  { id: 'SettingsSecurity', path: '/dashboard/settings/security', label: 'Security', group: 'Settings', also: 'sign out log out password delete account' },
  { id: 'ServerStatus', path: '/dashboard/settings/server', label: 'Server status', group: 'Settings', adminOnly: true, also: 'requests latency admin' },
];

// Addresses from before the seven form pages became two.
const MOVED = {
  '/dashboard/templates/student': '/dashboard/forms/builder?start=student',
  '/dashboard/templates/employee': '/dashboard/forms/builder?start=employee',
  '/dashboard/templates/team': '/dashboard/forms/builder?start=team',
  '/dashboard/templates/studio': '/dashboard/forms/builder',
  '/dashboard/templates/drafts': '/dashboard/forms?show=draft',
  '/dashboard/templates/active': '/dashboard/forms?show=live',
  '/dashboard/templates/scheduled': '/dashboard/forms?show=scheduled',
};
/** Where an old address leads now, with its own ?draft= when it has one. */
export function movedTo({ pathname, search }) {
  const to = MOVED[pathname.replace(/\/+$/, '')];
  return to && (to.includes('?') ? to : to + search);
}

const byPath = new Map(PAGES.map((p) => [p.path, p]));

/** The page at an address, or undefined when there is none. */
export const pageAt = (pathname) => byPath.get(pathname.replace(/\/+$/, ''));
/** The pages a person can use. The server decides who is an admin. */
export const pagesFor = (user) => PAGES.filter((p) => !p.adminOnly || user?.isAdmin);
export const pagesIn = (group, user) => pagesFor(user).filter((p) => p.group === group);
