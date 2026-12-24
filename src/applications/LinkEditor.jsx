import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ExternalLink, KeyRound, Link2, Mail, Trash2 } from 'lucide-react';
import { Button, Card, Confirm, Field, PageHeader, Switch, toast } from '../ui';
import FormPaper from '../forms/FormPaper.jsx';
import { api } from '../utils/api.js';
import { forgetKey, generateRecruiterKeys, saveKey } from '../utils/portalCrypto.js';
import { ASKS, copyLink, linkOf, newConfig, questionsOf, titleOf } from './applicationModel.js';
import { KeyStep, LoadKeys } from './KeyStep.jsx';
import '../forms/forms.css';
import './applications.css';

const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** The start of an email with the link. It is only saved as a draft; the person sends it. */
const inviteDraft = (link) => ({
  subject: link.title ? `Your application: ${link.title}` : 'Your application',
  bodyHtml: `<p>Hello,</p><p>you can apply${link.title ? ` for <strong>${escape(link.title)}</strong>` : ''} here:</p><p><a href="${linkOf(link)}">${linkOf(link)}</a></p>`
    + `<p>Your answers${link.formConfig.requestResume ? ' and your resume' : ''} are encrypted on your device, and only I can open them. You need a free LedgerAI account to send them.</p>`,
});

function Share({ link, onChange }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const write = async () => {
    setBusy(true);
    try {
      const { draft } = await api('/email/drafts', { method: 'POST', body: inviteDraft(link) });
      navigate(`/dashboard/email?draft=${draft._id}&step=message`);
    } catch (e) { toast(e.message, { tone: 'bad' }); setBusy(false); }
  };
  const setOpen = async (open) => {
    try { onChange((await api(`/recruiter/codes/${link.code}`, { method: 'PATCH', body: { closed: !open } })).code); } catch (e) { toast(e.message, { tone: 'bad' }); }
  };
  return (
    <Card title="Share">
      <div className="ui-stack">
        <p className="app-link">{linkOf(link)}</p>
        <div className="ui-row app-wrap">
          <Button kind="primary" icon={Link2} onClick={() => copyLink(link)}>Copy link</Button>
          <Button icon={Mail} busy={busy} onClick={write}>Write an email</Button>
          <Button icon={ExternalLink} href={linkOf(link)}>See it as a candidate</Button>
        </div>
        <p className="ui-note">For somebody who cannot open the link: the code is <strong className="app-code">{link.code}</strong>, to enter at {window.location.host}/apply.</p>
        <Switch label="Takes applications" hint={link.closed ? 'The link says that it is closed. You keep the applications you have.' : 'Turn this off when you have enough. You keep the applications you have.'} checked={!link.closed} onChange={setOpen} />
      </div>
    </Card>
  );
}

