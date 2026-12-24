import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BarChart3, CalendarX2, CircleStop, Copy, ExternalLink, FileQuestion, Link2, Monitor, Smartphone, Trash2 } from 'lucide-react';
import { Badge, Button, EmptyState, Field, PageHeader, Skeleton, Tabs, toast } from '../ui';
import { api } from '../utils/api.js';
import FormPaper from '../forms/FormPaper.jsx';
import StartChoices from '../forms/StartChoices.jsx';
import DesignTab from '../forms/DesignTab.jsx';
import { AddBlock, BlockList } from '../forms/BlockList.jsx';
import { DeleteDialog, EndDialog, PublishDialog } from '../forms/FormDialogs.jsx';
import { TEMPLATES, kindOf, questionOf, readForm, visibleQuestions } from '../forms/formModel.js';
import { lookOf, safeCss } from '../forms/formLook.js';
import { answersPageOf, copyLink, datesOf, duplicate, editorOf, linkOf, stateInfo } from '../forms/formState.js';
import '../forms/forms.css';

/** The form as visitors get it. Answers typed here go nowhere. */
function Preview({ title, blocks, styles, phone = false }) {
  const questions = visibleQuestions(blocks);
  const [tries, setTries] = useState(0);
  return (
    <div className={`form-page fb-canvas ${phone ? 'fb-phone' : ''}`} style={lookOf(styles)}>
      {styles.customCSS && <style>{`@scope (.fb-canvas) { ${safeCss(styles.customCSS)} }`}</style>}
      <FormPaper
        key={`${tries} ${questions.map((q) => q.id)}`} title={title} level={2} questions={questions}
        onSend={async () => { toast('This is a preview, so nothing was sent. A visitor would now see that the answers arrived.'); setTries(tries + 1); }}
      />
    </div>
  );
}

/**
 * Stores what changed between two moments of editing, and nothing else: an
 * older form keeps its shape until its own questions are edited.
 */
async function saveForm({ draftId, title: oldTitle, config = {}, templateType }, now, before) {
  const title = now.title.trim() || 'Untitled form';
  const next = { ...config };
  if (!draftId || now.blocks !== before.blocks) { next.blocks = now.blocks; delete next.fields; }
  if (now.styles !== before.styles) next.settings = { ...config.settings, styles: now.styles };
  if (!draftId) return (await api('/drafts', { method: 'POST', body: { title, templateType, config: next } })).draft;
  const body = { ...(title !== oldTitle && { title }), ...((now.blocks !== before.blocks || now.styles !== before.styles) && { config: next }) };
  return Object.keys(body).length ? (await api(`/drafts/${draftId}`, { method: 'PATCH', body })).draft : null;
}

/**
 * Saves a moment after the last change, one save at a time, so an older one
 * never lands after a newer one. flush() stores everything now and gives the
 * stored form; onStored gets it after every save.
 */
function useAutosave(edit, opened, onStored) {
  const [state, setState] = useState({ saving: false, error: null, upTo: edit });
  const stored = useRef(opened);
  const saved = useRef(edit);
  const latest = useRef({ edit, onStored });
  const running = useRef(null);
  useEffect(() => { latest.current = { edit, onStored }; });

  const flush = useCallback(() => {
    running.current ||= (async () => {
      setState((s) => ({ ...s, saving: true, error: null }));
      try {
        while (saved.current !== latest.current.edit || !stored.current.draftId) {
          const now = latest.current.edit;
          const draft = await saveForm(stored.current, now, saved.current);
          saved.current = now;
          if (draft) { stored.current = draft; latest.current.onStored?.(draft); }
        }
        setState({ saving: false, error: null, upTo: saved.current });
        return stored.current;
      } catch (e) {
        setState((s) => ({ ...s, saving: false, error: e.message }));
        throw e;
      } finally { running.current = null; }
    })();
    return running.current;
  }, []);
  /** A change made elsewhere, such as publishing. */
  const replace = useCallback((draft) => { stored.current = draft; latest.current.onStored(draft); }, []);

  useEffect(() => {
    if (edit === saved.current) return undefined;
    const t = setTimeout(() => flush().catch(() => {}), 800);
    return () => clearTimeout(t);
  }, [edit, flush]);
  useEffect(() => {
    const warn = (e) => { if (saved.current !== latest.current.edit) e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      latest.current.onStored = undefined; // the editor is gone; only the last changes are still stored
      if (saved.current !== latest.current.edit) flush().catch((e) => toast(`Your last changes were not saved: ${e.message}`, { tone: 'bad' }));
    };
  }, [flush]);
  return { saving: state.saving || edit !== state.upTo, error: state.error, flush, replace };
}

