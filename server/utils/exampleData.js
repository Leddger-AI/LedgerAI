// Fills an account with the examples of exampleRecords.js, and takes exactly those out again.
const supabase = require('../supabaseClient');
const ExampleData = require('../models/ExampleData');
const { exampleRecords } = require('./exampleRecords');

const model = (name) => require(`../models/${name}`);
const low = (text) => String(text).trim().toLowerCase();
const ids = (lists, key) => Object.fromEntries(Object.entries(lists).map(([name, rows]) => [name, rows.map((row) => String(row[key]))]));
const must = ({ error }) => { if (error) throw error; };
const MOST_SPREADSHEETS = 20; // as in index.js

/** Leaves out what the person already has under the same name: theirs stays as it is. */
async function withoutClashes(ownerUid, { tables, collections, departments }) {
  const own = (name, fields) => model(name).find({ ownerUid }).select(fields).lean();
  const [projects, budgets, sheets, stopped, documents, known] = await Promise.all([
    own('Project', 'code name'), own('ProjectBudget', 'project'), own('Spreadsheet', 'name'), own('EmailSuppression', 'email'), own('KnowledgeDocument', 'file_name'),
    supabase.from('candidates').select('email').eq('user_id', ownerUid).in('email', tables.candidates.map((c) => c.email)),
  ]);
  must(known);
  const free = (rows, taken, key) => { const set = new Set(taken.map((t) => low(t[key]))); return rows.filter((row) => !set.has(low(row[key]))); };
  collections.Project = free(free(collections.Project, projects, 'code'), projects, 'name');
  collections.ProjectBudget = free(collections.ProjectBudget, budgets, 'project');
  collections.Spreadsheet = sheets.length < MOST_SPREADSHEETS ? free(collections.Spreadsheet, sheets, 'name') : [];
  collections.EmailSuppression = free(collections.EmailSuppression, stopped, 'email');
  collections.KnowledgeDocument = free(collections.KnowledgeDocument, documents, 'file_name');
  const twice = new Set(known.data.map((c) => low(c.email)));
  const gone = new Set(tables.candidates.filter((c) => twice.has(c.email)).map((c) => c.id));
  tables.candidates = tables.candidates.filter((c) => !gone.has(c.id));
  tables.form_submissions.forEach((s) => { if (gone.has(s.candidate_id)) s.candidate_id = null; });
  for (const name of ['CandidateNote', 'Interview']) collections[name] = collections[name].filter((row) => !gone.has(row.candidateId));
  collections.AuditLog = collections.AuditLog.filter((row) => !gone.has(row.entityId));
  return { tables, collections, departments };
}

/** Adds the examples. False when the account has them already. */
async function addExamples({ ownerUid, email, offset }) {
  const { tables, collections, departments } = await withoutClashes(ownerUid, exampleRecords({ ownerUid, email, offset }));
  const { data: profile, error } = await supabase.from('profiles').select('departments').eq('id', ownerUid).maybeSingle();
  if (error) throw error;
  const setDepartments = !profile?.departments?.length;
  // First what will be there, so that it can be removed even when this stops half way.
  try {
    await ExampleData.create({ _id: ownerUid, ownerUid, tables: ids(tables, 'id'), collections: ids(collections, '_id'), projects: collections.Project.map((p) => p.name), departments: setDepartments ? departments : [] });
  } catch (e) {
    if (e.code === 11000) return false;
    throw e;
  }
  try {
    if (setDepartments) must(await supabase.from('profiles').upsert({ id: ownerUid, email, departments, updated_at: new Date().toISOString() }));
    for (const name of ['candidates', 'form_drafts', 'meetings', 'alerts', 'email_send_log', 'form_submissions']) { // answers name their candidate
      if (tables[name].length) must(await supabase.from(name).insert(tables[name]));
    }
    await Promise.all(Object.entries(collections).map(([name, rows]) => model(name).insertMany(rows)));
  } catch (e) {
    await removeExamples(ownerUid).catch((again) => console.error('Half of the example data is still there:', again.message));
    throw e;
  }
  return true;
}

/** Adds applications that the person's own browser encrypted for a link it just made. */
async function addApplications(ownerUid, code, sealed) {
  const link = await model('RecruiterCode').findOne({ code, ownerUid });
  if (!link) return false;
  const saved = await ExampleData.updateOne({ ownerUid }, { $push: { 'collections.RecruiterCode': String(link._id) } });
  if (!saved.matchedCount) return false;
  await model('RecruiterSubmission').insertMany(sealed.map(({ wrappedKey, iv, ciphertext }, i) => ({ code, ownerUid, submitterUid: `example-${i + 1}`, wrappedKey, iv, ciphertext })));
  return true;
}

/** Takes the examples out, with what was added to them since. Returns the codes of links whose key is not needed any more, or null. */
async function removeExamples(ownerUid) {
  const known = await ExampleData.findOne({ ownerUid }).lean();
  if (!known) return null;
  const { tables = {}, collections = {} } = known;
  const wipe = (name, filter) => model(name).deleteMany({ ownerUid, ...filter });
  const { data: forms, error } = await supabase.from('form_drafts').select('draft_id').eq('user_id', ownerUid).in('id', tables.form_drafts || []);
  if (error) throw error;
  const draftIds = forms.map((f) => f.draft_id);
  const codes = (await model('RecruiterCode').find({ ownerUid, _id: { $in: collections.RecruiterCode || [] } }).select('code').lean()).map((c) => c.code);

  if (draftIds.length) must(await supabase.from('form_submissions').delete().eq('user_id', ownerUid).in('draft_id', draftIds));
  for (const name of ['form_submissions', 'form_drafts', 'candidates', 'meetings', 'alerts', 'email_send_log']) {
    const list = tables[name] || [];
    // In parts: the ids are in the address of the request.
    for (let i = 0; i < list.length; i += 100) must(await supabase.from(name).delete().eq('user_id', ownerUid).in('id', list.slice(i, i + 100)));
  }
  await Promise.all([
    wipe('TemplateData', { draftId: { $in: draftIds } }), wipe('TemplateSubmission', { draftId: { $in: draftIds } }),
    wipe('MeetingSplit', { meetingId: { $in: tables.meetings || [] } }),
    wipe('CandidateNote', { candidateId: { $in: tables.candidates || [] } }), wipe('Interview', { candidateId: { $in: tables.candidates || [] } }),
    wipe('AuditLog', { entityId: { $in: tables.candidates || [] } }),
    wipe('ProjectBudget', { project: { $in: known.projects } }), wipe('RecruiterSubmission', { code: { $in: codes } }),
    ...Object.entries(collections).map(([name, list]) => wipe(name, { _id: { $in: list } })),
  ]);
  if (known.departments.length) {
    const { data: profile } = await supabase.from('profiles').select('departments').eq('id', ownerUid).maybeSingle();
    // Changed since then: they are the person's own now.
    if (String(profile?.departments) === String(known.departments)) must(await supabase.from('profiles').update({ departments: [] }).eq('id', ownerUid));
  }
  await ExampleData.deleteOne({ ownerUid }); // last, so that a removal that failed can be tried again
  return codes;
}

const hasExamples = async (ownerUid) => Boolean(await ExampleData.exists({ ownerUid }));

module.exports = { addExamples, addApplications, removeExamples, hasExamples };
