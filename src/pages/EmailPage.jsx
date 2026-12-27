import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Copy, FileQuestion, PenLine, Trash2 } from 'lucide-react';
import { Button, Confirm, EmptyState, PageHeader, Skeleton, Table, toast } from '../ui';
import { api } from '../utils/api.js';
import { kept } from '../utils/server.js';
import useAutosave from '../app/useAutosave.js';
import { shortDate } from '../app/hiring.js';
import SenderStep from '../email/SenderStep.jsx';
import MessageStep from '../email/MessageStep.jsx';
import PeopleStep from '../email/PeopleStep.jsx';
import ReviewStep from '../email/ReviewStep.jsx';
import { MOST_PEOPLE, checkPeople, emailColumnOf, tableOfCampaign, tableOfSheets, tableOfText } from '../email/people.js';
import { isEmpty, people as count, startOf, wordsOf } from '../email/emailModel.js';
import { extractVars } from '../utils/templateBind.js';
import './time.css';
import '../email/email.css';

const NEW = '/dashboard/email?draft=new';
/** Another list has other columns, so the chosen address column goes. */
const withoutColumn = (mapping) => Object.fromEntries(Object.entries(mapping).filter(([key]) => key !== '_email'));
const NOBODY = { columns: [], rows: [] };
const STEPS = [{ id: 'sender', label: 'Sender' }, { id: 'message', label: 'Message' }, { id: 'people', label: 'People' }, { id: 'review', label: 'Review' }];

/** Older drafts keep each {{variable}} in a styled box; the text alone is what counts. */
const plainVariables = (html) => (/variable-pill/.test(html) ? html.replace(/<span[^>]*variable-pill[^>]*>([^<]*)<\/span>/g, '$1') : html);
const editOf = (draft) => ({
  subject: draft.subject || '', bodyHtml: plainVariables(draft.bodyHtml || ''), accountId: draft.accountId || null,
  sheetId: draft.dataSourceSheetId || null, mapping: draft.mapping || {},
});
const FIELDS = { subject: 'subject', bodyHtml: 'bodyHtml', accountId: 'accountId', sheetId: 'dataSourceSheetId', mapping: 'mapping' };
async function saveDraft(stored, now, before) {
  const changed = Object.keys(FIELDS).filter((key) => !stored._id || now[key] !== before[key]);
  if (!changed.length) return null;
  const body = Object.fromEntries(changed.map((key) => [FIELDS[key], now[key]]));
  if (changed.includes('sheetId')) body.dataSourceType = now.sheetId ? 'roster_studio' : 'none';
  return (await api(stored._id ? `/email/drafts/${stored._id}` : '/email/drafts', { method: stored._id ? 'PUT' : 'POST', body })).draft;
}

