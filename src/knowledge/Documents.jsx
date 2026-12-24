import { useRef, useState } from 'react';
import { FileText, Trash2, Upload } from 'lucide-react';
import { Button, Confirm, EmptyState, Field, Table, toast } from '../ui';
import { shortDate } from '../app/hiring.js';
import { api } from '../utils/api.js';

const TYPES = '.pdf,.docx,.txt,.md,.markdown,.csv,.json,.log';
const MAX = 5 * 1024 * 1024;

/** Messages of a thread as JSON, as Slack gives them: a list, or an object with one. */
function readThread(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('This is not valid JSON. Paste the messages exactly as Slack gives them.'); }
  const messages = Array.isArray(data) ? data : data?.messages;
  if (!Array.isArray(messages)) throw new Error('No list of messages was found in it.');
  return messages;
}

function SlackThread({ onAdded }) {
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const add = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { document } = await api('/kb/ingest/slack', { method: 'POST', body: { name, messages: readThread(text) } });
      toast(`${document.file_name} was added.`);
      setName('');
      setText('');
      onAdded();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <details className="kb-advanced">
      <summary>Advanced: add a Slack thread</summary>
      <form className="ui-stack" onSubmit={add} noValidate>
        <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} hint="So you recognise it in an answer. Without a name, it gets the time you added it." maxLength={120} />
        <Field label="Messages" multiline rows={6} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} error={error} hint="The messages as JSON, from a Slack export or from conversations.replies." />
        <div><Button type="submit" busy={busy}>Add thread</Button></div>
      </form>
    </details>
  );
}

/** The person's documents: add, open, delete. */
export default function Documents({ documents, onChange, onOpen }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(null);
  const [problems, setProblems] = useState([]);
  const [removing, setRemoving] = useState(null);

  const upload = async (files) => {
    const failed = [];
    let added = 0;
    for (const [i, file] of files.entries()) {
      setBusy(files.length > 1 ? `Adding ${i + 1} of ${files.length}` : 'Adding');
      const body = new FormData();
      body.append('file', file);
      try {
        if (file.size > MAX) throw new Error('It is larger than 5 MB.');
        await api('/kb/ingest/file', { method: 'POST', body });
        added += 1;
      } catch (e) { failed.push({ name: file.name, why: e.message }); }
    }
    setBusy(null);
    setProblems(failed);
    if (added) { toast(added === 1 ? 'One document was added.' : `${added} documents were added.`); onChange(); }
  };
  const button = (kind) => <Button kind={kind} icon={Upload} busy={Boolean(busy)} onClick={() => input.current.click()}>{busy || 'Add documents'}</Button>;

  return (
    <section className="insights-section" aria-labelledby="documents">
      <div className="insights-head">
        <h2 id="documents" className="ui-card-title">Your documents{documents.length > 0 && ` (${documents.length})`}</h2>
        {documents.length > 0 && button()}
      </div>
      <input ref={input} type="file" multiple accept={TYPES} hidden data-files onChange={(e) => { const files = [...e.target.files]; e.target.value = ''; if (files.length) upload(files); }} />
      {problems.length > 0 && (
        <div role="alert" className="ui-note-bad">
          <ul className="kb-problems">{problems.map(({ name, why }, i) => <li key={i}><strong>{name}</strong> was not added. {why}</li>)}</ul>
        </div>
      )}
      {documents.length === 0 ? (
        <EmptyState icon={FileText} title="No documents yet" action={button('primary')}>Add handbooks, notes or contracts as PDF, Word, text, Markdown or CSV, up to 5 MB each. Only you can see them.</EmptyState>
      ) : (
        <Table
          caption="Your documents, newest first" rows={documents} getKey={(d) => d.document_id}
          columns={[
            { key: 'name', label: 'Name', render: (d) => d.file_name },
            { key: 'kind', label: 'Kind', tight: true, phone: false, render: (d) => (d.source_type === 'slack' ? 'Slack thread' : 'File') },
            { key: 'at', label: 'Added', tight: true, phone: false, render: (d) => shortDate(d.created_at) },
            {
              key: 'actions', label: 'Actions', hideLabel: true, tight: true,
              render: (d) => (
                <span className="ui-row">
                  <Button label={`Open ${d.file_name}`} onClick={() => onOpen(d)}>Open</Button>
                  <Button kind="quiet" icon={Trash2} iconOnly label={`Delete ${d.file_name}`} onClick={() => setRemoving(d)} />
                </span>
              ),
            },
          ]}
        />
      )}
      <SlackThread onAdded={onChange} />
      {removing && (
        <Confirm title="Delete this document?" action="Delete document" run={async () => { await api(`/kb/documents/${removing.document_id}`, { method: 'DELETE' }); onChange(); }} onClose={() => setRemoving(null)}>
          <p>Answers no longer use <strong>{removing.file_name}</strong>. Your own file is not touched.</p>
        </Confirm>
      )}
    </section>
  );
}
