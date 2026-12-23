import { lazy } from 'react';
import { Sparkles } from 'lucide-react';

// Pages load on demand, so the first screen downloads less code.
const ProjectsView = lazy(() => import('../ProjectsView.jsx'));
const TeamsView = lazy(() => import('../TeamsView.jsx'));
const CalendarView = lazy(() => import('../CalendarView.jsx'));
const AlertsView = lazy(() => import('../AlertsView.jsx'));
const SettingsView = lazy(() => import('../SettingsView.jsx'));
const FilesView = lazy(() => import('../FilesView.jsx'));
const MeetView = lazy(() => import('../MeetView.jsx'));
const ExportView = lazy(() => import('../ExportView.jsx'));
const KnowledgeBase = lazy(() => import('../KnowledgeBase.jsx'));
const ReportsView = lazy(() => import('../ReportsView.jsx'));
const SourcingView = lazy(() => import('../SourcingView.jsx'));
const BulkCampaignView = lazy(() => import('../BulkCampaignView.jsx'));
const RosterStudioView = lazy(() => import('../RosterStudioView.jsx'));
const EmailAutomationView = lazy(() => import('../EmailAutomationView.jsx'));
const AnalysisView = lazy(() => import('../AnalysisView.jsx'));
const AnalyticsPage = lazy(() => import('../pages/AnalyticsPage.jsx'));
const AttributionQueue = lazy(() => import('../pages/AttributionQueue.jsx'));
const LiveTicker = lazy(() => import('../pages/LiveTicker.jsx'));
const Budgets = lazy(() => import('../pages/Budgets.jsx'));
const OverviewDashboard = lazy(() => import('../pages/OverviewDashboard.jsx'));
const DashboardHome = lazy(() => import('../pages/DashboardHome.jsx'));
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
export default function DashboardPage({ page, session, data, onNavigate }) {
  const { user } = session;
  const { meetings, alerts, summary, projectShare, activeAlerts } = data;
  const settings = {
    user,
    confidenceThreshold: data.confidenceThreshold,
    onUpdateSettings: data.updateSettings,
    onResetData: data.clear,
    onToggleDemo: session.toggleDemo,
    demoActive: Boolean(user?.displayName?.includes('Demo Mode')),
    onLogout: session.logout,
  };
  return (
      page?.id === 'Home' ? (
        <DashboardHome
          user={user}
          meetings={meetings}
          dynamicData={summary}
          projectHoursShare={projectShare}
          alertsCount={activeAlerts}
          onNavigate={onNavigate}
        />
      ) : page?.id === 'Command Center' ? (
        <OverviewDashboard
          dynamicData={summary}
          projectHoursShare={projectShare}
          meetings={meetings}
          onNavigate={onNavigate}
        />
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
        <ProjectsView meetings={meetings} onUpdateMeetingProject={data.setMeetingProject} />
      ) : page?.id === 'Teams' ? (
        <TeamsView />
      ) : page?.id === 'Calendar' ? (
        <CalendarView meetings={meetings} onAddMeeting={session.addMeeting} onMeetingsChanged={session.refresh} />
      ) : page?.id === 'Reports' ? (
        <ReportsView meetings={meetings} />
      ) : page?.id === 'Sourcing' ? (
        <SourcingView />
      ) : page?.id === 'Bulk Campaign' ? (
        <BulkCampaignView />
      ) : page?.id === 'Roster Studio' ? (
        <RosterStudioView />
      ) : page?.id === 'Files' ? (
        <FilesView />
      ) : page?.id === 'Meet' ? (
        <MeetView meetings={meetings} onNavigate={onNavigate} />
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
        <AlertsView alerts={alerts} onResolveAlert={data.resolveAlert} />
      ) : page?.id === 'Attribution' ? (
        <AttributionQueue onMeetingsChanged={session.refresh} />
      ) : page?.id === 'Live Ticker' ? (
        <LiveTicker onMeetingSaved={session.refresh} />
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
      ) : (
        // Unknown route inside the dashboard
        <div style={{ textAlign: 'center', padding: '80px 20px' }} className="glass-panel">
          <Sparkles size={48} style={{ color: 'var(--color-cyan)', marginBottom: '16px' }} />
          <h2 style={{ fontFamily: 'var(--font-display)', marginBottom: '8px' }}>Page not found</h2>
          <p style={{ color: 'var(--text-secondary)', maxWidth: '400px', margin: '0 auto 24px auto', fontSize: '14px' }}>
            This page doesn&apos;t exist. Use the menu to pick a section.
          </p>
          <button
            className="table-action-btn"
            style={{ padding: '8px 20px', fontSize: '13px' }}
            onClick={() => onNavigate('Home')}
          >
            Return to Home
          </button>
        </div>
      )
  );
}
