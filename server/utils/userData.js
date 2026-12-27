// Everything LedgerAI keeps about one person, in one list. The download and the
// deletion both read it, so neither can forget something the other knows about.
const supabase = require('../supabaseClient');

const model = (name) => require(`../models/${name}`);
const PAGE = 1000; // Supabase returns at most this many rows per request

const TABLES = ['form_drafts', 'form_submissions', 'meetings', 'alerts', 'candidates', 'email_send_log'];

// [name in the download, model, fields left out of the download]. Passwords and
// access keys stay out: the file sits on a disk and may be shared. So do resumes,
// which are large and encrypted: a recruiter saves those from the application.
const COLLECTIONS = [
  ['settings', 'UserSettings'],
  ['emailAccounts', 'EmailAccount', '-appPassword -refreshToken -clientSecret'],
  ['oldEmailSettings', 'EmailConfig', '-appPassword -refreshToken -clientSecret'],
  ['emailDrafts', 'EmailDraft'],
  ['emailCampaigns', 'EmailCampaign'],
  ['suppressions', 'EmailSuppression'],
  ['meetingRates', 'MeetingRate'],
  ['meetingSplits', 'MeetingSplit'],
  ['projectBudgets', 'ProjectBudget'],
  ['calendarConnections', 'CalendarConnection', '-accessToken -refreshToken -syncToken'],
  ['meetConnections', 'MeetConnection', '-accessToken -refreshToken'],
  ['removedCalendarEvents', 'RemovedCalendarEvent'],
  ['googleDriveTokens', 'GoogleDriveToken', '-accessToken -refreshToken'],
  ['projects', 'Project'],
  ['teamMembers', 'TeamMember'],
  ['interviews', 'Interview'],
  ['interviewTranscripts', 'InterviewTranscript'],
  ['candidateNotes', 'CandidateNote'],
  ['knowledgeDocuments', 'KnowledgeDocument'],
  ['spreadsheets', 'Spreadsheet'],
  ['analyticsReports', 'AnalyticsReport'],
  ['templates', 'TemplateData'],
  ['templateSubmissions', 'TemplateSubmission'],
  ['recruiterCodes', 'RecruiterCode'],
  ['applicationsReceived', 'RecruiterSubmission', '-resume.data'],
  ['auditLog', 'AuditLog'],
  ['exampleData', 'ExampleData'],
].map(([key, name, without]) => ({ key, name, without, filter: (ownerUid) => ({ ownerUid }) }));
// Applications this person sent to other recruiters as a candidate.
COLLECTIONS.push({ key: 'applicationsSent', name: 'RecruiterSubmission', without: '-resume.data', filter: (submitterUid) => ({ submitterUid }) });

async function readTable(table, column, userId) {
  const rows = [];
  for (;;) {
    const { data, error } = await supabase.from(table).select('*').eq(column, userId).order('id').range(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if ((data || []).length < PAGE) return rows;
  }
}

/** { data, missing }: every record, and the names of the parts that could not be read. */
async function readUserData(userId) {
  const parts = [
    ['profiles', () => readTable('profiles', 'id', userId)],
    ...TABLES.map((table) => [table, () => readTable(table, 'user_id', userId)]),
    ...COLLECTIONS.map(({ key, name, without, filter }) => [key, () => {
      const query = model(name).find(filter(userId));
      return (without ? query.select(without) : query).lean();
    }]),
  ];
  const data = {};
  const missing = [];
  await Promise.all(parts.map(async ([key, read]) => {
    data[key] = []; // keeps the order of the list
    try { data[key] = await read(); } catch (error) {
      console.error(`Export of ${key} failed:`, error.message);
      missing.push(key);
    }
  }));
  return { data, missing };
}

// The table was never created on this server, so it holds nothing.
const noSuchTable = (error) => ['42P01', 'PGRST205'].includes(error.code);

/** Deletes every record. { deleted, failed }: `failed` names what is still there. */
async function deleteUserData(userId) {
  const deleted = { supabase: [], mongodb: [] };
  const failed = [];
  for (const table of [...TABLES, 'otp_challenges']) {
    const { error } = await supabase.from(table).delete().eq('user_id', userId);
    if (!error) deleted.supabase.push(table);
    else if (!noSuchTable(error)) failed.push(table);
  }
  const owned = [...COLLECTIONS, { key: 'oldAccount', name: 'User', filter: (firebaseUid) => ({ firebaseUid }) }];
  for (const { key, name, filter } of owned) {
    try {
      const result = await model(name).deleteMany(filter(userId));
      deleted.mongodb.push(`${key} (${result.deletedCount})`);
    } catch (error) {
      console.error(`Deleting ${key} failed:`, error.message);
      failed.push(key);
    }
  }
  return { deleted, failed };
}

module.exports = { readUserData, deleteUserData, COLLECTIONS, TABLES };
