import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Link2, LockKeyhole, Plus, RefreshCw } from 'lucide-react';
import { Badge, Button, EmptyState, PageHeader, Select, Skeleton, Table, Tabs } from '../ui';
import ApplicationPanel from '../applications/ApplicationPanel.jsx';
import LinkEditor from '../applications/LinkEditor.jsx';
import { LoadKeys, MissingKeys } from '../applications/KeyStep.jsx';
import { copyLink, readApplication, titleOf } from '../applications/applicationModel.js';
import { shortDate } from '../app/hiring.js';
import { keysFor, openAnswers } from '../utils/portalCrypto.js';
import { useApi } from '../utils/useApi.js';
import './time.css';
import '../applications/applications.css';

const HERE = '/dashboard/applications';
const versionOf = (a) => `${a.id}:${a.submittedAt}`;

/** Opens every application whose key is here. { [version]: { opened } or { broken } }, or null while the first are being opened. */
function useOpened(applications, keys) {
  const [done, setDone] = useState({});
  const started = useRef(new Set());
  useEffect(() => {
    const todo = (applications || []).filter((a) => keys[a.code] && !started.current.has(versionOf(a)));
    todo.forEach((a) => started.current.add(versionOf(a)));
    if (!todo.length) return;
    Promise.all(todo.map((a) => openAnswers(keys[a.code], a).then((data) => ({ opened: readApplication(data) }), () => ({ broken: true })).then((result) => [versionOf(a), result])))
      .then((results) => setDone((d) => ({ ...d, ...Object.fromEntries(results) })));
  }, [applications, keys]);
  return done;
}

const stateOf = (link, hasKey) => {
  if (!hasKey) return { tone: 'warn', label: 'Key missing here' };
  if (!link.keySavedAt) return { tone: 'warn', label: 'Key not saved' };
  return link.closed ? { tone: 'plain', label: 'Closed' } : { tone: 'good', label: 'Open' };
};

