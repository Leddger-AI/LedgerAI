// What a form is made of, and how every form ever saved is read.
//
// Three shapes exist: `toggles` (which ready-made questions are on), `fields`
// (a list with labels) and `blocks` (today's). They are only converted when
// read. A stored form changes when its owner edits it, never by opening it.
import {
  AlignLeft, CalendarDays, CheckSquare, ChevronDownSquare, CircleDot, Heading, Link2, Mail, Minus, Phone, Pilcrow, Star, Type,
} from 'lucide-react';

/** What can be added to a form. The server checks the answers to all of them. */
export const TYPES = {
  text: { label: 'Short answer', icon: Type },
  textarea: { label: 'Long answer', icon: AlignLeft },
  email: { label: 'Email', icon: Mail },
  phone: { label: 'Phone', icon: Phone },
  url: { label: 'Link', icon: Link2 },
  date: { label: 'Date', icon: CalendarDays },
  radio: { label: 'Choose one', icon: CircleDot },
  dropdown: { label: 'Dropdown', icon: ChevronDownSquare },
  checkbox: { label: 'Tick box', icon: CheckSquare },
  rating: { label: 'Rating', icon: Star },
  heading: { label: 'Heading', icon: Heading },
  paragraph: { label: 'Text', icon: Pilcrow },
  divider: { label: 'Line', icon: Minus },
};
const UPLOADS = ['file', 'photo'];
export const isUpload = (q) => UPLOADS.includes(q.type);
export const isAsked = (q) => !['heading', 'paragraph', 'divider'].includes(q.type);
export const isTyped = (q) => ['text', 'textarea', 'email', 'phone', 'url'].includes(q.type);
export const isChoice = (q) => ['radio', 'dropdown'].includes(q.type);
export const typeLabel = (q) => (isUpload(q) ? 'File upload' : TYPES[q.type]?.label || TYPES.text.label);

// The ready-made questions. Their ids are part of stored forms and answers.
const list = (section, rows) => rows.map(([id, type, label, placeholder]) => ({ id, type, label, placeholder, section }));
const READY_MADE = {
  student: [
    ...list('basic', [
      ['profilePhoto', 'photo', 'Profile Photo'],
      ['fullName', 'text', 'Full Name', 'e.g. John Doe'],
      ['rollNo', 'text', 'Roll Number', 'e.g. CS2024-001'],
      ['collegeEmail', 'compoundEmail', 'College Email'],
      ['github', 'url', 'GitHub URL', 'https://github.com/...'],
      ['linkedin', 'url', 'LinkedIn URL', 'https://linkedin.com/in/...'],
      ['portfolio', 'url', 'Portfolio', 'Link to portfolio...'],
      ['projects', 'url', 'Projects', 'Link to projects...'],
      ['resume', 'file', 'Resume / CV Upload'],
    ]),
    ...list('mentorship', [
      ['programPhase', 'text', 'Program Phase', 'e.g. Mid-term evaluation'],
      ['meetingFreq', 'text', 'Meeting Frequency', 'e.g. Weekly, Bi-weekly'],
    ]),
    ...list('ratings', [
      ['techSkills', 'rating', 'Technical Skill Progress'],
      ['softSkills', 'rating', 'Soft Skills & Communication'],
      ['goals', 'rating', 'Goal Achievement'],
    ]),
    ...list('feedback', [
      ['learningDiff', 'textarea', 'Identify any learning difficulties or challenges:'],
      ['keyStrengths', 'textarea', "Highlight the student's key strengths:"],
      ['actionItems', 'textarea', 'Action Items / Next Steps:'],
    ]),
  ],
  employee: list('general', [
    ['fullName', 'text', 'Full Name'], ['employeeId', 'text', 'Employee ID'],
    ['companyEmail', 'compoundEmail', 'Company Email'], ['linkedin', 'url', 'LinkedIn'],
    ['portfolio', 'url', 'Portfolio'], ['projects', 'url', 'Projects'],
    ['jobTitle', 'text', 'Job Title'], ['department', 'text', 'Department'],
    ['reviewPeriod', 'text', 'Review Period'], ['jobKnowledge', 'rating', 'Job Knowledge'],
    ['qualityWork', 'rating', 'Quality of Work'], ['leadership', 'rating', 'Leadership'],
    ['accomplishments', 'textarea', 'Accomplishments'], ['improvements', 'textarea', 'Improvements'],
    ['smartGoals', 'textarea', 'SMART Goals'], ['profilePhoto', 'photo', 'Profile Photo'],
    ['resume', 'file', 'Resume / CV'],
  ]),
  team: list('general', [
    ['teamTitle', 'text', 'Team Name'], ['teamLead', 'text', 'Team Lead'],
    ['teamMembers', 'textarea', 'Team Members'], ['department', 'text', 'Department'],
    ['teamObjective', 'textarea', 'Team Objective / Charter'], ['budgetCode', 'text', 'Budget Code'],
  ]).map((q) => ({ ...q, required: ['teamTitle', 'teamLead', 'department', 'teamObjective'].includes(q.id) })),
};
// A form of an unknown kind was always read with the student questions.
const readyMade = (kind) => READY_MADE[kind] || READY_MADE.student;

