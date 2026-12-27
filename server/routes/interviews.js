// Video interviews: the Google Meet connection, booking, the call itself and its transcript.
const express = require('express');
const { isValidObjectId } = require('mongoose');
const verifyToken = require('../middleware/auth');
const supabase = require('../supabaseClient');
const EmailAccount = require('../models/EmailAccount');
const Interview = require('../models/Interview');
const InterviewTranscript = require('../models/InterviewTranscript');
const MeetConnection = require('../models/MeetConnection');
const { logAudit } = require('../utils/audit');
const { buildTransporterFromAccount, resolveEmailAccount } = require('../utils/emailAccount');
const { escapeHtml } = require('../utils/emailService');
const { isValidEmail } = require('../utils/emailTemplate');
const { isConfigured, isStateFor } = require('../utils/googleCalendar');
const { callsOf, connectMeet, createRoom, disconnectMeet, endCall, meetUrl } = require('../utils/googleMeet');
const { buildInterviewIcs } = require('../utils/icsInvite');
const ownsCandidate = require('../utils/ownsCandidate');
const { InvalidRequest, route } = require('../utils/route');

const router = express.Router();

// ---- The connection ----

router.get('/google-meet/status', verifyToken, route('Failed to check Google Meet', async (req, res) => {
  const connection = await MeetConnection.findOne({ ownerUid: req.user.uid }).lean();
  res.json({ available: isConfigured(), connected: Boolean(connection), ...(connection && { email: connection.googleEmail, needsReconnect: connection.needsReconnect }) });
}));

router.get('/google-meet/auth', verifyToken, route('Failed to open Google', async (req, res) => {
  if (!isConfigured()) throw new InvalidRequest('Google Meet is not set up on this server yet', 503);
  res.json({ authUrl: meetUrl(req.user.uid) });
}));

// Google sends the browser to /google-calendar/callback first; see routes/googleCalendar.js.
router.post('/google-meet/connect', verifyToken, route('Google Meet could not be connected. Please try again.', async (req, res) => {
  const { code, state } = req.body || {};
  if (typeof code !== 'string' || !code || !isStateFor(state, req.user.uid, 'meet')) throw new InvalidRequest('This connection request has expired. Please try again.');
  if (!await connectMeet(req.user.uid, code)) throw new InvalidRequest('Tick the Google Meet box on Google\'s page so meetings can be made, then try again.');
  logAudit(req.user.uid, 'meet.connected', 'google_meet', null, null);
  res.json({ connected: true });
}));

router.delete('/google-meet', verifyToken, route('Failed to disconnect Google Meet', async (req, res) => {
  await disconnectMeet(req.user.uid);
  logAudit(req.user.uid, 'meet.disconnected', 'google_meet', null, null);
  res.json({ connected: false });
}));

// ---- Booking ----

/** "Thursday, 24 December 2026 at 15:30 GMT+5:30" in the recruiter's time zone, or in UTC. */
const interviewTime = (date, timeZone) => {
  const format = (zone) => new Intl.DateTimeFormat('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short', timeZone: zone,
  }).format(date);
  try { return format(timeZone || 'UTC'); } catch { return format('UTC'); }
};

const calendarFile = (interview, organizerEmail, cancelled = false) => buildInterviewIcs({
  uid: `interview-${interview._id}@ledgerai`,
  cancelled,
  title: `Interview: ${interview.candidateName} (${interview.role})`,
  description: `Join the video call: ${interview.meetingUrl}\nInterviewer: ${interview.interviewer}`,
  location: interview.meetingUrl,
  startDate: interview.scheduledAt,
  durationMinutes: interview.durationMinutes,
  organizerEmail,
  attendeeEmail: interview.candidateEmail,
  attendeeName: interview.candidateName,
});

/** Sends an email about an interview from the recruiter's own address. Answers null, or why it was not sent. */
async function tell(req, interview, { subject, html, cancelled }) {
  if (!isValidEmail(interview.candidateEmail || '')) return 'no_email';
  try {
    const account = await resolveEmailAccount(EmailAccount, req.user.uid, null);
    if (!account) return 'no_account';
    const transporter = await buildTransporterFromAccount(account);
    await transporter.sendMail({
      from: account.email,
      to: interview.candidateEmail,
      subject,
      html,
      attachments: [{ filename: cancelled ? 'cancelled.ics' : 'invite.ics', content: calendarFile(interview, account.email, cancelled), contentType: 'text/calendar' }],
    });
    return null;
  } catch (error) {
    console.warn('Interview email not sent:', error.message);
    return 'failed';
  }
}

