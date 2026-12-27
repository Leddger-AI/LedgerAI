// A working account to look around in: a small agency with its meetings, people,
// applicants, forms and emails. Nothing here is real, and every address is at
// example.com, which nobody can own (RFC 2606). Only builds the records;
// exampleData.js stores and removes them.
const { randomUUID } = require('node:crypto');
const { Types } = require('mongoose');
const { currentBudgetMonth } = require('./meetingCost');
const { hoursByProject } = require('./meetingSplits');
const { estimateTokens, extractTags } = require('./knowledgeSplitter');

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const address = (name) => `${name.toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').replace(/ /g, '.')}@example.com`;

const PROJECTS = [
  { code: 'WEB', name: 'Website relaunch', lead: 'Maya Lindqvist', description: 'New site for a museum, with online tickets.', fill: 0.86 },
  { code: 'APP', name: 'Booking app', lead: 'Tomás Herrera', description: 'App for a chain of climbing halls.', fill: 1.08 },
  { code: 'BRD', name: 'Brand refresh', lead: 'Aiko Tanaka', description: 'Logo, colours and a style guide.', fill: 0.45 },
  { code: 'HIR', name: 'Hiring round', lead: 'Priya Raman', description: 'Interns and two developers for the spring.', fill: 0.62 },
  { code: 'OPS', name: 'Company meetings', lead: 'Samuel Okafor', description: 'Everything that is not for a client.' },
  { code: 'TKT', name: 'Ticket shop', lead: 'Maya Lindqvist', description: 'Waits for an answer from the client.', status: 'Paused' },
];
const TEAM = [
  ['Maya Lindqvist', 'Project lead', 'Design', 38], ['Tomás Herrera', 'Developer', 'Engineering', 40], ['Aiko Tanaka', 'Designer', 'Design', 32],
  ['Priya Raman', 'Recruiter', 'People', 30], ['Samuel Okafor', 'Head of operations', 'Operations', 40], ['Lena Vogt', 'Developer', 'Engineering', 40],
  ['Noah Kim', 'Developer', 'Engineering', 36], ['Elif Demir', 'Researcher', 'Design', 24],
];
// title, project, minutes, how many people, hour, weekdays (1 is Monday)
const WEEK = [
  ['Team stand-up', 'Company meetings', 15, 8, 9.5, [1, 2, 3, 4, 5]],
  ['Website design review', 'Website relaunch', 60, 4, 10.5, [1, 4]],
  ['Booking app sprint planning', 'Booking app', 90, 5, 13, [1]],
  ['Call with the museum', 'Website relaunch', 45, 3, 14.5, [2]],
  ['Brand workshop', 'Brand refresh', 120, 3, 10.5, [3]],
  ['Applicants of this week', 'Hiring round', 45, 3, 15, [3]],
  ['Booking app demo', 'Booking app', 60, 6, 14, [5]],
];
const PEOPLE = [ // name, status, days since they came
  ['Amara Diallo', 'hired', 41], ['Jonas Berg', 'hired', 38], ['Sofia Marques', 'hired', 33], ['Ravi Menon', 'offer', 27], ['Hannah Cohen', 'offer', 25],
  ['Mateo Rossi', 'interview', 22], ['Yuki Sato', 'interview', 20], ['Clara Novak', 'interview', 19], ['Omar Haddad', 'interview', 16],
  ['Ines Moreau', 'screening', 15], ['Daniel Osei', 'screening', 13], ['Freya Nilsen', 'screening', 12], ['Arjun Patel', 'screening', 10], ['Mei Chen', 'screening', 9],
  ['Lucas Weber', 'rejected', 30], ['Nadia Petrova', 'rejected', 24], ['Felix Braun', 'rejected', 18], ['Zoe Martin', 'withdrawn', 21],
  ['Ibrahim Yilmaz', 'new', 6], ['Emma Janssen', 'new', 5], ['Karim Aziz', 'new', 4], ['Olivia Brandt', 'new', 3], ['Leo Santos', 'new', 2], ['Anya Kowalski', 'new', 1],
];
const STEPS = ['new', 'screening', 'interview', 'offer', 'hired'];
const LEFT_AFTER = { 'Lucas Weber': 'interview', 'Nadia Petrova': 'screening', 'Felix Braun': 'screening', 'Zoe Martin': 'offer' };
const STRENGTHS = [
  'Explains ideas well and asks good questions.', 'Very careful work, and always on time.', 'Learns new tools quickly.',
  'Takes feedback well and tries again.', 'Helps others without being asked.', 'Good eye for detail in layouts.',
];
const DOCUMENTS = [
  ['How we hire.md', `How we hire

Every application gets an answer within five working days. Two people read it on their own before they talk about it.

The first call takes 30 minutes. We explain the job, the team and the salary, and answer questions. The second interview takes 60 minutes and looks at work the applicant chooses to show. We do not give unpaid tasks to do at home.

After the second interview the team decides within two days. An offer is valid for ten days. Everybody who was in an interview gets a reason when we say no.`],
  ['Meeting rules.md', `Meeting rules

A meeting needs an agenda one day before. Without an agenda it is cancelled.

Stand-ups take 15 minutes. Reviews take at most 60 minutes. Friday afternoon after 15:00 has no meetings.

Whoever invites people writes down what was decided. Only invite people who decide or do something with the result. Everybody else gets the notes.`],
  ['Museum website notes.txt', `Museum website, notes from the first workshop

The new site goes online on the first of March. Tickets are sold by time slot, with at most 40 visitors every 15 minutes.

The site has three languages: English, German and French. All pages must work with a screen reader. The old address keeps working and leads to the new pages.

The client gives us the photos by the end of January. Open question: who answers emails about refunds?`],
];