function Editor({ form: opened, onCreated }) {
  const navigate = useNavigate();
  const [form, setForm] = useState(opened);
  const [edit, setEdit] = useState(() => ({ title: opened.title, ...(opened.blocks ? { blocks: opened.blocks, styles: {} } : readForm(opened)) }));
  const [tab, setTab] = useState('questions');
  const [open, setOpen] = useState(null);
  const [phone, setPhone] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const { saving, error, flush, replace } = useAutosave(edit, opened, (draft) => {
    if (!form.draftId) onCreated(draft.draftId);
    setForm(draft);
  });

  const state = stateInfo(form);
  const editable = state.id === 'draft';
  const title = edit.title.trim() || 'Untitled form';
  const setBlocks = (change) => setEdit((e) => ({ ...e, blocks: typeof change === 'function' ? change(e.blocks) : change }));
  const setStyles = (change) => setEdit((e) => ({ ...e, styles: change(e.styles) }));

  /** Everything typed is stored before the form is published or copied. */
  const after = (next) => async () => {
    setBusy(true);
    try {
      await next(await flush());
    } catch (e) { toast(e.message, { tone: 'bad' }); }
    setBusy(false);
  };
  const copy = after(async (now) => { const twin = await duplicate(now); toast(`Copied to ${twin.title}.`); navigate(editorOf(twin)); });
  const unschedule = after(async (now) => { replace((await api(`/drafts/${now.draftId}/schedule`, { method: 'DELETE' })).draft); toast('The form is a draft again.'); });

  const saveText = saving ? 'Saving…' : !form.draftId ? 'Not saved yet. It is saved with your first change.' : 'All changes are saved.';
  const noEmail = form.templateType === 'student' && !edit.blocks.map(questionOf).some((q) => q.type === 'email' && !q.hidden);
  const look = { title, blocks: edit.blocks, styles: edit.styles };

  return (
    <div className="ui-stack">
      <PageHeader
        title={title}
        description={<><Badge tone={state.tone}>{state.label}</Badge> <span>{kindOf(form)}</span> {editable ? <span role="status">{error ? '' : saveText}</span> : <span>{datesOf(form)}</span>}</>}
        actions={(
          <>
            {state.id === 'live' && <Button icon={CircleStop} onClick={() => setDialog('end')}>Close now</Button>}
            {state.id === 'live' && <Button onClick={() => setDialog('publish')}>Change end</Button>}
            {state.id === 'scheduled' && <Button icon={CalendarX2} busy={busy} onClick={unschedule}>Cancel schedule</Button>}
            {!editable && <Button icon={BarChart3} to={answersPageOf(form)}>Answers</Button>}
            {['live', 'scheduled'].includes(state.id) && <Button icon={ExternalLink} iconOnly label="Open the form in a new tab" href={linkOf(form)} />}
            {['live', 'scheduled'].includes(state.id) && <Button kind="primary" icon={Link2} onClick={() => copyLink(form)}>Copy link</Button>}
            {editable && <Button kind="quiet" icon={Copy} iconOnly label="Duplicate this form" busy={busy} onClick={copy} />}
            {form.draftId && <Button kind="quiet" icon={Trash2} iconOnly label="Delete this form" onClick={() => setDialog('delete')} />}
            {['draft', 'ended'].includes(state.id) && <Button kind="primary" busy={busy} onClick={after(() => setDialog('publish'))}>{editable ? 'Publish' : 'Publish again'}</Button>}
          </>
        )}
      />
      {error && <div role="alert" className="fb-notice"><span>Changes not saved: {error}</span><Button onClick={() => flush().catch(() => {})}>Try again</Button></div>}
      {!editable && (
        <div className="fb-notice">
          <span>{state.id === 'ended' ? 'This form was published, so its questions stay as people answered them.' : 'Questions cannot be changed while the form is published.'} Duplicate it to make a new version.</span>
          <Button busy={busy} onClick={copy}>Duplicate</Button>
        </div>
      )}
      {editable ? (
        <Tabs
          label="Form" value={tab} onChange={setTab}
          tabs={[
            {
              id: 'questions', label: 'Questions',
              content: (
                <div className="ui-stack">
                  <Field label="Form title" className="fb-title" maxLength={200} value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
                  {noEmail && <p className="ui-note">Without an email question, people who answer cannot be recognised or contacted in Sourcing.</p>}
                  {edit.blocks.length > 0 && (
                    <div className="form-page fb-canvas" style={lookOf(edit.styles)}>
                      <div className="form-paper"><BlockList blocks={edit.blocks} open={open} setOpen={setOpen} setBlocks={setBlocks} /></div>
                    </div>
                  )}
                  <AddBlock kind={form.templateType} blocks={edit.blocks} open={open} setOpen={setOpen} setBlocks={setBlocks} />
                </div>
              ),
            },
            { id: 'design', label: 'Design', content: <div className="fb-design"><DesignTab styles={edit.styles} setStyles={setStyles} /><Preview {...look} /></div> },
            {
              id: 'preview', label: 'Preview',
              content: (
                <div className="ui-stack">
                  <div className="ui-row" role="group" aria-label="Screen">
                    <Button kind={phone ? 'quiet' : 'secondary'} icon={Monitor} aria-pressed={!phone} onClick={() => setPhone(false)}>Wide</Button>
                    <Button kind={phone ? 'secondary' : 'quiet'} icon={Smartphone} aria-pressed={phone} onClick={() => setPhone(true)}>Phone</Button>
                  </div>
                  <Preview {...look} phone={phone} />
                </div>
              ),
            },
          ]}
        />
      ) : <Preview {...look} />}
      {dialog === 'publish' && <PublishDialog form={form} onDone={replace} onClose={() => setDialog(null)} />}
      {dialog === 'end' && <EndDialog form={form} onDone={replace} onClose={() => setDialog(null)} />}
      {dialog === 'delete' && <DeleteDialog form={form} onDone={() => navigate('/dashboard/forms')} onClose={() => setDialog(null)} />}
    </div>
  );
}

