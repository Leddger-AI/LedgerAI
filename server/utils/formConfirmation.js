// The email to somebody who has just answered a form, if its owner switched that on.
// Anyone can type any address into a public form. So the email says only that answers
// arrived, never what was typed, and one address gets few of them.
const EmailSuppression = require('../models/EmailSuppression');
const { escapeHtml } = require('./emailService');
const { isValidEmail } = require('./emailTemplate');
const { publicFields } = require('./publicFormFields');

const A_DAY = 3;
const sent = new Map(); // address → how many today
setInterval(() => sent.clear(), 24 * 60 * 60_000).unref();

/** The address somebody gave in the first email question they answered, or null. */
function addressIn(draft, answers) {
  const field = publicFields(draft.template_type, draft.config || {}).find((f) => ['email', 'compoundEmail'].includes(f.type) && answers[f.id]);
  const address = field && String(answers[field.id]).trim().toLowerCase();
  return address && isValidEmail(address) ? address : null;
}

/** Sends it from the owner's own address. Answers whether it was sent. */
async function confirmAnswers(draft, answers, account, transporter) {
  if (draft.config?.confirmAnswers !== true) return false;
  const address = addressIn(draft, answers);
  if (!address || (sent.get(address) || 0) >= A_DAY) return false;
  if (await EmailSuppression.exists({ ownerUid: draft.user_id, email: address })) return false;
  sent.set(address, (sent.get(address) || 0) + 1);
  const title = escapeHtml(draft.title);
  await transporter.sendMail({
    from: account.email,
    to: address,
    subject: `We have your answers: ${draft.title}`,
    html: `<p>Hello,</p><p>Your answers to <strong>${title}</strong> have arrived. You do not need to do anything else.</p><p>If you did not fill in this form, somebody typed your address by mistake, and you can ignore this email.</p>`,
  });
  return true;
}

module.exports = { confirmAnswers };
