// Every dashboard page: its address, its name, and where it is in the menu.
// Browser tests open each of these, so a page added here is tested too.
import {
  AlertTriangle, BarChart3, Briefcase, Building2, Calendar, Clock, Download, File, FileSpreadsheet, FileText, FolderOpen, GraduationCap, LayoutDashboard, Lock, Mail, Palette, Plug, Scale, Send, Settings, Shield, Sparkles, Table2, Timer, TrendingUp, User, UserSearch, Users, Video,
} from 'lucide-react';

export const GROUPS = [
  { id: 'Home', icon: LayoutDashboard },
  { id: 'Inbox', icon: Mail },
  { id: 'Workspace', icon: Briefcase },
  { id: 'Templates', icon: FileText },
  { id: 'Analytics', icon: BarChart3 },
  { id: 'Intelligence', icon: Sparkles },
  { id: 'Settings', icon: Settings },
];

export const PAGES = [
  { id: 'Home', path: '/dashboard', label: 'Home', group: 'Home', icon: LayoutDashboard },
  { id: 'Command Center', path: '/dashboard/command-center', label: 'Command Center', group: 'Home', icon: BarChart3 },
  { id: 'Attribution', path: '/dashboard/attribution', label: 'Attribution Queue', group: 'Home', icon: Scale },
  { id: 'Live Ticker', path: '/dashboard/live-ticker', label: 'Live timer', group: 'Home', icon: Timer },
  { id: 'Budgets', path: '/dashboard/budgets', label: 'Time budgets', group: 'Home', icon: Clock },
  { id: 'Alerts', path: '/dashboard/alerts', label: 'Alerts', group: 'Home', icon: AlertTriangle },
  { id: 'Email Automation', path: '/dashboard/email-automation', label: 'Email', group: 'Inbox', icon: Mail },
  { id: 'Email Body', path: '/dashboard/templates/email-body', label: 'Body', group: 'Inbox', icon: FileText },
  { id: 'Roster Studio', path: '/dashboard/roster-studio', label: 'Roster Studio', group: 'Inbox', icon: Table2 },
  { id: 'Sent', path: '/dashboard/sent', label: 'Sent', group: 'Inbox', icon: Send, lineAbove: true },
  { id: 'Schedule', path: '/dashboard/schedule', label: 'Schedule', group: 'Inbox', icon: Clock },
  { id: 'Files', path: '/dashboard/files', label: 'Files', group: 'Inbox', icon: FolderOpen },
  { id: 'Projects', path: '/dashboard/projects', label: 'Projects', group: 'Workspace', icon: Briefcase },
  { id: 'Teams', path: '/dashboard/teams', label: 'Teams', group: 'Workspace', icon: Users },
  { id: 'Sourcing', path: '/dashboard/sourcing', label: 'Sourcing', group: 'Workspace', icon: UserSearch },
  { id: 'Calendar', path: '/dashboard/calendar', label: 'Calendar', group: 'Workspace', icon: Calendar },
  { id: 'Meet', path: '/dashboard/meet', label: 'Meet', group: 'Workspace', icon: Video },
  { id: 'Bulk Campaign', path: '/dashboard/bulk-campaign', label: 'Bulk Campaign', group: 'Workspace', icon: FileSpreadsheet },
  { id: 'Student Template', path: '/dashboard/templates/student', label: 'Student', group: 'Templates', icon: GraduationCap },
  { id: 'Employee Template', path: '/dashboard/templates/employee', label: 'Employee', group: 'Templates', icon: Briefcase },
  { id: 'Team Template', path: '/dashboard/templates/team', label: 'Team', group: 'Templates', icon: Users },
  { id: 'Drafts', path: '/dashboard/templates/drafts', label: 'Drafts', group: 'Templates', icon: File, lineAbove: true },
  { id: 'Active Links', path: '/dashboard/templates/active', label: 'Active', group: 'Templates', icon: Send },
  { id: 'Scheduled Forms', path: '/dashboard/templates/scheduled', label: 'Schedule', group: 'Templates', icon: Clock },
  { id: 'Preview Studio', path: '/dashboard/templates/studio', label: 'Preview Studio', group: 'Templates', icon: Sparkles },
  { id: 'Template Analytics', path: '/dashboard/template-analytics', label: 'Template Analytics', group: 'Analytics', icon: BarChart3 },
  { id: 'Analysis', path: '/dashboard/analysis', label: 'Recruiting Analysis', group: 'Analytics', icon: TrendingUp },
  { id: 'Reports', path: '/dashboard/reports', label: 'Reports', group: 'Analytics', icon: FileText },
  { id: 'Export', path: '/dashboard/export', label: 'Export', group: 'Analytics', icon: Download },
  { id: 'Knowledge Base', path: '/dashboard/knowledge-base', label: 'Knowledge Base', group: 'Intelligence', icon: Sparkles },
  { id: 'SettingsProfile', path: '/dashboard/settings/profile', label: 'Profile & Account', group: 'Settings', icon: User },
  { id: 'SettingsDepartments', path: '/dashboard/settings/departments', label: 'Departments', group: 'Settings', icon: Building2 },
  { id: 'SettingsEmail', path: '/dashboard/settings/email', label: 'Email Configuration', group: 'Settings', icon: Mail },
  { id: 'SettingsAI', path: '/dashboard/settings/ai', label: 'AI & GenAI Keys', group: 'Settings', icon: Shield },
  { id: 'SettingsIntegrations', path: '/dashboard/settings/integrations', label: 'Integrations', group: 'Settings', icon: Plug },
  { id: 'SettingsAppearance', path: '/dashboard/settings/appearance', label: 'Appearance', group: 'Settings', icon: Palette, lineAbove: true },
  { id: 'SettingsSecurity', path: '/dashboard/settings/security', label: 'Account & Security', group: 'Settings', icon: Lock },
];

const byPath = new Map(PAGES.map((p) => [p.path, p]));
const byId = new Map(PAGES.map((p) => [p.id, p]));

/** The page at an address, or undefined when there is none. */
export const pageAt = (pathname) => byPath.get(pathname.replace(/\/+$/, ''));
export const pathOf = (id) => byId.get(id)?.path;
