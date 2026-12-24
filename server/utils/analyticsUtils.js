const TemplateData = require('../models/TemplateData');
const TemplateSubmission = require('../models/TemplateSubmission');
const { publicFields } = require('./publicFormFields');

// Input fields of a template with their type and label. Old forms store only
// switches, some for fields that the form no longer knows; those have just an id.
function inputFields(t) {
  const config = t.config || {};
  const known = publicFields(t.templateType, config);
  if (Array.isArray(config.blocks) || (Array.isArray(config.fields) && config.fields.length)) {
    return known.filter(f => !f.hidden && !['heading', 'divider', 'paragraph'].includes(f.type));
  }
  const toggles = config.toggles || {};
  return Object.keys(toggles).filter(k => toggles[k]).map(id => known.find(f => f.id === id) || { id });
}

/** Ratings and choices can be counted; for other questions only who answered. */
function countAnswers(field, values) {
  const numbers = values.map(Number);
  // Without a type, only whole numbers from 1 to 5 look like a rating. A phone number or a year is none.
  const isRating = field.type === 'rating' || (!field.type && numbers.length > 0 && numbers.every(n => Number.isInteger(n) && n >= 1 && n <= 5));
  if (isRating) {
    const given = numbers.filter(n => n >= 1);
    if (!given.length) return {};
    const best = Number(field.maxRating) || 5;
    return {
      avg: Math.round((given.reduce((a, b) => a + b, 0) / given.length) * 10) / 10,
      min: Math.min(...given),
      max: Math.max(...given),
      outOf: best,
      distribution: Object.fromEntries(Array.from({ length: best }, (_, i) => [i + 1, given.filter(n => n === i + 1).length])),
    };
  }
  if (!['radio', 'dropdown', 'checkbox'].includes(field.type)) return {};
  const options = field.type === 'checkbox' ? [{ value: 'true', label: 'Yes' }, { value: 'false', label: 'No' }]
    : (field.options || []).map(o => (typeof o === 'string' ? { value: o, label: o } : { value: o.value, label: o.label || o.value }));
  const given = values.flatMap(v => (Array.isArray(v) ? v : [v])).map(String);
  // Answers to an option that was removed since still count.
  const gone = [...new Set(given)].filter(v => !options.some(o => String(o.value) === v)).map(v => ({ value: v, label: v }));
  return { choices: [...options, ...gone].map(({ value, label }) => ({ label, count: given.filter(v => v === String(value)).length })) };
}

// The Mongo copy isn't updated when a link passes its expiry, so an
// 'active' template whose expiresAt is in the past counts as expired.
function effectiveStatus(t) {
  if (t.status === 'active' && t.expiresAt && new Date(t.expiresAt) <= new Date()) return 'expired';
  return t.status;
}

/**
 * Get overview KPIs across all user templates.
 * Returns: totalTemplates, activeLinks, totalSubmissions, avgFieldsPerTemplate
 */
async function getOverviewStats(ownerUid) {
  const templates = await TemplateData.find({ ownerUid }).lean();
  const totalTemplates = templates.length;
  const activeLinks = templates.filter(t => effectiveStatus(t) === 'active').length;

  const submissionCounts = await TemplateSubmission.aggregate([
    { $match: { ownerUid } },
    { $group: { _id: '$draftId', count: { $sum: 1 } } },
  ]);
  const totalSubmissions = submissionCounts.reduce((sum, s) => sum + s.count, 0);

  const fieldCounts = templates.map(t => inputFields(t).length);
  const avgFieldsPerTemplate = fieldCounts.length > 0
    ? Math.round((fieldCounts.reduce((a, b) => a + b, 0) / fieldCounts.length))
    : 0;

  return {
    totalTemplates,
    activeLinks,
    totalSubmissions,
    avgFieldsPerTemplate,
  };
}

/**
 * List all templates with submission counts.
 */