/** A link and what it asks for, beside the form a candidate gets. `link` is undefined for a new one. */
export default function LinkEditor({ link, openable, onSaved, onChange, onKeys, onDeleted }) {
  const [title, setTitle] = useState(link?.title || '');
  const [config, setConfig] = useState(() => (link ? link.formConfig : newConfig()));
  const [error, setError] = useState(null);
  const [failed, setFailed] = useState(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const hasKey = link && openable.some((l) => l.code === link.code);
  const changed = !link || title.trim() !== link.title || JSON.stringify(config) !== JSON.stringify(link.formConfig);
  const set = (part) => setConfig((c) => ({ ...c, ...part }));

  const create = async () => {
    const { publicJwk, privateJwk } = await generateRecruiterKeys();
    const { code: made } = await api('/recruiter/codes', { method: 'POST', body: { title, publicKey: publicJwk, formConfig: config } });
    try { saveKey(made.code, privateJwk); } catch {
      // Without its key the link would only collect what nobody can read.
      await api(`/recruiter/codes/${made.code}`, { method: 'DELETE' }).catch(() => {});
      throw new Error('This browser cannot keep the key, so no link was made. Leave the private window or free some space, then try again.');
    }
    return made;
  };
  const save = async (e) => {
    e.preventDefault();
    if (!title.trim()) { setError('Candidates see this name. Write what they apply for.'); return; }
    setBusy(true);
    setFailed(null);
    try {
      const saved = link ? (await api(`/recruiter/codes/${link.code}`, { method: 'PATCH', body: { title, formConfig: config } })).code : await create();
      setTitle(saved.title);
      setConfig(saved.formConfig);
      onSaved(saved);
      if (link) toast('Saved. The link shows it at once.');
    } catch (err) { setFailed(err.message); }
    setBusy(false);
  };

  return (
    <div className="ui-stack">
      <PageHeader
        title={link ? titleOf(link) : 'New application link'}
        description={link ? 'What candidates are asked, and how to share it.' : 'Everybody with the link can apply. Only you can open what they send.'}
        actions={<Button kind="quiet" to="/dashboard/applications?tab=links">All links</Button>}
      />
      {link && !hasKey && (
        <div className="app-notice" role="status">
          <KeyRound size={20} aria-hidden="true" />
          <span><strong>The key of this link is not in this browser.</strong> Load your key file to read its applications. If you lost the key, make a new link and share that one.</span>
          <LoadKeys links={[link]} onLoaded={onKeys} />
        </div>
      )}
      {link && hasKey && !link.keySavedAt && <KeyStep openable={openable} onSaved={onChange} />}
      {link && (link.keySavedAt || !hasKey) && <Share link={link} onChange={(l) => onChange([l])} />}
      <div className="app-editor">
        <Card title="What you ask">
          <form className="ui-stack" noValidate onSubmit={save}>
            <Field label="What do people apply for?" placeholder="For example: Summer internship 2027" maxLength={120} value={title} error={error} onChange={(e) => { setTitle(e.target.value); setError(null); }} />
            <Field label="Message to candidates" multiline rows={4} maxLength={2000} hint="Optional. It stands above the questions." value={config.recruiterNotes} onChange={(e) => set({ recruiterNotes: e.target.value })} />
            <p className="ui-note">Name and email address are always asked.</p>
            {ASKS.filter((a) => !a.needs || config[a.needs]).map((a) => (
              <Switch key={a.id} label={a.label} hint={a.hint} checked={config[a.id]} onChange={(on) => set({ [a.id]: on, ...(a.id === 'requestGithub' && !on && { requestGithubPrivate: false }) })} />
            ))}
            {failed && <p role="alert" className="ui-note ui-note-bad">{failed}</p>}
            <div><Button type="submit" kind={changed ? 'primary' : 'secondary'} disabled={!changed} busy={busy}>{link ? 'Save changes' : 'Create link'}</Button></div>
          </form>
        </Card>
        <section aria-label="Preview: what a candidate sees" className="app-preview">
          <h2 className="ui-card-title">What a candidate sees</h2>
          <div className="form-page fb-canvas" inert data-density="comfortable">
            <FormPaper
              title={title.trim() ? `Apply: ${title.trim()}` : 'Apply'} level={3} questions={questionsOf(config)} sendLabel="Send application"
              intro={config.recruiterNotes.trim() && <p className="form-intro">{config.recruiterNotes}</p>}
            />
          </div>
        </section>
      </div>
      {link && <div><Button kind="danger" icon={Trash2} onClick={() => setDeleting(true)}>Delete this link</Button></div>}
      {deleting && (
        <Confirm
          title={`Delete “${titleOf(link)}”?`} action="Delete link" onClose={() => setDeleting(false)}
          run={async () => { await api(`/recruiter/codes/${link.code}`, { method: 'DELETE' }); forgetKey(link.code); toast(`Deleted ${titleOf(link)}.`); onDeleted(link); }}
        >
          <p>The link stops working and its key is removed from this browser. This cannot be undone.</p>
          {link.submissions > 0 && <p><strong>{link.submissions === 1 ? 'Its one application is' : `Its ${link.submissions} applications are`} deleted too, with the resumes.</strong> To stop new ones and keep these, turn off “Takes applications” instead.</p>}
        </Confirm>
      )}
    </div>
  );
}