function Steps({ steps, current, onGo }) {
  return (
    <nav aria-label="Steps">
      <ol className="em-steps">
        {steps.map((s, i) => (
          <li key={s.id}>
            <button type="button" className="em-step" aria-current={s.id === current ? 'step' : undefined} onClick={() => onGo(s.id)}>
              <span className={`em-mark ${s.done && s.id !== current ? 'em-mark-done' : ''}`}>{s.done && s.id !== current ? <Check size={16} aria-label="Done" /> : i + 1}</span>
              <span className="em-step-text"><strong>{s.label}</strong><span>{s.note}</span></span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

function Composer({ draft: opened, accounts: known, appPasswords, stopped, onCreated }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [edit, setEdit] = useState(() => editOf(opened));
  const [stored, setStored] = useState(Boolean(opened._id));
  const [accounts, setAccounts] = useState(known);
  const [list, setList] = useState(null);
  const [listState, setListState] = useState(null);
  const [typed, setTyped] = useState('');
  const [leftOut, setLeftOut] = useState(() => new Set());
  const { saving, error, flush } = useAutosave(edit, opened, saveDraft, ({ _id }) => { if (!stored) { onCreated(_id); setStored(true); } });

  const account = accounts.find((a) => a.id === edit.accountId) || accounts.find((a) => a.isDefault && a.canSend) || accounts.find((a) => a.canSend) || accounts[0] || null;
  const earlier = params.get('people');
  const [first] = useState(account?.canSend ? 'message' : 'sender');
  const step = STEPS.some((s) => s.id === params.get('step')) ? params.get('step') : first;
  const goTo = useCallback((id) => { setParams((now) => { const next = new URLSearchParams(now); next.set('step', id); return next; }); window.scrollTo(0, 0); document.querySelector('main.dashboard-viewport')?.scrollTo(0, 0); }, [setParams]);

  // A list kept elsewhere is read when the page opens, so it is never an old copy.
  const wanted = list ? null : edit.sheetId || earlier;
  useEffect(() => {
    if (!wanted) return undefined;
    let gone = false;
    setListState('loading');
    (edit.sheetId
      ? api(`/spreadsheets/${edit.sheetId}`).then(({ spreadsheet }) => ({ source: 'sheet', name: spreadsheet.name, table: tableOfSheets(spreadsheet.sheets) }))
      : api(`/email/campaigns/${earlier}`).then(({ campaign }) => ({ source: 'campaign', name: 'The people you had chosen', table: tableOfCampaign(campaign.recipients) }))
    ).then(
      (found) => { if (!gone) { setListState(null); setList(found); } },
      (e) => { if (!gone) setListState(e.status === 404 ? 'The list you had chosen was deleted. Choose another one.' : e.message); },
    );
    return () => { gone = true; };
  }, [wanted, edit.sheetId, earlier]);

  const chooseList = (next) => {
    setList(next);
    setListState(null);
    setLeftOut(new Set());
    if (edit.sheetId || edit.mapping._email) setEdit((e) => ({ ...e, sheetId: null, mapping: withoutColumn(e.mapping) }));
    if (earlier) setParams((now) => { const rest = new URLSearchParams(now); rest.delete('people'); return rest; }, { replace: true });
  };
  const chooseSheet = (sheetId) => { setList(null); setLeftOut(new Set()); setEdit((e) => ({ ...e, sheetId, mapping: withoutColumn(e.mapping) })); };
  const type = (text) => { setTyped(text); setList(text.trim() ? { source: 'typed', name: 'Typed addresses', table: tableOfText(text) } : null); };
  const leaveOut = (key, out) => setLeftOut((now) => { const next = new Set(now); if (out) next.add(key); else next.delete(key); return next; });

  const table = list?.table || NOBODY;
  const { subject, bodyHtml, mapping } = edit;
  const emailColumn = useMemo(() => (table.columns.includes(mapping._email) ? mapping._email : emailColumnOf(table)), [table, mapping._email]);
  const variables = useMemo(() => extractVars(subject, bodyHtml), [subject, bodyHtml]);
  const checked = useMemo(() => checkPeople({ table, emailColumn, stopped, leftOut, variables, mapping }), [table, emailColumn, stopped, leftOut, variables, mapping]);

  const going = checked.going.length;
  const missing = [
    !account && { step: 'sender', text: 'No sender is connected yet.', action: 'Add a sender' },
    account && !account.canSend && { step: 'sender', text: `This server cannot send from ${account.email}, because it uses an app password.`, action: 'Choose a sender' },
    !subject.trim() && { step: 'message', text: 'The email has no subject.', action: 'Write the subject' },
    isEmpty(bodyHtml) && { step: 'message', text: 'The message is empty.', action: 'Write the message' },
    !going && { step: 'people', text: list ? 'Nobody on your list can get the email.' : 'Nobody is chosen yet.', action: 'Choose people' },
    going > MOST_PEOPLE && { step: 'people', text: `One mailing can go to ${MOST_PEOPLE} people.`, action: 'Change the list' },
    going > 0 && checked.unfilled.length > 0 && { step: 'people', text: `Nothing fills ${checked.unfilled.map(wordsOf).join(', ')}.`, action: 'Choose a column' },
  ].filter(Boolean);
  const saveText = saving ? 'Saving…' : stored ? 'Your message is saved.' : 'Not saved yet. It is saved with your first change.';
  const lacks = (id) => missing.some((m) => m.step === id);
  const notes = {
    sender: account?.email || 'Not connected', message: subject.trim() || 'No subject yet',
    people: listState === 'loading' ? 'Loading…' : list ? count(going) : 'Nobody yet', review: 'See it, then send',
  };
  const steps = STEPS.map((s) => ({ ...s, note: notes[s.id], done: s.id !== 'review' && !lacks(s.id) }));
  const next = STEPS[STEPS.findIndex((s) => s.id === step) + 1];
  const before = STEPS[STEPS.findIndex((s) => s.id === step) - 1];

  return (
    <div className="ui-stack">
      <PageHeader
        title={opened._id ? 'Edit email' : 'New email'}
        description={<span role="status">{!error && <span key={saveText} className="ui-soft">{saveText}</span>}</span>}
        actions={<Button kind="quiet" to="/dashboard/email">All emails</Button>}
      />
      {error && <div role="alert" className="em-notice em-notice-bad"><span>Changes not saved: {error}</span><Button onClick={() => flush().catch(() => {})}>Try again</Button></div>}
      <Steps steps={steps} current={step} onGo={goTo} />
      {step === 'sender' && <SenderStep accounts={accounts} appPasswords={appPasswords} chosen={account} onChoose={(accountId) => setEdit((e) => ({ ...e, accountId }))} onAdded={(a) => { setAccounts((all) => [...all, a]); setEdit((e) => ({ ...e, accountId: a.id })); }} />}
      {step === 'message' && <MessageStep edit={edit} setEdit={setEdit} columns={table.columns} />}
      {step === 'people' && (listState === 'loading' ? <Skeleton label="Loading the list" /> : (
        <>
          {listState && <div role="alert" className="em-notice"><span>{listState}</span></div>}
          <PeopleStep
            list={list} onList={chooseList} onSheet={chooseSheet} typed={typed} onTyped={type} checked={checked} emailColumn={emailColumn}
            mapping={mapping} setMapping={(m) => setEdit((e) => ({ ...e, mapping: m }))} onLeaveOut={leaveOut}
          />
        </>
      ))}
      {step === 'review' && (listState === 'loading' ? <Skeleton label="Loading the list" /> : (
        <ReviewStep accountId={account?.id} checked={checked} missing={missing} goTo={goTo} store={flush} onSent={(id) => navigate(id ? `/dashboard/sent?email=${id}` : '/dashboard/schedule')} />
      ))}
      {step !== 'review' && (
        <div className="em-foot">
          {before ? <Button onClick={() => goTo(before.id)}>Back: {before.label}</Button> : <span />}
          <Button kind="primary" onClick={() => goTo(next.id)}>Next: {next.label}</Button>
        </div>
      )}
    </div>
  );
}

/** Loads what the composer needs: the draft, the senders, and who asked not to be emailed. */
function Opened({ draftId, sheetId, onCreated }) {
  const [state, setState] = useState(null);
  const load = useCallback(() => {
    setState(null);
    Promise.all([
      draftId === 'new' ? { draft: { dataSourceSheetId: sheetId } } : api(`/email/drafts/${draftId}`),
      api('/email/accounts'), api('/email/suppressions'),
    ]).then(
      ([{ draft }, { accounts, appPasswords }, { suppressions }]) => setState({ draft, accounts, appPasswords, stopped: new Set(suppressions.map((s) => s.email)) }),
      (e) => setState({ failed: e }),
    );
    // Only at the start: the address changes when the draft is stored for the first time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { load(); }, [load]);
  if (state?.draft) return <Composer {...state} onCreated={onCreated} />;
  if ([400, 404].includes(state?.failed?.status)) return <EmptyState level={1} icon={FileQuestion} title="This email does not exist" action={<Button to="/dashboard/email">All emails</Button>}>It may have been deleted, or it belongs to another account.</EmptyState>;
  if (state) return <EmptyState level={1} tone="bad" title="The email could not be loaded" action={<Button onClick={load}>Try again</Button>}>{state.failed.message}</EmptyState>;
  return <div className="ui-stack"><PageHeader title={draftId === 'new' ? 'New email' : 'Edit email'} description="Loading…" /><Skeleton label="Loading the email" lines={6} /></div>;
}

function Drafts() {
  const navigate = useNavigate();
  const [drafts, setDrafts] = useState(() => kept('/email/drafts')?.drafts || null);
  const [failed, setFailed] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [copying, setCopying] = useState(null);
  const load = useCallback(() => { api('/email/drafts').then((r) => { setDrafts(r.drafts); setFailed(null); }, (e) => setFailed(e.message)); }, []);
  useEffect(() => { load(); }, [load]);
  const copy = async (d) => {
    setCopying(d._id);
    try {
      const { draft } = await api(`/email/drafts/${d._id}`);
      const twin = (await api('/email/drafts', { method: 'POST', body: { subject: draft.subject, bodyHtml: draft.bodyHtml, accountId: draft.accountId, mapping: draft.mapping } })).draft;
      navigate(`/dashboard/email?draft=${twin._id}&step=message`);
    } catch (e) { toast(e.message, { tone: 'bad' }); setCopying(null); }
  };
  const write = <Button kind="primary" icon={PenLine} to={NEW}>New email</Button>;
  const nameOf = (d) => d.subject?.trim() || 'No subject yet';

  let content;
  if (failed && !drafts) content = <EmptyState tone="bad" title="Your emails could not be loaded" action={<Button onClick={load}>Try again</Button>}>{failed}</EmptyState>;
  else if (!drafts) content = <Skeleton label="Loading emails" />;
  else if (!drafts.length) content = <EmptyState icon={PenLine} title="Write your first email" action={write}>Write one message, choose the people, and check the real emails before they go out.</EmptyState>;
  else {
    content = (
      <Table
        caption="Your messages, last changed first" rows={drafts} getKey={(d) => d._id}
        columns={[
          { key: 'subject', label: 'Message', render: (d) => <span className="time-row-text"><span><Link className="ui-link" to={`/dashboard/email?draft=${d._id}`}>{nameOf(d)}</Link></span><span className="time-under">{startOf(d.bodyPreview)}</span></span> },
          { key: 'changed', label: 'Last changed', tight: true, phone: false, render: (d) => shortDate(d.updatedAt) },
          { key: 'sent', label: 'Last sent', tight: true, render: (d) => (d.lastSentAt ? shortDate(d.lastSentAt) : 'Never') },
          {
            key: 'actions', label: 'Actions', hideLabel: true, tight: true, phone: false,
            render: (d) => (
              <span className="ui-row">
                <Button kind="quiet" icon={Copy} iconOnly label={`Duplicate ${nameOf(d)}`} busy={copying === d._id} onClick={() => copy(d)} />
                <Button kind="quiet" icon={Trash2} iconOnly label={`Delete ${nameOf(d)}`} onClick={() => setRemoving(d)} />
              </span>
            ),
          },
        ]}
      />
    );
  }
  return (
    <div className="ui-stack">
      <PageHeader title="Emails" description="Messages you wrote. Each can be sent again to other people." actions={drafts?.length > 0 && write} />
      {content}
      {removing && (
        <Confirm
          title={`Delete “${nameOf(removing)}”?`} action="Delete message" onClose={() => setRemoving(null)}
          run={async () => { await api(`/email/drafts/${removing._id}`, { method: 'DELETE' }); setDrafts((all) => all.filter((d) => d !== removing)); toast('Message deleted.'); }}
        >
          <p>The message is deleted for good. Emails that were sent or scheduled with it stay as they are.</p>
        </Confirm>
      )}
    </div>
  );
}

/** Your messages, or one of them open at ?draft=. */
export default function EmailPage() {
  const [params, setParams] = useSearchParams();
  const draftId = params.get('draft');
  // A new email gets its address when it is first saved. The composer stays open meanwhile.
  const [created, setCreated] = useState(null);
  if (!draftId) return <Drafts />;
  // It is stored a moment before the address changes. Until then "new" is still this email, not the next one.
  if (created && !created.arrived && created.id === draftId) setCreated({ ...created, arrived: true });
  const next = created && !created.arrived ? created.key : `new ${created?.id}`;
  const own = draftId === 'new' ? next : draftId;
  return (
    <Opened
      key={created?.id === draftId ? created.key : own} draftId={draftId} sheetId={params.get('file')}
      onCreated={(id) => { setCreated({ id, key: own }); setParams((now) => { const address = new URLSearchParams(now); address.set('draft', id); address.delete('file'); return address; }, { replace: true }); }}
    />
  );
}