async function getTemplatesWithStats(ownerUid) {
  const templates = await TemplateData.find({ ownerUid })
    .sort({ createdAt: -1 })
    .lean();

  const counts = await TemplateSubmission.aggregate([
    { $match: { ownerUid } },
    { $group: { _id: '$draftId', count: { $sum: 1 }, lastSubmission: { $max: '$submittedAt' } } },
  ]);
  const countMap = {};
  counts.forEach(c => { countMap[c._id] = c; });

  return templates.map(t => ({
    draftId: t.draftId,
    title: t.title,
    templateType: t.templateType,
    status: effectiveStatus(t),
    source: t.source,
    createdAt: t.createdAt,
    expiresAt: t.expiresAt,
    submissionCount: countMap[t.draftId]?.count || 0,
    lastSubmissionAt: countMap[t.draftId]?.lastSubmission || null,
  }));
}

/**
 * Get detailed analytics for a specific template.
 */
async function getTemplateDetail(ownerUid, draftId) {
  const template = await TemplateData.findOne({ ownerUid, draftId }).lean();
  if (!template) return null;

  const submissions = await TemplateSubmission.find({ draftId, ownerUid })
    .sort({ submittedAt: -1 })
    .lean();

  const fields = inputFields(template);
  const enabledFields = fields.map(f => f.id);
  const fieldLabels = Object.fromEntries(fields.filter(f => f.label).map(f => [f.id, f.label]));

  const fieldStats = {};
  fields.forEach(field => {
    const values = submissions
      .map(s => s.submittedData?.[field.id])
      .filter(v => v !== undefined && v !== null && v !== '');
    fieldStats[field.id] = {
      totalFilled: values.length,
      completionRate: submissions.length > 0 ? Math.round((values.length / submissions.length) * 100) : 0,
    };
    Object.assign(fieldStats[field.id], countAnswers(field, values));
  });

  return {
    draftId: template.draftId,
    title: template.title,
    templateType: template.templateType,
    status: effectiveStatus(template),
    config: template.config,
    createdAt: template.createdAt,
    expiresAt: template.expiresAt,
    totalSubmissions: submissions.length,
    enabledFields,
    fieldLabels,
    fieldStats,
  };
}

/**
 * Get paginated raw submissions for a template.
 */
async function getTemplateSubmissions(ownerUid, draftId, page = 1, limit = 20) {
  const skip = (page - 1) * limit;
  const [submissions, total] = await Promise.all([
    TemplateSubmission.find({ draftId, ownerUid })
      .sort({ submittedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    TemplateSubmission.countDocuments({ draftId, ownerUid }),
  ]);
  return {
    submissions,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

const isTimeZone = (name) => { try { return Boolean(name && new Intl.DateTimeFormat('en', { timeZone: name })); } catch { return false; } };

/** Answers per day for the last `days` days, today included, in the person's own time zone. */
async function getSubmissionTrends(ownerUid, days = 30, timeZone = 'UTC', now = new Date()) {
  const zone = isTimeZone(timeZone) ? timeZone : 'UTC';
  const today = new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(now)}T00:00:00Z`);
  const counts = await TemplateSubmission.aggregate([
    { $match: { ownerUid, submittedAt: { $gte: new Date(now.getTime() - (days + 1) * 86_400_000) } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$submittedAt', timezone: zone } }, count: { $sum: 1 } } },
  ]);
  const countOf = new Map(counts.map(c => [c._id, c.count]));
  return Array.from({ length: days }, (_, i) => {
    const date = new Date(today.getTime() - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    return { date, count: countOf.get(date) || 0 };
  });
}

/**
 * Get template type distribution for donut chart.
 */
async function getTemplateTypeDistribution(ownerUid) {
  const distribution = await TemplateData.aggregate([
    { $match: { ownerUid } },
    { $group: { _id: '$templateType', count: { $sum: 1 } } },
  ]);
  return distribution.map(d => ({
    type: d._id || 'unknown',
    count: d.count,
  }));
}

module.exports = {
  getOverviewStats,
  getTemplatesWithStats,
  getTemplateDetail,
  getTemplateSubmissions,
  getSubmissionTrends,
  getTemplateTypeDistribution,
};