/** Finds the form at ?draft=, or makes one from the template at ?start=. */
function Opened({ draftId, start, onCreated }) {
  const fresh = useMemo(() => {
    const template = !draftId && TEMPLATES.find((t) => t.id === start);
    return template ? { title: template.title, templateType: template.id, status: 'draft', config: {}, blocks: template.blocks() } : null;
    // Only at the start: the address changes when the form is stored for the first time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [form, setForm] = useState(fresh);
  const [failed, setFailed] = useState(null);
  const load = useCallback(() => {
    api('/drafts').then(({ drafts }) => { const found = drafts.find((d) => d.draftId === draftId); if (found) setForm(found); else setFailed(404); }, (e) => setFailed(e.message));
  }, [draftId]);
  useEffect(() => { if (!fresh) load(); }, [fresh, load]);

  if (form) return <Editor form={form} onCreated={onCreated} />;
  const all = <Button to="/dashboard/forms">All forms</Button>;
  if (failed === 404) return <EmptyState level={1} icon={FileQuestion} title="This form does not exist" action={all}>It may have been deleted, or it belongs to another account.</EmptyState>;
  if (failed) return <EmptyState level={1} tone="bad" title="The form could not be loaded" action={<Button onClick={() => { setFailed(null); load(); }}>Try again</Button>}>{failed}</EmptyState>;
  return <><PageHeader title="Form builder" /><Skeleton label="Loading the form" lines={6} /></>;
}

export default function FormBuilderPage() {
  const [params, setParams] = useSearchParams();
  const [draftId, start] = [params.get('draft'), params.get('start')];
  // A new form gets its address when it is first saved. The editor stays open meanwhile.
  const [created, setCreated] = useState(null);
  if (!draftId && !TEMPLATES.some((t) => t.id === start)) {
    return <div className="ui-stack"><PageHeader title="Form builder" description="Choose where to start. You can change everything." /><StartChoices /></div>;
  }
  const own = draftId || `new ${start}`;
  return (
    <Opened
      key={draftId && created?.id === draftId ? created.key : own} draftId={draftId} start={start}
      onCreated={(id) => { setCreated({ id, key: own }); setParams({ draft: id }, { replace: true }); }}
    />
  );
}