const invitation = (interview, timeZone) => {
  const [name, role, when, url] = [interview.candidateName, interview.role, interviewTime(interview.scheduledAt, timeZone), interview.meetingUrl].map(escapeHtml);
  return {
    subject: `Interview Invitation: ${interview.role}`,
    html: `<p>Hi ${name},</p><p>Your interview for <strong>${role}</strong> is scheduled for <strong>${when}</strong>, for ${interview.durationMinutes} minutes.</p>`
      + `<p>Join the video call${interview.provider === 'google_meet' ? ' on Google Meet' : ''}: <a href="${url}">${url}</a></p>`
      + (interview.mayRecord ? '<p>The interview may be recorded and written down, so that we can look back at what was said. If you do not want that, reply to this email and it will not be recorded.</p>' : ''),
  };
};

const cancellation = (interview, timeZone) => {
  const [name, role, when] = [interview.candidateName, interview.role, interviewTime(interview.scheduledAt, timeZone)].map(escapeHtml);
  return {
    cancelled: true,
    subject: `Interview cancelled: ${interview.role}`,
    html: `<p>Hi ${name},</p><p>Your interview for <strong>${role}</strong> on <strong>${when}</strong> has been cancelled. The link from the invitation is no longer needed.</p><p>If you have questions, reply to this email.</p>`,
  };
};

/** The recruiter's own link, if one was given: { url, provider }. */
function ownRoom(given) {
  if (!given) return null;
  let url;
  try { url = new URL(String(given).trim()); } catch { /* answered below */ }
  if (!url || url.protocol !== 'https:' || url.href.length > 500) throw new InvalidRequest('The meeting link must be a full address that starts with https://');
  return { url: url.href, provider: url.hostname === 'meet.google.com' ? 'google_meet' : 'custom', space: null };
}

router.get('/interviews', verifyToken, route('Failed to list interviews', async (req, res) => {
  res.json({ interviews: await Interview.find({ ownerUid: req.user.uid }).sort({ scheduledAt: 1 }).lean() });
}));

router.post('/interviews', verifyToken, route('Failed to schedule interview', async (req, res) => {
  const { candidateId, candidateName, candidateEmail, role, interviewer, scheduledAt, durationMinutes, sendInvite, timeZone, meetingUrl, mayRecord } = req.body || {};
  if (!candidateName || !scheduledAt) throw new InvalidRequest('candidateName and scheduledAt are required');
  const start = new Date(scheduledAt);
  if (Number.isNaN(start.getTime())) throw new InvalidRequest('Invalid scheduledAt date');
  const minutes = Number(durationMinutes ?? 45);
  if (!Number.isInteger(minutes) || minutes < 15 || minutes > 480) throw new InvalidRequest('An interview is 15 to 480 minutes long.');
  const candidate = candidateId ? await ownsCandidate(req.user.uid, candidateId) : null;
  if (candidateId && !candidate) throw new InvalidRequest('Candidate not found', 404);

  const room = ownRoom(meetingUrl) || { provider: 'google_meet', ...await createRoom(req.user.uid) };
  const interview = await Interview.create({
    ownerUid: req.user.uid,
    candidateId: candidateId || null,
    candidateName: String(candidateName).trim(),
    candidateEmail: String(candidateEmail || '').trim(),
    role: String(role || 'Candidate Interview').trim(),
    interviewer: String(interviewer || req.user.email || 'Hiring Manager').trim(),
    scheduledAt: start,
    durationMinutes: minutes,
    meetingUrl: room.url,
    provider: room.provider,
    meetSpace: room.space,
    mayRecord: mayRecord === true,
  });

  // Why there is no invitation, so the page can say what to do about it.
  const inviteProblem = sendInvite ? await tell(req, interview, invitation(interview, timeZone)) : null;
  const inviteSent = Boolean(sendInvite) && !inviteProblem;
  if (inviteSent) { interview.inviteSent = true; await interview.save(); }

  // Booking is the step from screening to interview.
  let candidateStatus = candidate?.status;
  if (['new', 'screening'].includes(candidateStatus)) {
    const { error } = await supabase.from('candidates').update({ status: 'interview', updated_at: new Date().toISOString() })
      .eq('id', candidate.id).eq('user_id', req.user.uid);
    if (error) console.warn('Candidate status not updated:', error.message);
    else candidateStatus = 'interview';
  }
  res.status(201).json({ interview, inviteSent, inviteProblem, candidateStatus });
}));

/** The interview in the address, if it belongs to this person. */
async function own(req) {
  if (!isValidObjectId(req.params.id)) throw new InvalidRequest('Invalid interview id');
  const interview = await Interview.findOne({ _id: req.params.id, ownerUid: req.user.uid });
  if (!interview) throw new InvalidRequest('Interview not found', 404);
  return interview;
}

