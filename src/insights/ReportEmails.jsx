import { useState } from 'react';
import { Pause, Play, Plus, Trash2 } from 'lucide-react';
import { Badge, Button, Confirm, Dialog, Field, Select, Skeleton, Table, toast } from '../ui';
import { shortDate } from '../app/hiring.js';
import { api } from '../utils/api.js';
import { useApi } from '../utils/useApi.js';

const EVERY = [{ value: 'daily', label: 'Every day' }, { value: 'weekly', label: 'Every week' }, { value: 'monthly', label: 'Every month' }];
const FORMATS = [{ value: 'pdf', label: 'PDF' }, { value: 'csv', label: 'CSV' }, { value: 'json', label: 'JSON' }];
const labelOf = (list, value) => list.find((x) => x.value === value)?.label || value;

function NewReport({ forms, onDone, onClose }) {
  const [about, setAbout] = useState('');
  const [frequency, setFrequency] = useState('weekly');
  const [format, setFormat] = useState('pdf');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [toError, setToError] = useState(null);
  const save = async (e) => {
    e.preventDefault();
    const recipientEmails = to.split(/[\s,;]+/).filter(Boolean);
    const wrong = recipientEmails.find((x) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x));
    setToError(!recipientEmails.length ? 'Enter at least one address.' : wrong ? `${wrong} is not an email address.` : null);
    if (!recipientEmails.length || wrong) return;
    setBusy(true);
    setError(null);
    try {
      const name = about ? forms.find((f) => f.draftId === about).title : 'All forms';
      await api('/analytics/reports', { method: 'POST', body: { name, frequency, format, recipientEmails, scope: about ? 'template' : 'overview', draftId: about || null } });
      toast(`The report is set up. The first one goes out in a ${{ daily: 'day', weekly: 'week', monthly: 'month' }[frequency]}.`);
      onDone();
      onClose();
    } catch (err) { setError(err.message); setBusy(false); }
  };
  return (
    <Dialog title="New report by email" onClose={onClose} busy={busy} error={error}>
      <form className="ui-stack" onSubmit={save} noValidate>
        <Select label="About" value={about} onChange={(e) => setAbout(e.target.value)} options={[{ value: '', label: 'All forms' }, ...forms.map((f) => ({ value: f.draftId, label: f.title }))]} data-autofocus />
        <Select label="How often" value={frequency} onChange={(e) => setFrequency(e.target.value)} options={EVERY} />
        <Select label="File type" value={format} onChange={(e) => setFormat(e.target.value)} options={FORMATS} />
        <Field label="To" value={to} onChange={(e) => setTo(e.target.value)} error={toError} hint="Up to 20 addresses, with commas between them. The report holds the answers people gave, so send it only to those who may read them." inputMode="email" autoComplete="off" />
        <div className="ui-dialog-actions"><Button onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" kind="primary" busy={busy}>Set up</Button></div>
      </form>
    </Dialog>
  );
}

/** Reports that go out by email again and again. */
export default function ReportEmails({ forms }) {
  const { data, failed, reload } = useApi('/analytics/reports');
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(null);
  const setStatus = async (report, status) => {
    setBusy(report._id);
    try {
      await api(`/analytics/reports/${report._id}`, { method: 'PUT', body: { status } });
      reload();
    } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(null); }
  };
  const lastOf = (r) => {
    if (!r.lastRunAt) return 'Not yet';
    return r.lastRunStatus === 'failed' ? <span className="ui-note-bad" title={r.lastRunError || undefined}>Failed {shortDate(r.lastRunAt)}</span> : shortDate(r.lastRunAt);
  };
  return (
    <section className="insights-section" aria-labelledby="emails">
      <div className="insights-head"><h2 id="emails" className="ui-card-title">Reports by email</h2><Button icon={Plus} onClick={() => setDialog('new')}>New report</Button></div>
      {failed && !data ? <p role="alert" className="ui-note ui-note-bad">{failed} <Button onClick={reload}>Try again</Button></p>
        : !data ? <Skeleton label="Loading reports by email" lines={1} />
          : data.reports.length === 0 ? <p>None yet. A report sends these numbers to you or others every day, week or month.</p> : (
            <Table
              caption="Reports by email, newest first" rows={data.reports} getKey={(r) => r._id}
              columns={[
                { key: 'name', label: 'About', render: (r) => <span className="time-row-text"><span>{r.name}</span><span className="time-under">{r.recipientEmails.join(', ')}</span></span> },
                { key: 'every', label: 'How often', render: (r) => `${labelOf(EVERY, r.frequency)}, ${labelOf(FORMATS, r.format)}` },
                { key: 'last', label: 'Last sent', tight: true, phone: false, render: lastOf },
                { key: 'status', label: 'Status', tight: true, phone: false, render: (r) => <Badge tone={r.status === 'active' ? 'good' : 'plain'}>{r.status === 'active' ? 'Active' : 'Paused'}</Badge> },
                {
                  key: 'actions', label: 'Actions', hideLabel: true, tight: true,
                  render: (r) => (
                    <span className="ui-row">
                      {r.status === 'active'
                        ? <Button kind="quiet" icon={Pause} iconOnly label={`Pause ${r.name}`} busy={busy === r._id} onClick={() => setStatus(r, 'paused')} />
                        : <Button kind="quiet" icon={Play} iconOnly label={`Resume ${r.name}`} busy={busy === r._id} onClick={() => setStatus(r, 'active')} />}
                      <Button kind="quiet" icon={Trash2} iconOnly label={`Delete ${r.name}`} onClick={() => setDialog(r)} />
                    </span>
                  ),
                },
              ]}
            />
          )}
      {dialog === 'new' && <NewReport forms={forms} onDone={reload} onClose={() => setDialog(null)} />}
      {dialog?._id && (
        <Confirm title="Delete this report?" action="Delete report" run={async () => { await api(`/analytics/reports/${dialog._id}`, { method: 'DELETE' }); reload(); }} onClose={() => setDialog(null)}>
          <p><strong>{dialog.name}</strong> is no longer sent to {dialog.recipientEmails.join(', ')}.</p>
        </Confirm>
      )}
    </section>
  );
}
