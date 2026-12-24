// What the Export page offers. Each kind has fixed columns, so an empty file still says what it is for.
const supabase = require('../supabaseClient');
const Project = require('../models/Project');
const ProjectBudget = require('../models/ProjectBudget');
const TeamMember = require('../models/TeamMember');
const allRows = require('./allRows');
const { computePersonHours } = require('./meetingCost');
const { splitsByMeeting } = require('./meetingSplits');
const { meetingsHeld, measureTeam } = require('./teamHours');

const rowsOf = (table, columns, uid) => allRows(() => supabase.from(table).select(columns).eq('user_id', uid).order('id'));

const KINDS = {
  meetings: {
    label: 'Meetings',
    columns: ['Title', 'Project', 'Confidence', 'DurationMinutes', 'Attendees', 'PersonHours', 'StartTime'],
    async rows(uid) {
      const [splits, meetings] = await Promise.all([
        splitsByMeeting(uid), rowsOf('meetings', 'id,title,ai_project,ai_confidence,duration_minutes,attendees,start_time', uid),
      ]);
      return meetings.map((m) => ({
        Title: m.title,
        Project: splits.get(String(m.id))?.map((p) => `${p.aiProject} ${p.pct}%`).join(' / ') || m.ai_project || 'Unattributed',
        Confidence: m.ai_confidence ?? '',
        DurationMinutes: m.duration_minutes ?? 0,
        Attendees: Array.isArray(m.attendees) ? m.attendees.length : 0,
        // The number LedgerAI tracks: meeting length x attendees (min 1)
        PersonHours: Math.round(computePersonHours(m) * 100) / 100,
        StartTime: m.start_time || '',
      }));
    },
  },
  projects: {
    label: 'Projects and time budgets',
    columns: ['Code', 'Name', 'Lead', 'MonthlyHoursBudget', 'Status'],
    async rows(uid) {
      const [projects, budgets] = await Promise.all([Project.find({ ownerUid: uid }).lean(), ProjectBudget.find({ ownerUid: uid }).lean()]);
      // Same source as Projects and Time budgets: the ProjectBudget, else none
      const hours = new Map(budgets.map((b) => [b.project, b.monthlyCap]));
      return projects.map((p) => ({ Code: p.code, Name: p.name, Lead: p.lead, MonthlyHoursBudget: hours.get(p.name) ?? 0, Status: p.status }));
    },
  },
  candidates: {
    label: 'Candidates',
    columns: ['Name', 'Email', 'GitHub', 'Status', 'CreatedAt'],
    async rows(uid) {
      return (await rowsOf('candidates', 'id,name,email,github,status,created_at', uid)).map((c) => ({
        Name: c.name || '', Email: c.email || '', GitHub: c.github || '', Status: c.status || 'new', CreatedAt: c.created_at || '',
      }));
    },
  },
  team: {
    label: 'Team',
    columns: ['Name', 'Email', 'Role', 'Department', 'MeasuredHours', 'HoursEnteredByHand'],
    async rows(uid) {
      const members = await TeamMember.find({ ownerUid: uid }).lean();
      const { measured } = measureTeam(members, await meetingsHeld(uid));
      return members.map((m) => ({
        Name: m.name, Email: m.email || '', Role: m.role, Department: m.dept,
        MeasuredHours: measured.get(String(m._id))?.hours ?? '', HoursEnteredByHand: m.hours,
      }));
    },
  },
};

module.exports = { KINDS };