// `tellThem` emails the candidate that the interview is cancelled.
router.patch('/interviews/:id', verifyToken, route('Failed to update interview', async (req, res) => {
  const { status, rating, notes, tellThem, timeZone } = req.body || {};
  if (status !== undefined && !['scheduled', 'completed', 'cancelled'].includes(status)) throw new InvalidRequest('status must be scheduled, completed or cancelled');
  if (rating !== undefined && rating !== null && !(Number.isInteger(rating) && rating >= 1 && rating <= 5)) throw new InvalidRequest('A rating is a whole number from 1 to 5.');
  if (notes !== undefined && (typeof notes !== 'string' || notes.length > 10_000)) throw new InvalidRequest('Notes can have up to 10,000 characters.');
  const interview = await own(req);
  const wasPlanned = interview.status === 'scheduled';
  Object.entries({ status, rating, notes }).forEach(([key, value]) => { if (value !== undefined) interview[key] = value; });
  await interview.save();
  if (!tellThem || status !== 'cancelled' || !wasPlanned) return res.json({ interview });
  const problem = await tell(req, interview, cancellation(interview, timeZone));
  return res.json({ interview, told: !problem, tellProblem: problem });
}));

router.get('/interviews/:id/ics', verifyToken, route('Failed to generate .ics file', async (req, res) => {
  const interview = await own(req);
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="interview-${interview._id}.ics"`);
  res.send(calendarFile(interview, req.user.email));
}));

// ---- The call ----

const roomOf = (interview) => {
  if (!interview.meetSpace) throw new InvalidRequest('This works only for Google Meet calls that LedgerAI made.', 409);
  return interview.meetSpace;
};

router.get('/interviews/:id/calls', verifyToken, route('Google Meet did not answer. Try again in a moment.', async (req, res) => {
  res.json({ calls: await callsOf(req.user.uid, roomOf(await own(req))) });
}));

router.post('/interviews/:id/end-call', verifyToken, route('The call could not be ended. Try again.', async (req, res) => {
  const interview = await own(req);
  const ended = await endCall(req.user.uid, roomOf(interview));
  if (ended) logAudit(req.user.uid, 'interview.call_ended', 'interview', interview._id, null);
  res.json({ ended });
}));

// ---- What was said ----

const words = (value, longest) => (typeof value === 'string' ? value.trim().slice(0, longest) : '');

router.get('/interviews/:id/transcript', verifyToken, route('The transcript could not be loaded.', async (req, res) => {
  const interview = await own(req);
  const transcript = await InterviewTranscript.findOne({ interviewId: String(interview._id), ownerUid: req.user.uid }).select('lines seconds fileName recordedAt -_id').lean();
  if (!transcript) throw new InvalidRequest('This interview has no transcript.', 404);
  res.json({ transcript });
}));

/** Saves what the recorder wrote down. A second recording of the same interview is added below the first. */
router.post('/interviews/:id/transcript', verifyToken, route('The transcript could not be saved.', async (req, res) => {
  const { lines, seconds, fileName, recordedAt } = req.body || {};
  const start = new Date(recordedAt);
  const length = Number(seconds);
  if (!Array.isArray(lines) || lines.length > 10_000 || Number.isNaN(start.getTime()) || !(length >= 0 && length < 86_400)) throw new InvalidRequest('This is not a transcript.');
  const interview = await own(req);
  const interviewId = String(interview._id);
  const said = lines.map((l) => ({ at: Math.max(0, Number(l?.at) || 0), who: l?.who === 'you' ? 'you' : 'them', text: words(l?.text, 5000) })).filter((l) => l.text);
  const before = await InterviewTranscript.findOne({ interviewId, ownerUid: req.user.uid }).lean();
  if (before?.parts.some((part) => +part === +start)) return res.json({ interview }); // sent twice
  // Never before the end of the first part, even if a clock was changed in between.
  const later = before ? Math.max(before.seconds, Math.round((start - before.recordedAt) / 1000)) : 0;
  const all = [...(before?.lines || []), ...said.map((l) => ({ ...l, at: l.at + later }))];
  if (all.length > 20_000) throw new InvalidRequest('This interview has too many recordings.', 413);
  await InterviewTranscript.findOneAndUpdate({ interviewId, ownerUid: req.user.uid }, {
    $set: { lines: all, seconds: later + length, fileName: words(fileName, 200), ...(!before && { recordedAt: start }) },
    $push: { parts: start },
  }, { upsert: true });
  interview.transcriptAt = new Date();
  await interview.save();
  logAudit(req.user.uid, 'interview.transcript_saved', 'interview', interviewId, null);
  return res.status(201).json({ interview });
}));

router.delete('/interviews/:id/transcript', verifyToken, route('The transcript could not be deleted.', async (req, res) => {
  const interview = await own(req);
  await InterviewTranscript.deleteOne({ interviewId: String(interview._id), ownerUid: req.user.uid });
  interview.transcriptAt = null;
  await interview.save();
  res.json({ interview });
}));

module.exports = router;