/** An example of everything. `offset`: minutes between UTC and the person's clock, as getTimezoneOffset() says it. */
function exampleRecords({ ownerUid, email, now = new Date(), offset = 0, random = Math.random }) {
  const pick = (list) => list[Math.floor(random() * list.length)];
  const between = (from, to) => from + Math.floor(random() * (to - from + 1));
  const iso = (time) => new Date(time).toISOString();
  const today = Math.floor((now.getTime() - offset * 60_000) / DAY) * DAY + offset * 60_000; // midnight where the person is
  const at = (day, hour) => today + day * DAY + hour * HOUR;
  const weekday = (day) => new Date(today + day * DAY - offset * 60_000).getUTCDay();
  const workday = (day) => { let d = day; while ([0, 6].includes(weekday(d))) d += 1; return d; };
  const mongo = (row) => ({ _id: new Types.ObjectId(), ownerUid, ...row });
  const table = (row) => ({ id: randomUUID(), user_id: ownerUid, ...row });
  const team = TEAM.map(([name, role, dept, hours]) => ({ name, role, dept, hours, email: address(name) }));
  const attendees = (count) => [...team].sort(() => random() - 0.5).slice(0, count).map(({ name, email: to }) => ({ name, email: to }));

  // Five weeks back and two ahead.
  const meetings = [];
  const meet = (day, hour, minutes, title, project, people, more) => meetings.push(table({
    title, start_time: iso(at(day, hour)), end_time: iso(at(day, hour) + minutes * 60_000), duration_minutes: minutes,
    attendees: attendees(people), ai_project: project, ai_confidence: between(88, 99), requires_human_review: false, created_at: iso(Math.min(at(day, hour) - 3 * DAY, now.getTime() - HOUR)), ...more,
  }));
  for (let day = -35; day <= 14; day += 1) {
    for (const [title, project, minutes, people, hour, days] of WEEK) {
      if (days.includes(weekday(day)) && random() < 0.93) meet(day, hour, minutes, title, project, people);
    }
  }
  const unsure = (day, hour, minutes, title, project, people, ai_confidence) => meet(day, hour, minutes, title, project, people, { ai_confidence, requires_human_review: true });
  unsure(workday(-9), 16, 45, 'Catch-up with Maya', 'Website relaunch', 2, 54);
  unsure(workday(-7), 11.5, 30, 'Quick question about the slots', 'Booking app', 3, 61);
  unsure(workday(-6), 16, 60, 'Lunch talk: accessible colours', 'Brand refresh', 6, 47);
  unsure(workday(-5), 12, 30, 'Contract', 'Unattributed', 2, 22);
  unsure(workday(-4), 16.5, 25, 'Phone call with a new client', 'Unattributed', 2, 31);
  const both = workday(-8);
  meet(both, 15, 90, 'Colours for the website and the app', 'Website relaunch', 4);
  const splits = [mongo({ meetingId: meetings.at(-1).id, parts: [{ aiProject: 'Website relaunch', pct: 60 }, { aiProject: 'Booking app', pct: 40 }] })];

  // Budgets that this month's meetings fill to different degrees, whatever the date is.
  const { monthStart, monthEnd, monthTag } = currentBudgetMonth(now);
  const used = hoursByProject(meetings.filter((m) => m.start_time >= monthStart && m.start_time < monthEnd), new Map(splits.map((s) => [s.meetingId, s.parts])));
  const budgets = PROJECTS.filter((p) => p.fill).map(({ name, fill }) => mongo({ project: name, monthlyCap: Math.max(5, Math.round((used[name] || 0) / fill)) }));
  const projects = PROJECTS.map(({ fill: _, ...p }) => mongo({ status: 'Active', budget: 0, ...p }));
  const share = (name) => { const cap = budgets.find((b) => b.project === name).monthlyCap; return { cap, hours: used[name] || 0, pct: Math.floor(((used[name] || 0) / cap) * 100) }; };
  const alert = (type, title, description, day, resolved = false) => table({ type, title, description, resolved, created_at: iso(now.getTime() - day * DAY) });
  const alerts = [
    ...[['Booking app', 1], ['Website relaunch', 3]].map(([name, day]) => ({ name, day, ...share(name) })).filter((a) => a.pct >= 80).map(({ name, day, cap, hours, pct }) => alert(
      pct >= 100 ? 'budget_exceeded' : 'budget_warning', `Time budget ${pct >= 100 ? '100%' : '80%'}: ${name} (${monthTag})`,
      `Meetings for ${name} have used ${hours} person-hours this month (${pct}% of the ${cap}-hour budget).`, day)),
    alert('info', 'Five meetings need a project', 'The suggestion was not sure enough. Look at them in the attribution queue.', 2),
    alert('info', 'The form “Developer application” has ended', 'It got its last answer two weeks ago.', 12, true),
  ];

  // Applicants, and how each of them got where they are.
  const moves = [];
  const candidates = PEOPLE.map(([name, status, days]) => {
    const came = now.getTime() - days * DAY - between(1, 9) * HOUR;
    const closed = LEFT_AFTER[name];
    const path = [...STEPS.slice(1, STEPS.indexOf(closed || status) + 1), ...(closed ? [status] : [])];
    const row = table({ name, email: address(name), normalized_email: address(name), status, created_at: iso(came), updated_at: iso(came) });
    path.forEach((step, i) => {
      const moved = came + ((now.getTime() - came) * (i + 1)) / (path.length + 1.5);
      moves.push(mongo({ action: 'candidate.status_updated', entity: 'candidate', entityId: row.id, meta: { status: step }, createdAt: new Date(moved) }));
      row.updated_at = iso(moved);
    });
    return row;
  });
  const person = (name) => candidates.find((c) => c.name === name);
  const note = (name, text, day) => mongo({ candidateId: person(name).id, text, createdAt: new Date(now.getTime() - day * DAY) });
  const notes = [
    note('Ravi Menon', 'Strong portfolio. Asked for four days a week, which is fine.', 6), note('Hannah Cohen', 'Offer sent. Wants to answer by Friday.', 2),
    note('Mateo Rossi', 'Built the booking system of a sports club on his own.', 8), note('Yuki Sato', 'Speaks English and Japanese. Can start in March.', 5),
    note('Ines Moreau', 'Call back on Tuesday, the line was bad.', 3), note('Lucas Weber', 'Friendly, but looks for a job without programming.', 14),
  ];
  const interview = (name, role, interviewer, day, hour, more) => mongo({
    candidateId: person(name).id, candidateName: name, candidateEmail: address(name), role, interviewer, scheduledAt: new Date(at(workday(day), hour)), durationMinutes: 45,
    meetingUrl: 'https://meet.google.com/', // no call belongs to an example
    provider: 'google_meet', ...more,
  });
  const interviews = [
    interview('Mateo Rossi', 'Developer', 'Tomás Herrera', 1, 10), interview('Yuki Sato', 'Design intern', 'Aiko Tanaka', 1, 14.5), interview('Clara Novak', 'Developer', 'Lena Vogt', 3, 11),
    interview('Omar Haddad', 'Design intern', 'Maya Lindqvist', 6, 13.5), interview('Ravi Menon', 'Developer', 'Tomás Herrera', -10, 10, { status: 'completed', rating: 5, notes: 'Knew every part of the system he showed.' }),
    interview('Hannah Cohen', 'Design intern', 'Aiko Tanaka', -9, 15, { status: 'completed', rating: 4, notes: 'Good questions about our work. Little experience with large teams.' }),
    interview('Lucas Weber', 'Developer', 'Noah Kim', -14, 11, { status: 'completed', rating: 2, notes: 'Would rather do support than programming.' }),
    interview('Zoe Martin', 'Design intern', 'Maya Lindqvist', -12, 14, { status: 'cancelled', notes: 'Found another job.' }), interview('Amara Diallo', 'Developer', 'Lena Vogt', -28, 10, { status: 'completed', rating: 5, notes: 'Hire.' }),
  ];

  // Forms in every state, with answers.
  const form = (title, template_type, asks, status, created, more) => table({
    draft_id: `example-${randomUUID()}`, title, template_type, status, config: { toggles: Object.fromEntries(asks.map((id) => [id, true])) },
    created_at: iso(now.getTime() - created * DAY), updated_at: iso(now.getTime() - created * DAY), expires_at: null, goes_live_at: null, ...more,
  });
  const intern = form('Design internship', 'student', ['fullName', 'collegeEmail', 'portfolio', 'techSkills', 'softSkills', 'keyStrengths'], 'active', 24, { expires_at: iso(at(21, 18)) });
  const developer = form('Developer application', 'student', ['fullName', 'collegeEmail', 'projects', 'techSkills', 'actionItems'], 'expired', 45, { expires_at: iso(at(-12, 18)) });
  const review = form('Half-year review', 'employee', ['fullName', 'jobTitle', 'department', 'jobKnowledge', 'qualityWork', 'accomplishments', 'smartGoals'], 'active', 12, { expires_at: iso(at(10, 18)) });
  const forms = [intern, developer, review,
    form('Spring interns', 'student', ['fullName', 'collegeEmail', 'portfolio'], 'scheduled', 3, { goes_live_at: iso(at(6, 9)), expires_at: iso(at(40, 18)) }),
    form('New project team', 'team', ['teamTitle', 'teamLead', 'teamMembers', 'department', 'teamObjective'], 'draft', 1),
  ];
  const answer = (to, submitted_data, time, candidate_id = null) => table({ submission_id: `example-${randomUUID()}`, draft_id: to.draft_id, title: to.title, submitted_data, submitted_at: iso(time), candidate_id });
  const rating = () => String(between(3, 5));
  const submissions = [
    ...candidates.filter((c) => new Date(c.created_at) > new Date(intern.created_at)).map((c) => answer(intern, {
      fullName: c.name, collegeEmail: c.email, portfolio: `https://example.com/${c.email.split('@')[0]}`, techSkills: rating(), softSkills: rating(), keyStrengths: pick(STRENGTHS),
    }, new Date(c.created_at).getTime(), c.id)),
    ...candidates.filter((c) => new Date(c.created_at) <= new Date(intern.created_at)).map((c) => answer(developer, {
      fullName: c.name, collegeEmail: c.email, projects: `https://example.com/${c.email.split('@')[0]}/projects`, techSkills: rating(), actionItems: pick(['Learn to test my own work.', 'Work in a larger team.', 'Finish my final project.']),
    }, new Date(c.created_at).getTime(), c.id)),
    ...team.slice(0, 6).map((t, i) => answer(review, {
      fullName: t.name, jobTitle: t.role, department: t.dept, jobKnowledge: rating(), qualityWork: rating(),
      accomplishments: pick(['Brought the museum project back on time.', 'Halved the time a release takes.', 'Trained two new people.']), smartGoals: pick(['Lead one project alone by the summer.', 'Fewer meetings, better notes.', 'Learn how to interview people.']),
    }, now.getTime() - (i + 1) * 1.6 * DAY)),
  ];

  // Emails. `example` keeps the scheduler away from them: they are never sent (emailCampaignFlow.js).
  const draft = (subject, bodyHtml, day) => mongo({ subject, bodyHtml, createdAt: new Date(now.getTime() - (day + 1) * DAY), updatedAt: new Date(now.getTime() - day * DAY) });
  const invite = draft('Your interview for {{role}}', '<p>Dear {{name}},</p><p>thank you for your application. We would like to meet you and talk about the job as a {{role}}.</p><p>Which day next week suits you?</p><p>Kind regards<br>Priya</p>', 9);
  const thanks = draft('Thank you for applying, {{name}}', '<p>Dear {{name}},</p><p>we got your application and read every one of them. You hear from us within five working days.</p><p>Kind regards<br>Priya</p>', 16);
  const news = draft('The spring internship opens soon', '<p>Dear {{name}},</p><p>our next internship starts in the spring. You can apply from Monday.</p><p>Kind regards<br>Priya</p>', 1);
  const to = (c, status, time, more) => ({ _id: new Types.ObjectId(), email: c.email, name: c.name, variables: { name: c.name, role: 'developer' }, status, sentAt: status === 'sent' ? new Date(time) : null, ...more });
  const campaign = (name, message, status, time, recipients, more) => {
    const count = (state) => recipients.filter((r) => r.status === state).length;
    return mongo({
      example: true, name, draftId: message._id, status, recipients, snapshot: { subject: message.subject, bodyHtml: message.bodyHtml, senderEmail: 'hiring@example.com' },
      scheduledAt: new Date(time), sentCount: count('sent'), failedCount: count('failed'), suppressedCount: count('suppressed'), createdAt: new Date(Math.min(time, now.getTime() - HOUR)), ...more,
    });
  };
  const thanked = at(workday(-15), 10);
  const invited = at(workday(-8), 11);
  const campaigns = [
    campaign('Thank you for applying', thanks, 'sent', thanked, candidates.slice(0, 14).map((c) => to(c, 'sent', thanked)), { startedAt: new Date(thanked), sentAt: new Date(thanked + 60_000) }),
    campaign('Invitations to an interview', invite, 'partial', invited, candidates.slice(3, 11).map((c, i) => to(c, ['failed', 'suppressed'][i - 6] || 'sent', invited, i === 6 && { error: 'The mailbox is full.' })), { startedAt: new Date(invited), sentAt: new Date(invited + 60_000) }),
    campaign('Spring internship', news, 'scheduled', at(workday(21), 9), candidates.slice(9, 24).map((c) => to(c, 'pending'))),
  ];
  const sendLog = campaigns.slice(0, 2).map((c) => table({
    campaign_id: String(c._id), draft_id: String(c.draftId), draft_title: c.snapshot.subject, sender_email: c.snapshot.senderEmail,
    recipient_count: c.recipients.length, sent_count: c.sentCount, failed_count: c.failedCount, status: c.status, sent_at: c.sentAt.toISOString(),
  }));
  const suppressions = [['Daniel Osei', 'unsubscribed', 7], ['Zoe Martin', 'manual', 12]].map(([name, reason, day]) => mongo({ email: address(name), reason, createdAt: new Date(now.getTime() - day * DAY) }));

  const lines = [['Name', 'Email', 'Role', 'Status', 'Applied'], ...candidates.map((c) => [c.name, c.email, random() < 0.5 ? 'Developer' : 'Design intern', c.status, c.created_at.slice(0, 10)])];
  const spreadsheets = [mongo({
    name: 'Applicants, spring round',
    sheets: [{ name: 'Applicants', order: 0, status: 1, row: lines.length + 50, column: 26, config: { columnlen: { 0: 150, 1: 220, 2: 120, 3: 100, 4: 100 } },
      celldata: lines.flatMap((cells, r) => cells.map((v, c) => ({ r, c, v: { v, m: v, ct: { fa: '@', t: 's' }, ...(r === 0 && { bl: 1 }) } }))) }],
  })];
  const documents = DOCUMENTS.map(([file_name, content], i) => {
    const document_id = `kb_${randomUUID().slice(0, 12)}`;
    return mongo({ document_id, source_type: 'file', file_name, tags: extractTags(content), total_chunks: 1, chunks: [{ chunk_id: `${document_id}_chunk_0`, content, tokens_count: estimateTokens(content) }], created_at: new Date(now.getTime() - (i * 4 + 2) * DAY) });
  });
  // Paused, or it would be sent to the person every week.
  const reports = [mongo({ name: 'Answers of the week', frequency: 'weekly', scope: 'overview', format: 'pdf', recipientEmails: [email].filter(Boolean), status: 'paused' })];

  return {
    tables: { meetings, alerts, candidates, form_drafts: forms, form_submissions: submissions, email_send_log: sendLog },
    collections: {
      Project: projects, ProjectBudget: budgets, TeamMember: team.map(mongo), MeetingSplit: splits, AuditLog: moves, CandidateNote: notes, Interview: interviews,
      EmailDraft: [invite, thanks, news], EmailCampaign: campaigns, EmailSuppression: suppressions, Spreadsheet: spreadsheets, KnowledgeDocument: documents, AnalyticsReport: reports,
    },
    departments: [...new Set(team.map((t) => t.dept))],
  };
}

module.exports = { exampleRecords };
