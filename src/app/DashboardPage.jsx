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
const BulkCampaignView = lazy(() => import('../BulkCampaignView.jsx'));
const RosterStudioView = lazy(() => import('../RosterStudioView.jsx'));
const EmailAutomationView = lazy(() => import('../EmailAutomationView.jsx'));
const AnalysisView = lazy(() => import('../AnalysisView.jsx'));
const AnalyticsPage = lazy(() => import('../pages/AnalyticsPage.jsx'));
const AttributionQueue = lazy(() => import('../pages/AttributionQueue.jsx'));
const LiveTicker = lazy(() => import('../pages/LiveTicker.jsx'));
const Budgets = lazy(() => import('../pages/Budgets.jsx'));
const TimeOverview = lazy(() => import('../pages/TimeOverview.jsx'));
const TodayPage = lazy(() => import('../pages/TodayPage.jsx'));
const ServerStatus = lazy(() => import('../pages/ServerStatus.jsx'));
const PreviewStudio = lazy(() => import('../pages/PreviewStudio.jsx'));
const StudentTemplateBuilder = lazy(() => import('../pages/StudentTemplateBuilder.jsx'));
const EmployeeTemplateBuilder = lazy(() => import('../pages/EmployeeTemplateBuilder.jsx'));
const TeamTemplateBuilder = lazy(() => import('../pages/TeamTemplateBuilder.jsx'));
const ActiveLinksView = lazy(() => import('../pages/ActiveLinksView.jsx'));
const EmailBodyEditor = lazy(() => import('../pages/EmailBodyEditor.jsx'));
const SentView = lazy(() => import('../pages/SentView.jsx'));
const ScheduleView = lazy(() => import('../pages/ScheduleView.jsx'));
const ScheduledFormsView = lazy(() => import('../pages/ScheduledFormsView.jsx'));
const DraftsView = lazy(() => import('../pages/DraftsView.jsx'));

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
    ) : page?.id === 'Student Template' ? (
      <StudentTemplateBuilder />
    ) : page?.id === 'Employee Template' ? (
      <EmployeeTemplateBuilder />
    ) : page?.id === 'Team Template' ? (
      <TeamTemplateBuilder />
    ) : page?.id === 'Email Body' ? (
      <EmailBodyEditor />
    ) : page?.id === 'Drafts' ? (
      <DraftsView />
    ) : page?.id === 'Active Links' ? (
      <ActiveLinksView />
    ) : page?.id === 'Scheduled Forms' ? (
      <ScheduledFormsView />
    ) : page?.id === 'Preview Studio' ? (
      <PreviewStudio />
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
    ) : page?.id === 'Bulk Campaign' ? (
      <BulkCampaignView />
    ) : page?.id === 'Roster Studio' ? (
      <RosterStudioView />
    ) : page?.id === 'Files' ? (
      <FilesView />
    ) : page?.id === 'Meet' ? (
      <InterviewsPage />
    ) : page?.id === 'Export' ? (
      <ExportView meetings={meetings} />
    ) : page?.id === 'Email Automation' ? (
      <EmailAutomationView />
    ) : page?.id === 'Sent' ? (
      <SentView />
    ) : page?.id === 'Schedule' ? (
      <ScheduleView />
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