export const newId = () => crypto.randomUUID?.() ?? `blk-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;

/** A new block of a type, empty except for what it cannot do without. */
export const newBlock = (type, payload = {}) => ({
  uuid: newId(), type, groupUuid: 'sec-general', groupType: 'general', style: { width: 'full' },
  payload: {
    label: '', isRequired: false, ...(type === 'rating' && { maxRating: 5 }),
    ...(isChoice({ type }) && { options: ['First choice', 'Second choice'].map((o) => ({ label: o, value: o })) }), ...payload,
  },
});

// Everything a stored field knows, under the names a block uses.
const PAYLOAD = ['placeholder', 'helpText', 'options', 'minLength', 'maxLength', 'maxRating', 'pattern', 'fontFamily', 'fontWeight', 'htmlTag'];
const STYLE = ['width', 'fontSize', 'color', 'className', 'letterSpacing', 'textAlign', 'align', 'background', 'labelPosition', 'hidden'];
const known = (from, keys) => Object.fromEntries(keys.filter((k) => from[k] !== undefined && from[k] !== '').map((k) => [k, from[k]]));
const toBlock = (f) => ({
  uuid: `fld-${f.id}`, type: f.type, groupUuid: `sec-${f.section || 'general'}`, groupType: f.section || 'general',
  payload: { label: f.label || f.id, isRequired: Boolean(f.required), ...known(f, PAYLOAD) },
  style: { width: 'full', ...known(f, STYLE) },
});

/** Team forms kept three settings beside their questions. */
const withTeamSettings = (config) => (block) => {
  const set = (payload, type = block.type) => ({ ...block, type, payload: { ...block.payload, ...payload } });
  const unset = block.payload.startText === undefined;
  if (block.uuid === 'fld-department' && config.deptInputMode === 'dropdown' && block.type !== 'dropdown') {
    return set({ options: (config.selectedDepartments || []).map((d) => ({ label: d, value: d })) }, 'dropdown');
  }
  if (block.uuid === 'fld-teamTitle' && config.titlePrefix && unset) return set({ startText: config.titlePrefix });
  if (block.uuid === 'fld-teamLead' && config.autoAssignLead && unset) return set({ startText: 'Auto-assigned' });
  return block;
};

const oldTheme = (theme = {}) => ({
  colors: known({ accent: theme.accent }, ['accent']),
  fonts: known({ family: theme.font }, ['family']),
  border: theme.radius === undefined ? {} : { radius: `${theme.radius}px` },
  spacing: theme.spacing === undefined ? {} : { fieldGap: `${theme.spacing}px` },
  ...known(theme, ['customCSS']),
});

/** { blocks, styles } of any stored form. The stored form itself is left alone. */
export function readForm({ templateType, config } = {}) {
  const stored = config && typeof config === 'object' ? config : {};
  let blocks;
  if (Array.isArray(stored.blocks)) blocks = stored.blocks.filter((b) => b?.uuid && b.type && b.payload);
  else if (Array.isArray(stored.fields) && stored.fields.length) {
    const defaults = new Map(readyMade(templateType).map((q) => [q.id, q]));
    blocks = stored.fields.map((f) => ({ ...defaults.get(f?.id), ...f })).filter((f) => f.id && f.type).map(toBlock);
  } else blocks = readyMade(templateType).filter((q) => stored.toggles?.[q.id]).map(toBlock);
  if (templateType === 'team') blocks = blocks.map(withTeamSettings(stored));
  const styles = stored.settings?.styles;
  return { blocks, styles: styles && Object.keys(styles).length ? styles : oldTheme(stored.theme) };
}

/** One block as the form shows it. */
export function questionOf({ uuid, type, payload = {}, style = {} }) {
  return {
    id: uuid.startsWith('fld-') ? uuid.slice(4) : uuid,
    type: type === 'compoundEmail' ? 'email' : type,
    label: type === 'paragraph' ? payload.placeholder || payload.label || '' : payload.label || '',
    placeholder: payload.placeholder, help: payload.helpText,
    required: Boolean(payload.isRequired), hidden: Boolean(style.hidden), half: style.width === 'half',
    options: (payload.options || []).map((o) => (typeof o === 'string' ? { label: o, value: o } : o)),
    maxRating: payload.maxRating || 5, minLength: payload.minLength, maxLength: payload.maxLength, startText: payload.startText,
  };
}

/** The questions a visitor sees, in order. Files cannot be collected, so they are not asked for. */
export const visibleQuestions = (blocks) => blocks.map(questionOf).filter((q) => !q.hidden && !isUpload(q));

/** Words for the questions of a stored form: labels(form)[questionId]. */
export const labelsOf = (form) => Object.fromEntries(readForm(form).blocks.map(questionOf).map((q) => [q.id, q.label]));

/** Ready-made questions this kind of form knows and does not have yet. */
export const missingQuestions = (kind, blocks) => (READY_MADE[kind] || [])
  .filter((q) => !isUpload(q) && !blocks.some((b) => b.uuid === `fld-${q.id}`))
  .map(toBlock);

/** What has to be solved before a form can be published. */
export function problemsOf(blocks) {
  const shown = blocks.map(questionOf).filter((q) => !q.hidden);
  const name = (q) => (q.label ? `“${q.label}”` : `The ${typeLabel(q).toLowerCase()} question without words`);
  return [
    ...(visibleQuestions(blocks).some(isAsked) ? [] : ['The form has no questions yet.']),
    ...shown.filter((q) => isUpload(q) && q.required).map((q) => `${name(q)} asks for a file, and files cannot be collected yet. Hide or delete it.`),
    ...shown.filter((q) => isAsked(q) && !q.label.trim()).map((q) => `${name(q)} needs a text.`),
    ...shown.filter((q) => isChoice(q) && !q.options.length).map((q) => `${name(q)} has no choices.`),
    ...shown.filter((q) => q.minLength && q.maxLength && q.minLength > q.maxLength).map((q) => `${name(q)} asks for more characters than it allows.`),
  ];
}

const pick = (kind, ids, required = []) => ids.map((id) => {
  const block = toBlock(READY_MADE[kind].find((q) => q.id === id));
  return required.includes(id) ? { ...block, payload: { ...block.payload, isRequired: true } } : block;
});
const heading = (label) => newBlock('heading', { label });

/** Where a new form starts. */
export const TEMPLATES = [
  {
    id: 'student', title: 'Student Evaluation Form', name: 'Student', text: 'Applications and reviews of students. Everyone who answers is added to Sourcing.',
    blocks: () => [
      heading('About you'), ...pick('student', ['fullName', 'rollNo', 'collegeEmail', 'programPhase'], ['fullName', 'collegeEmail']),
      heading('How it is going'), ...pick('student', ['techSkills', 'learningDiff', 'actionItems']),
    ],
  },
  {
    id: 'employee', title: 'Performance Review Form', name: 'Employee', text: 'A performance review: the role, ratings, accomplishments and what to improve.',
    blocks: () => [
      heading('About you'), ...pick('employee', ['fullName', 'employeeId', 'companyEmail', 'jobTitle', 'department'], ['fullName', 'companyEmail']),
      heading('Review'), ...pick('employee', ['jobKnowledge', 'qualityWork', 'accomplishments', 'improvements']),
    ],
  },
  {
    id: 'team', title: 'Team Strategy Charter', name: 'Team', text: 'A team charter: who is in the team, who leads it and what it is for.',
    blocks: () => pick('team', ['teamTitle', 'teamLead', 'teamMembers', 'department', 'teamObjective']),
  },
  { id: 'unknown', title: 'Untitled form', name: 'Blank', text: 'An empty form for anything else. You choose every question.', blocks: () => [] },
];
export const kindOf = (form) => (form.templateType === 'unknown' || !form.templateType ? 'Form' : `${TEMPLATES.find((t) => t.id === form.templateType)?.name || 'Other'} form`);
