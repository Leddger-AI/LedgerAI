const supabase = require('../supabaseClient');
const ProjectBudget = require('../models/ProjectBudget');
const { currentBudgetMonth } = require('./meetingCost');
const { splitsByMeeting, hoursByProject } = require('./meetingSplits');

/** Best effort: the alert itself is already saved. */
async function sendAlertEmail(ownerUid, to, title, text) {
  try {
    const EmailAccount = require('../models/EmailAccount');
    const { resolveEmailAccount, buildTransporterFromAccount } = require('./emailAccount');
    const account = await resolveEmailAccount(EmailAccount, ownerUid, null);
    if (!account) return;
    const transporter = await buildTransporterFromAccount(account);
    await transporter.sendMail({ from: account.email, to, subject: `[LedgerAI] ${title}`, text });
  } catch { /* the alert is in the app */ }
}

/**
 * Checks whether current-month meeting time (person-hours) for `project` has
 * crossed 80% (warning) or 100% (exceeded) of its monthly hour budget
 * (stored as `monthlyCap`, in hours). Inserts a deduplicated
 * alert in Supabase `alerts` and optionally dispatches an email notification.
 */
async function checkBudgetAlerts(ownerUid, project, userEmail = null) {
  if (!ownerUid || !project || !supabase) return { triggered: false };

  try {
    const budget = await ProjectBudget.findOne({ ownerUid, project }).lean();
    if (!budget || !budget.monthlyCap || budget.monthlyCap <= 0) {
      return { triggered: false };
    }

    const { monthStart, monthEnd, monthTag } = currentBudgetMonth();
    const { data: meetings, error } = await supabase
      .from('meetings')
      .select('id,duration_minutes,attendees,ai_project')
      .eq('user_id', ownerUid)
      .gte('start_time', monthStart)
      .lt('start_time', monthEnd);

    if (error) return { triggered: false };

    // All projects are read: a split meeting is stored under its largest part.
    const usedHours = hoursByProject(meetings, await splitsByMeeting(ownerUid))[project] || 0;
    // Floor, so 99.7% never reports (or alerts) as 100%
    const pct = Math.floor((usedHours / budget.monthlyCap) * 100);

    if (pct < 80) return { triggered: false, usedHours, pct };

    const level = pct >= 100 ? '100%' : '80%';
    const alertTitle = `Time budget ${level}: ${project} (${monthTag})`;

    const { data: existing } = await supabase
      .from('alerts')
      .select('id')
      .eq('user_id', ownerUid)
      .eq('title', alertTitle)
      .limit(1);

    if (existing && existing.length > 0) {
      return { triggered: false, duplicate: true, usedHours, pct };
    }

    const description = `Meetings for ${project} have used ${usedHours} person-hours this month (${pct}% of the ${budget.monthlyCap}-hour budget).`;
    await supabase.from('alerts').insert({
      user_id: ownerUid,
      type: pct >= 100 ? 'budget_exceeded' : 'budget_warning',
      title: alertTitle,
      description,
      resolved: false,
    });

    // Not waited for: a slow mail server must not hold up saving a meeting.
    if (userEmail) sendAlertEmail(ownerUid, userEmail, alertTitle, description);

    return { triggered: true, level, usedHours, pct };
  } catch {
    return { triggered: false };
  }
}

module.exports = { checkBudgetAlerts };
