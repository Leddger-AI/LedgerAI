// What a private application asks for, and how an opened one is read.
import { toast } from '../ui';

/** The switches, in the order the questions appear. `on` is how a new link starts. */
export const ASKS = [
  { id: 'requestIdea', label: 'Project idea', hint: 'Two questions: what they would build, and how.', on: true },
  { id: 'requestExperience', label: 'Experience', hint: 'How long they have done this kind of work.', on: true },
  { id: 'requestResume', label: 'Resume', hint: 'A PDF of at most 2 MB. Candidates cannot apply without it.', on: true },
  { id: 'requestGithub', label: 'GitHub profile', hint: 'Optional for the candidate.', on: false },
  { id: 'requestGithubPrivate', label: 'Work that is not public', hint: 'Optional. They describe it in words; you get no access to anything.', on: false, needs: 'requestGithub' },
  { id: 'requestLinkedin', label: 'LinkedIn profile', hint: 'Optional for the candidate.', on: false },
  { id: 'requestPortfolio', label: 'Portfolio', hint: 'Optional for the candidate.', on: false },
];
export const newConfig = () => ({ ...Object.fromEntries(ASKS.map((a) => [a.id, a.on])), recruiterNotes: '' });

const plain = { options: [], placeholder: '', help: '', required: false };
/** The questions a candidate gets. `person` fills in what the account knows. */
export function questionsOf(config, person = {}) {
  const on = (id, ...questions) => (config[id] ? questions : []);
  return [
    { id: 'name', type: 'text', label: 'Your name', required: true, maxLength: 200, startText: person.name },
    { id: 'email', type: 'email', label: 'Email address', required: true, maxLength: 254, startText: person.email, help: 'Where the recruiter can answer you.' },
    ...on('requestIdea',
      { id: 'idea', type: 'textarea', label: 'Your project idea', required: true, maxLength: 5000, help: 'What would you build, and for whom?' },
      { id: 'workingProcedure', type: 'textarea', label: 'How would you build it?', required: true, maxLength: 5000 }),
    ...on('requestExperience', { id: 'experience', type: 'text', label: 'Your experience', required: true, maxLength: 200, placeholder: 'For example: 2 years, and one internship' }),
    ...on('requestResume', { id: 'resume', type: 'pdf', label: 'Your resume', required: true, help: 'A PDF of at most 2 MB.' }),
    ...on('requestGithub', { id: 'githubUrl', type: 'url', label: 'GitHub profile', maxLength: 300, placeholder: 'github.com/you' }),
    ...on('requestGithubPrivate', { id: 'privateWork', type: 'textarea', label: 'Work that is not public', maxLength: 5000, help: 'Something you built that nobody can look up. Describe it only as far as you are allowed to.' }),
    ...on('requestLinkedin', { id: 'linkedinUrl', type: 'url', label: 'LinkedIn profile', maxLength: 300, placeholder: 'linkedin.com/in/you' }),
    ...on('requestPortfolio', { id: 'portfolioUrl', type: 'url', label: 'Portfolio', maxLength: 300, placeholder: 'example.com' }),
  ].map((q) => ({ ...plain, ...q }));
}

export const linkOf = ({ code }) => `${window.location.origin}/apply/${code}`;
export const titleOf = (link) => link?.title || link?.code || 'Deleted link';
export async function copyLink(link) {
  try {
    await navigator.clipboard.writeText(linkOf(link));
    toast('Link copied.');
  } catch { toast(`The link could not be copied. It is ${linkOf(link)}`, { tone: 'bad' }); }
}

// An opened application is what a stranger's browser sent: only texts, nothing else, get further.
const text = (value) => (['string', 'number'].includes(typeof value) ? String(value).trim() : '');
const LABELS = {
  idea: 'Project idea', workingProcedure: 'How they would build it', experience: 'Experience', github: 'GitHub profile',
  privateWork: 'Work that is not public', linkedin: 'LinkedIn profile', portfolio: 'Portfolio',
};
export const labelOf = (key) => LABELS[key];

/** { name, email, resumeName, photo, github, answers }. Applications from before 2027 had other names for the same things. */
export function readApplication(given) {
  const data = given && typeof given === 'object' ? given : {};
  const userAt = (site, user) => (text(user) ? `${site}${encodeURIComponent(text(user).replace(/^@/, ''))}` : '');
  const answers = {
    idea: text(data.idea), workingProcedure: text(data.workingProcedure), experience: text(data.experience),
    github: text(data.githubUrl) || userAt('https://github.com/', data.githubUsername), privateWork: text(data.privateWork),
    linkedin: text(data.linkedinUrl) || userAt('https://www.linkedin.com/in/', data.linkedinUsername), portfolio: text(data.portfolioUrl),
  };
  return {
    name: text(data.name), email: text(data.email), resumeName: text(data.resumeName),
    photo: /^data:image\/(jpeg|png|webp);base64,/.test(data.manualAvatar) ? data.manualAvatar : null,
    github: /^https?:\/\/(?:www\.)?github\.com\/([a-z\d](?:[a-z\d-]{0,38}))(?:[/?#]|$)/i.exec(answers.github)?.[1] || null,
    answers: Object.fromEntries(Object.entries(answers).filter(([, value]) => value)),
  };
}
