// Analytics counts in MongoDB; Supabase has the forms and answers themselves.
// Answers are copied when they arrive. This adds any that did not make it.
const supabase = require('../supabaseClient');
const TemplateData = require('../models/TemplateData');
const TemplateSubmission = require('../models/TemplateSubmission');
const allRows = require('./allRows');

const PART = 200;

async function mirrorForms(ownerUid) {
  const [drafts, answers, copied] = await Promise.all([
    allRows(() => supabase.from('form_drafts').select('*').eq('user_id', ownerUid).order('draft_id')),
    allRows(() => supabase.from('form_submissions').select('submission_id').eq('user_id', ownerUid).order('submission_id')),
    TemplateSubmission.distinct('submissionId', { ownerUid }),
  ]);
  if (drafts.length) {
    await TemplateData.bulkWrite(drafts.map((draft) => ({
      updateOne: {
        filter: { draftId: draft.draft_id },
        update: {
          $set: {
            ownerUid, title: draft.title, templateType: draft.template_type || 'unknown', config: draft.config,
            status: draft.status || 'draft', expiresAt: draft.expires_at, createdAt: draft.created_at,
          },
          $setOnInsert: { source: 'created' },
        },
        upsert: true,
      },
    })));
  }
  const have = new Set(copied);
  const missing = answers.map((a) => a.submission_id).filter((id) => !have.has(id));
  let submissionsSynced = 0;
  for (let from = 0; from < missing.length; from += PART) {
    const { data, error } = await supabase.from('form_submissions').select('*').eq('user_id', ownerUid).in('submission_id', missing.slice(from, from + PART));
    if (error) throw error;
    // Upserts, so two open pages do not add an answer twice.
    const { upsertedCount } = await TemplateSubmission.bulkWrite((data || []).map((sub) => ({
      updateOne: {
        filter: { submissionId: sub.submission_id },
        update: {
          $setOnInsert: {
            draftId: sub.draft_id, ownerUid, templateType: sub.template_type || 'unknown', title: sub.title,
            submittedData: sub.submitted_data, submittedAt: sub.submitted_at,
          },
        },
        upsert: true,
      },
    })));
    submissionsSynced += upsertedCount;
  }
  return { templatesSynced: drafts.length, submissionsSynced };
}

module.exports = { mirrorForms };
