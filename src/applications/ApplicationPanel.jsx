import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Trash2, UserPlus } from 'lucide-react';
import { Button, Confirm, SidePanel, toast } from '../ui';
import { Answers } from '../components/CandidatePanel.jsx';
import { dayAndTime } from '../app/hiring.js';
import { isPdf, sizeText } from '../forms/pdf.js';
import { api, saveFile } from '../utils/api.js';
import { openSealed } from '../utils/portalCrypto.js';
import { labelOf, titleOf } from './applicationModel.js';
import GithubFacts from './GithubFacts.jsx';
import { LoadKeys } from './KeyStep.jsx';
import '../pages/time.css';
import '../pages/hiring.css';
import './applications.css';

/** A name every system can store, from what the candidate wrote. */
const fileNameOf = (name) => `resume-${(name || 'candidate').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) || 'candidate'}.pdf`;

function Resume({ application, opened, privateKey }) {
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const sealed = await api(`/recruiter/submissions/${application.id}/resume`);
      const bytes = await openSealed(privateKey, sealed).catch(() => { throw new Error('The resume could not be opened with your key.'); });
      // The candidate's browser checks this too, but a stranger can change what their browser does.
      if (!isPdf(bytes)) throw new Error('This file is not a PDF, so it was not saved. Ask the candidate for another one.');
      saveFile(new Blob([bytes], { type: 'application/pdf' }), fileNameOf(opened.name));
    } catch (e) { toast(e.message, { tone: 'bad' }); }
    setBusy(false);
  };
  return (
    <section className="hire-part">
      <div className="hire-part-head">
        <h3>Resume</h3>
        <Button icon={Download} busy={busy} onClick={save}>Save resume</Button>
      </div>
      <p className="ui-note app-words">{opened.resumeName || 'PDF'}, {sizeText(application.resume.size)}. LedgerAI cannot check an encrypted file for viruses, so open it only if you expect it.</p>
    </section>
  );
}

function ToSourcing({ opened, link }) {
  const [busy, setBusy] = useState(false);
  const [there, setThere] = useState(null);
  const add = async () => {
    setBusy(true);
    try {
      const { candidates: [one] } = await api('/candidates/import', { method: 'POST', body: { candidates: [{ name: opened.name, email: opened.email, note: `From a private application: ${titleOf(link)}` }] } });
      setThere(one);
    } catch (e) { toast(e.message, { tone: 'bad' }); }
    setBusy(false);
  };
  return (
    <section className="hire-part">
      <div className="hire-part-head">
        <h3>Next step</h3>
        {!there && <Button icon={UserPlus} busy={busy} onClick={add}>Add to Sourcing</Button>}
      </div>
      <p className="ui-note" role="status">
        {there ? <>{there.added ? 'Added to Sourcing.' : 'This person was already in Sourcing.'} <Link className="ui-link" to={`/dashboard/sourcing?candidate=${there.id}`}>Open there</Link></>
          : 'Copies the name and email address to Sourcing, to plan interviews and take notes. LedgerAI can read those two there. The answers stay encrypted.'}
      </p>
    </section>
  );
}

/** One application, opened in this browser. `opened` is null while its key is missing. */
export default function ApplicationPanel({ application, opened, broken, link, privateKey, onKeys, onDeleted, onClose }) {
  const [deleting, setDeleting] = useState(false);
  const name = opened?.name || (opened ? 'Name not given' : 'Locked application');
  return (
    <SidePanel title={name} onClose={onClose}>
      <p>{titleOf(link)}, {dayAndTime(application.submittedAt)}</p>
      {opened?.photo && <img className="app-photo" src={opened.photo} alt="Sent with the application" width="72" height="72" />}
      {opened && (opened.email ? <p><a className="ui-link" href={`mailto:${encodeURIComponent(opened.email).replace('%40', '@')}`}>{opened.email}</a></p> : <p className="ui-note">No email address: this came from the form LedgerAI had before.</p>)}
      {broken && <p role="alert" className="ui-note ui-note-bad">This application does not fit your key or was damaged on its way. Ask the candidate to send it again.</p>}
      {!opened && !broken && (
        <div className="ui-stack">
          <p>The key for it is not in this browser. It is in the browser where you made the link, and in the key file you saved.</p>
          <div>{link && <LoadKeys links={[link]} onLoaded={onKeys} />}</div>
        </div>
      )}
      {opened && application.resume && <Resume application={application} opened={opened} privateKey={privateKey} />}
      {opened && Object.keys(opened.answers).length > 0 && <section className="hire-part"><h3>Answers</h3><Answers data={opened.answers} labelOf={labelOf} /></section>}
      {opened?.github && <GithubFacts key={opened.github} username={opened.github} />}
      {opened && (opened.name || opened.email) && <ToSourcing opened={opened} link={link} />}
      <div className="hire-part"><div><Button kind="danger" icon={Trash2} onClick={() => setDeleting(true)}>Delete application</Button></div></div>
      {deleting && (
        <Confirm title={`Delete the application${opened?.name ? ` of ${opened.name}` : ''}?`} action="Delete application" onClose={() => setDeleting(false)} run={async () => { await api(`/recruiter/submissions/${application.id}`, { method: 'DELETE' }); toast('Application deleted.'); onDeleted(application); }}>
          <p>The answers{application.resume && ' and the resume'} are gone for good. The candidate is not told, and can apply again while the link is open.</p>
        </Confirm>
      )}
    </SidePanel>
  );
}