/** Applications that only the recruiter's browser can open. ?link=<code> or new shows a link, ?application=<id> an application. */
export default function ApplicationsPage() {
  const [params, setParams] = useSearchParams();
  const codes = useApi('/recruiter/codes');
  const inbox = useApi('/recruiter/submissions');
  const [links, setLinks] = useState(null);
  const [keyRound, setKeyRound] = useState(0);
  const [gone, setGone] = useState(() => new Set());
  useEffect(() => { if (codes.data) setLinks(codes.data.codes); }, [codes.data]);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyRound says that the browser's keys changed
  const keys = useMemo(() => keysFor(links || []), [links, keyRound]);
  const newKeys = useCallback(() => setKeyRound((n) => n + 1), []);
  const applications = useMemo(() => inbox.data?.submissions.filter((a) => !gone.has(a.id)), [inbox.data, gone]);
  const done = useOpened(applications, keys);

  const go = (changes) => setParams((now) => {
    const next = new URLSearchParams(now);
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    return next;
  });
  const put = (changed) => setLinks((all) => all.map((l) => changed.find((c) => c.code === l.code) || l));
  const linkAt = (code) => links?.find((l) => l.code === code);
  const refresh = () => { codes.reload(); inbox.reload(); };

  const failed = (!links && codes.failed) || (!inbox.data && inbox.failed);
  const editing = params.get('link');
  if (!failed && links && (editing === 'new' || linkAt(editing))) {
    const link = linkAt(editing);
    return (
      <LinkEditor
        key={link?.code || 'new'} link={link} openable={links.filter((l) => keys[l.code])} onChange={put} onKeys={newKeys}
        onSaved={(saved) => { if (link) put([saved]); else { setLinks((all) => [saved, ...all]); setParams({ link: saved.code }, { replace: true }); } }}
        onDeleted={({ code }) => { setParams({ tab: 'links' }, { replace: true }); setLinks((all) => all.filter((l) => l.code !== code)); inbox.reload(); }}
      />
    );
  }

  let content;
  if (failed) content = <EmptyState tone="bad" title="The applications could not be loaded" action={<Button onClick={refresh}>Try again</Button>}>{failed}</EmptyState>;
  else if (!links || !applications) content = <Skeleton label="Loading applications" lines={6} />;
  else if (!links.length) {
    content = (
      <EmptyState icon={LockKeyhole} title="Collect applications nobody else can read" action={<Button kind="primary" icon={Plus} to={`${HERE}?link=new`}>Make a link</Button>}>
        Candidates answer your questions and add a resume. Their device encrypts everything before it is sent, and only your key opens it.
      </EmptyState>
    );
  } else {
    const only = linkAt(params.get('for')) ? params.get('for') : '';
    const shown = applications.filter((a) => !only || a.code === only);
    const locked = shown.filter((a) => !keys[a.code]);
    const nameOf = (a) => {
      const { opened, broken } = done[versionOf(a)] || {};
      if (opened) return opened.name || 'Name not given';
      return broken ? 'Cannot be opened' : keys[a.code] ? 'Opening…' : 'Locked';
    };
    const received = !applications.length ? (
      <EmptyState icon={Link2} title="No applications yet" action={<Button to={`${HERE}?tab=links`}>See your links</Button>}>Share a link. What candidates send appears here.</EmptyState>
    ) : (
      <div className="ui-stack">
        {locked.length > 0 && <MissingKeys count={locked.length} links={links} onLoaded={newKeys} />}
        {links.length > 1 && <Select className="app-filter" label="Applied for" value={only} options={[{ value: '', label: 'All links' }, ...links.map((l) => ({ value: l.code, label: titleOf(l) }))]} onChange={(e) => go({ for: e.target.value })} />}
        {shown.length === 0 ? <EmptyState title="Nobody applied with this link yet" /> : (
          <Table
            caption="Applications, newest first" rows={shown} getKey={(a) => a.id}
            columns={[
              { key: 'who', label: 'Candidate', render: (a) => <span className="time-row-text"><span><Link className="ui-link" to={`?${new URLSearchParams({ ...Object.fromEntries(params), application: a.id })}`}>{nameOf(a)}</Link></span>{done[versionOf(a)]?.opened?.email && <span className="time-under">{done[versionOf(a)].opened.email}</span>}</span> },
              { key: 'for', label: 'Applied for', phone: false, render: (a) => titleOf(linkAt(a.code)) },
              { key: 'resume', label: 'Resume', tight: true, phone: false, render: (a) => (a.resume ? 'PDF' : '–') },
              { key: 'when', label: 'Received', tight: true, render: (a) => shortDate(a.submittedAt) },
            ]}
          />
        )}
        {applications.length >= 500 && <p className="ui-note">These are the 500 newest applications.</p>}
      </div>
    );
    const missing = links.some((l) => !keys[l.code]);
    const list = (
      <div className="ui-stack">
        <Table
          caption="Your links, newest first" rows={links} getKey={(l) => l.code}
          columns={[
            { key: 'title', label: 'Applying for', render: (l) => <Link className="ui-link" to={`${HERE}?link=${l.code}`}>{titleOf(l)}</Link> },
            { key: 'n', label: 'Applications', number: true, phone: false, render: (l) => applications.filter((a) => a.code === l.code).length || l.submissions },
            { key: 'state', label: 'State', tight: true, render: (l) => { const s = stateOf(l, Boolean(keys[l.code])); return <Badge tone={s.tone}>{s.label}</Badge>; } },
            { key: 'copy', label: 'Share', hideLabel: true, tight: true, render: (l) => (l.keySavedAt && !l.closed ? <Button kind="quiet" icon={Link2} aria-label={`Copy the link of ${titleOf(l)}`} onClick={() => copyLink(l)}>Copy</Button> : null) },
          ]}
        />
        {missing && <div className="app-notice"><span>Links whose key is missing here were made in another browser. Load the key file you saved there.</span><LoadKeys links={links} onLoaded={newKeys} /></div>}
      </div>
    );
    content = (
      <Tabs
        label="Private applications" value={params.get('tab') === 'links' ? 'links' : 'received'} onChange={(id) => go({ tab: id === 'links' ? id : null })}
        tabs={[{ id: 'received', label: `Applications (${applications.length})`, content: received }, { id: 'links', label: `Links (${links.length})`, content: list }]}
      />
    );
  }

  const open = applications?.find((a) => a.id === params.get('application'));
  return (
    <div className="ui-stack">
      <PageHeader
        title="Private applications" description="Encrypted on the candidate’s device. Only your key opens them."
        actions={links?.length > 0 && <><Button icon={RefreshCw} onClick={refresh}>Refresh</Button><Button kind="primary" icon={Plus} to={`${HERE}?link=new`}>New link</Button></>}
      />
      {content}
      {open && links && (
        <ApplicationPanel
          key={versionOf(open)} application={open} {...done[versionOf(open)]} link={linkAt(open.code)} privateKey={keys[open.code]} onKeys={newKeys}
          onDeleted={({ id }) => { setGone((g) => new Set(g).add(id)); go({ application: null }); }} onClose={() => go({ application: null })}
        />
      )}
    </div>
  );
}
