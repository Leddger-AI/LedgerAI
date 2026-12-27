import { lazy } from 'react';

const settings = () => import('../SettingsView.jsx');

// The page of each id in pageList.js, and what it needs. Pages load on demand,
// so the first screen downloads less code.
const LOADERS = {
  Home: [() => import('../pages/TodayPage.jsx'), ({ data, session }) => ({ meetings: data.meetings, onMeetingsChanged: session.refresh })],
  'Command Center': [() => import('../pages/TimeOverview.jsx'), ({ data }) => ({ meetings: data.meetings })],
  'Knowledge Base': [() => import('../pages/KnowledgePage.jsx')],
  Forms: [() => import('../pages/FormsPage.jsx')],
  'Form Builder': [() => import('../pages/FormBuilderPage.jsx')],
  Projects: [() => import('../pages/ProjectsPage.jsx'), ({ data, session }) => ({ meetings: data.meetings, onDecide: data.decide, onMeetingsChanged: session.refresh })],
  Teams: [() => import('../pages/TeamPage.jsx')],
  Calendar: [() => import('../pages/CalendarPage.jsx'), ({ data, session }) => ({
    meetings: data.meetings, onAddMeeting: session.addMeeting, onMeetingsChanged: session.refresh, onDecide: data.decide, onDelete: data.removeMeeting,
  })],
  Reports: [() => import('../pages/ReportsPage.jsx'), ({ data }) => ({ meetings: data.meetings })],
  Sourcing: [() => import('../pages/SourcingPage.jsx')],
  Applications: [() => import('../pages/ApplicationsPage.jsx')],
  'Roster Studio': [() => import('../pages/RosterPage.jsx')],
  Files: [() => import('../FilesView.jsx')],
  Meet: [() => import('../pages/InterviewsPage.jsx')],
  Export: [() => import('../pages/ExportPage.jsx')],
  Emails: [() => import('../pages/EmailPage.jsx')],
  Sent: [() => import('../pages/SentPage.jsx')],
  Schedule: [() => import('../pages/ScheduledPage.jsx')],
  'Template Analytics': [() => import('../pages/FormAnalyticsPage.jsx')],
  Analysis: [() => import('../pages/AnalysisPage.jsx')],
  Alerts: [() => import('../pages/AlertsPage.jsx'), ({ data }) => ({ alerts: data.alerts, onSetResolved: data.setAlertResolved })],
  Attribution: [() => import('../pages/AttributionQueue.jsx'), ({ data }) => ({ meetings: data.meetings, onDecide: data.decide })],
  'Live Ticker': [() => import('../pages/LiveTicker.jsx'), ({ session }) => ({ key: session.user?.id, uid: session.user?.id || 'demo', onAddMeeting: session.addMeeting })],
  Budgets: [() => import('../pages/Budgets.jsx')],
  SettingsProfile: [settings, ({ session }) => ({ section: 'profile', user: session.user, onAvatarChange: session.changeAvatar, onNameChange: session.changeName })],
  SettingsDepartments: [settings, () => ({ section: 'departments' })],
  SettingsEmail: [settings, () => ({ section: 'email' })],
  SettingsAI: [settings, () => ({ section: 'ai' })],
  SettingsIntegrations: [settings, ({ session }) => ({ section: 'integrations', onMeetingsChanged: session.refresh })],
  SettingsAppearance: [settings, () => ({ section: 'appearance' })],
  SettingsSecurity: [settings, ({ session }) => ({ section: 'security', user: session.user, onLogout: session.logout, onMeetingsChanged: session.refresh })],
  ServerStatus: [() => import('../pages/ServerStatus.jsx')],
};
// Code that is already here is shown at once. A promise, even a finished one, would first
// show the placeholder, and React then keeps that on screen for 0.3 seconds.
const here = new Map();
const fetchCode = (load) => load().then((code) => { here.set(load, code); return code; });
const now = (code) => ({ then: (show) => show(code) });
const parts = new Map(Object.values(LOADERS).map(([load]) => [load, lazy(() => (here.has(load) ? now(here.get(load)) : fetchCode(load)))])); // settings share one

/** The component of a page, and the props it takes from the session and the data. */
export const CODE = Object.fromEntries(Object.entries(LOADERS).map(([id, [load, props = () => ({})]]) => [id, { Part: parts.get(load), props }]));

/** Every page but the spreadsheet, which is larger than all the others together. */
export const preloadAll = () => new Set(Object.entries(LOADERS).filter(([id]) => id !== 'Roster Studio').map(([, [load]]) => load)).forEach((load) => { if (!here.has(load)) fetchCode(load).catch(() => {}); });

/** Starts to download a page's code while its data is still on the way. A failure shows when the page opens. */
export const preload = (page) => { const load = LOADERS[page?.id]?.[0]; if (load) fetchCode(load).catch(() => {}); };
