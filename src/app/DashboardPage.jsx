import { lazy } from 'react';
import { Compass } from 'lucide-react';
import { Button, EmptyState } from '../ui';

// Pages load on demand, so the first screen downloads less code.
const ProjectsPage = lazy(() => import('../pages/ProjectsPage.jsx'));
const TeamPage = lazy(() => import('../pages/TeamPage.jsx'));
const CalendarPage = lazy(() => import('../pages/CalendarPage.jsx'));
const AlertsPage = lazy(() => import('../pages/AlertsPage.jsx'));
const SettingsView = lazy(() => import('../SettingsView.jsx'));
const FilesView = lazy(() => import('../FilesView.jsx'));
const InterviewsPage = lazy(() => import('../pages/InterviewsPage.jsx'));
const ExportView = lazy(() => import('../ExportView.jsx'));
const KnowledgeBase = lazy(() => import('../KnowledgeBase.jsx'));
const ReportsView = lazy(() => import('../ReportsView.jsx'));
const SourcingPage = lazy(() => import('../pages/SourcingPage.jsx'));
const RosterPage = lazy(() => import('../pages/RosterPage.jsx'));
const EmailPage = lazy(() => import('../pages/EmailPage.jsx'));
const AnalysisView = lazy(() => import('../AnalysisView.jsx'));
const AnalyticsPage = lazy(() => import('../pages/AnalyticsPage.jsx'));
const AttributionQueue = lazy(() => import('../pages/AttributionQueue.jsx'));
const LiveTicker = lazy(() => import('../pages/LiveTicker.jsx'));
const Budgets = lazy(() => import('../pages/Budgets.jsx'));
const TimeOverview = lazy(() => import('../pages/TimeOverview.jsx'));
const TodayPage = lazy(() => import('../pages/TodayPage.jsx'));
const ServerStatus = lazy(() => import('../pages/ServerStatus.jsx'));
const FormsPage = lazy(() => import('../pages/FormsPage.jsx'));
const FormBuilderPage = lazy(() => import('../pages/FormBuilderPage.jsx'));
const SentPage = lazy(() => import('../pages/SentPage.jsx'));
const ScheduledPage = lazy(() => import('../pages/ScheduledPage.jsx'));

/** The content of one dashboard page. `page` is an entry of pageList.js, or undefined. */
export default function DashboardPage({ page, session, data }) {
  const { user } = session;
  const { meetings, alerts } = data;
  const settings = {
    user,
    confidenceThreshold: data.confidenceThreshold,
    onUpdateSettings: data.updateSettings,
    onResetData: data.showEmpty,
    onToggleDemo: session.toggleDemo,
    demoActive: Boolean(user?.displayName?.includes('Demo Mode')),
    onLogout: session.logout,
  };
  return (
    page?.id === 'Home' ? (
      <TodayPage meetings={meetings} />
    ) : page?.id === 'Command Center' ? (
      <TimeOverview meetings={meetings} />
    ) : page?.id === 'Knowledge Base' ? (
      <KnowledgeBase />
    ) : page?.id === 'Forms' ? (
      <FormsPage />
    ) : page?.id === 'Form Builder' ? (
      <FormBuilderPage />
    ) : page?.id === 'Projects' ? (
      <ProjectsPage meetings={meetings} onDecide={data.decide} onMeetingsChanged={session.refresh} />
    ) : page?.id === 'Teams' ? (
      <TeamPage />
    ) : page?.id === 'Calendar' ? (
      <CalendarPage meetings={meetings} onAddMeeting={session.addMeeting} onMeetingsChanged={session.refresh} onDecide={data.decide} onDelete={data.removeMeeting} />
    ) : page?.id === 'Reports' ? (
      <ReportsView meetings={meetings} />
    ) : page?.id === 'Sourcing' ? (
      <SourcingPage />
    ) : page?.id === 'Roster Studio' ? (
      <RosterPage />
    ) : page?.id === 'Files' ? (
      <FilesView />
    ) : page?.id === 'Meet' ? (
      <InterviewsPage />
    ) : page?.id === 'Export' ? (
      <ExportView meetings={meetings} />
    ) : page?.id === 'Emails' ? (
      <EmailPage />
    ) : page?.id === 'Sent' ? (
      <SentPage />
    ) : page?.id === 'Schedule' ? (
      <ScheduledPage />
    ) : page?.id === 'Template Analytics' ? (
      <AnalyticsPage user={user} />
    ) : page?.id === 'Analysis' ? (
      <AnalysisView meetings={meetings} />
    ) : page?.id === 'Alerts' ? (
      <AlertsPage alerts={alerts} onSetResolved={data.setAlertResolved} />
    ) : page?.id === 'Attribution' ? (
      <AttributionQueue meetings={meetings} onDecide={data.decide} />
    ) : page?.id === 'Live Ticker' ? (
      <LiveTicker key={user?.id} uid={user?.id || 'demo'} onAddMeeting={session.addMeeting} />
    ) : page?.id === 'Budgets' ? (
      <Budgets />
    ) : page?.id === 'SettingsProfile' ? (
      <SettingsView section="profile" {...settings} onAvatarChange={session.changeAvatar} />
    ) : page?.id === 'SettingsDepartments' ? (
      <SettingsView section="departments" {...settings} />
    ) : page?.id === 'SettingsEmail' ? (
      <SettingsView section="email" {...settings} />
    ) : page?.id === 'SettingsAI' ? (
      <SettingsView section="ai" {...settings} />
    ) : page?.id === 'SettingsIntegrations' ? (
      <SettingsView section="integrations" {...settings} onMeetingsChanged={session.refresh} />
    ) : page?.id === 'SettingsAppearance' ? (
      <SettingsView section="appearance" {...settings} />
    ) : page?.id === 'SettingsSecurity' ? (
      <SettingsView section="security" {...settings} />
    ) : page?.id === 'ServerStatus' ? (
      <ServerStatus />
    ) : (
      <EmptyState
        icon={Compass}
        level={1}
        title="Page not found"
        action={<Button kind="primary" to="/dashboard">Return to Today</Button>}
      >
        This page doesn&apos;t exist. Use the menu or search to find what you need.
      </EmptyState>
    )
  );
}
