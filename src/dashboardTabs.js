// Every dashboard page and its address. The browser smoke test opens each one.
export const PATH_TAB_MAP = {
  '/dashboard': 'Home',
  '/dashboard/command-center': 'Command Center',
  '/dashboard/templates/student': 'Student Template',
  '/dashboard/templates/employee': 'Employee Template',
  '/dashboard/templates/team': 'Team Template',
  '/dashboard/projects': 'Projects',
  '/dashboard/teams': 'Teams',
  '/dashboard/calendar': 'Calendar',
  '/dashboard/reports': 'Reports',
  '/dashboard/sourcing': 'Sourcing',
  '/dashboard/bulk-campaign': 'Bulk Campaign',
  '/dashboard/roster-studio': 'Roster Studio',
  '/dashboard/files': 'Files',
  '/dashboard/meet': 'Meet',
  '/dashboard/export': 'Export',
  '/dashboard/email-automation': 'Email Automation',
  '/dashboard/sent': 'Sent',
  '/dashboard/schedule': 'Schedule',
  '/dashboard/analysis': 'Analysis',
  '/dashboard/template-analytics': 'Template Analytics',
  '/dashboard/attribution': 'Attribution',
  '/dashboard/live-ticker': 'Live Ticker',
  '/dashboard/budgets': 'Budgets',
  '/dashboard/alerts': 'Alerts',
  '/dashboard/settings/profile': 'SettingsProfile',
  '/dashboard/settings/departments': 'SettingsDepartments',
  '/dashboard/settings/email': 'SettingsEmail',
  '/dashboard/settings/ai': 'SettingsAI',
  '/dashboard/settings/integrations': 'SettingsIntegrations',
  '/dashboard/settings/appearance': 'SettingsAppearance',
  '/dashboard/settings/security': 'SettingsSecurity',
  '/dashboard/knowledge-base': 'Knowledge Base',
  '/dashboard/templates/drafts': 'Drafts',
  '/dashboard/templates/active': 'Active Links',
  '/dashboard/templates/scheduled': 'Scheduled Forms',
  '/dashboard/templates/studio': 'Preview Studio',
  '/dashboard/templates/email-body': 'Email Body'
};

export const TAB_PATH_MAP = Object.fromEntries(
  Object.entries(PATH_TAB_MAP).map(([path, tab]) => [tab, path])
);

// Pages that do not do what they appear to yet, and what to tell the user.
// Remove an entry when its feature ships (see docs/roadmap).
export const NOT_LIVE = {
  Projects: 'These are sample projects. Changes are not saved.',
  Teams: 'These are sample people and rates. Changes are not saved.',
  Calendar: 'No calendar is connected yet. Meetings added here are not saved.',
  Meet: 'These interviews and meeting links are samples.',
  'Bulk Campaign': 'This page checks your list but does not send email yet. To send, use Inbox > Email.',
  Analysis: 'This funnel is sample data, not your candidates.',
  Export: 'This page does not create files yet, and the history is a sample. To export form data, use Template Analytics.',
  'Knowledge Base': 'Documents cannot be uploaded or searched yet. What you see is an example.',
  Alerts: 'Alerts are not created automatically yet, and the resolved history is a sample.',
  SettingsAI: 'These settings are not saved to your account and nothing uses them yet. Do not enter an API key.',
};
