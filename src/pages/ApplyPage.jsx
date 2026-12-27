import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { KeyRound, Lock, LockKeyhole, UserRound } from 'lucide-react';
import { Confirm, toast } from '../ui';
import FormPaper from '../forms/FormPaper.jsx';
import { Loading, Notice, Sent } from '../forms/Notice.jsx';
import { forgetAnswers, keepAnswers, keptAnswers } from '../forms/answers.js';
import { questionsOf } from '../applications/applicationModel.js';
import { CODE, forgetApply, rememberApply } from '../utils/applyReturn.js';
import { encryptForRecruiter } from '../utils/portalCrypto.js';
import { api } from '../utils/api.js';
import { wakeServer } from '../utils/server.js';
import { moment } from '../forms/formState.js';
import '../forms/forms.css';
import './apply.css';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const Sealed = ({ children }) => <p className="form-lock"><Lock size={16} aria-hidden="true" /><span>{children}</span></p>;
const Foot = () => (
  <footer className="form-foot">
    <p>Only apply if you know who sent you this link, and never write passwords or card numbers here.</p>
    <p>Made with LedgerAI · <Link to="/privacy" target="_blank">Privacy</Link></p>
  </footer>
);

/** What this page is about, beside the box in which something is done. */
const About = ({ title, children }) => <div className="apply-about"><h1 className="form-paper-title">{title}</h1>{children}</div>;
const STEPS = [
  { icon: KeyRound, title: 'Enter your code', text: 'The recruiter sent it to you. It opens their questions.' },
  { icon: UserRound, title: 'Sign in', text: 'With a free account you can change your application or take it back later.' },
  { icon: LockKeyhole, title: 'Answer in private', text: 'Your device encrypts your answers. Only the recruiter can open them.' },
];

/** For somebody who got a code instead of a link. */
function EnterCode() {
  const navigate = useNavigate();
  const [typed, setTyped] = useState('');
  const [error, setError] = useState(null);
  useEffect(wakeServer, []);
  const go = (e) => {
    e.preventDefault();
    // People paste the whole link too.
    const code = /REC-?[A-Z2-9]{10}(?![A-Z2-9])/.exec(typed.toUpperCase().replace(/\s/g, ''))?.[0].replace(/^REC-?/, 'REC-');
    if (code) navigate(`/apply/${code}`);
    else setError('Codes look like REC- followed by 10 letters or digits.');
  };
  return (
    <main className="form-page apply-two">
      <About title="Apply with a code">
        <p>Enter the code you got from the recruiter. If you got a link, open the link instead.</p>
        <ol className="apply-steps">
          {STEPS.map(({ icon: Icon, title, text }) => <li key={title}><span className="apply-mark"><Icon size={20} aria-hidden="true" /></span><div><strong>{title}</strong><p>{text}</p></div></li>)}
        </ol>
      </About>
      <div className="form-paper">
        <form className="form-grid-2" noValidate onSubmit={go}>
          <div className="form-field full">
            <label className="form-label" htmlFor="code">Code</label>
            {error && <p id="code-error" className="form-error" role="alert">{error}</p>}
            <input
              id="code" className="form-input" autoCapitalize="characters" autoComplete="off" spellCheck="false" placeholder="REC-…" value={typed}
              aria-invalid={error ? true : undefined} aria-describedby={error ? 'code-error' : undefined} onChange={(e) => { setTyped(e.target.value); setError(null); }}
            />
          </div>
          <div className="form-end"><button type="submit" className="form-btn">Continue</button></div>
        </form>
        <Foot />
      </div>
    </main>
  );
}

/** Before signing in: who asks for what, and why an account is needed. */
function SignInFirst({ form, title }) {
  const navigate = useNavigate();
  const go = (to) => () => { rememberApply(form.code); navigate(to); };
  return (
    <main className="form-page apply-two">
      <About title={title}>
        {form.formConfig.recruiterNotes && <p className="form-intro">{form.formConfig.recruiterNotes}</p>}
        <Sealed>Your answers{form.formConfig.requestResume && ' and your resume'} are encrypted on your device. Only the person who made this link can open them.</Sealed>
      </About>
      <div className="form-paper">
        <h2 className="canvas-heading">What you will be asked</h2>
        <ul className="form-asks">{questionsOf(form.formConfig).map((q) => <li key={q.id}>{q.label}{q.type === 'pdf' && ' (PDF, at most 2 MB)'}{!q.required && ', if you like'}</li>)}</ul>
        <p>You need a free LedgerAI account, so that you can change your application or take it back later. After signing in you come back here.</p>
        <button type="button" className="form-btn" onClick={go('/login')}>Sign in to apply</button>
        <button type="button" className="form-second" onClick={go('/login?new')}>Create an account</button>
        <Foot />
      </div>
    </main>
  );
}

function TakeBack({ code, onDone }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button type="button" className="form-second" onClick={() => setAsking(true)}>Take my application back</button>
      {asking && (
        <Confirm
          title="Take your application back?" action="Take it back" onClose={() => setAsking(false)}
          run={async () => { await api(`/recruiter/codes/${code}/submissions/mine`, { method: 'DELETE' }); toast('Your application was deleted.'); onDone(); }}
        >
          <p>It is deleted here. The recruiter may already have read it, or saved your resume.</p>
        </Confirm>
      )}
    </>
  );
}

function Application({ form, title, user }) {
  const { code } = form;
  const known = user.displayName === user.email ? '' : user.displayName;
  const questions = useMemo(() => questionsOf(form.formConfig, { name: known, email: user.email }), [form, known, user.email]);
  const keptAs = `${code}:${user.id}`;
  const [kept, setKept] = useState(() => keptAnswers(keptAs, questions));
  const [sent, setSent] = useState(null);
  const [before, setBefore] = useState(null); // when they applied earlier
  useEffect(() => {
    forgetApply();
    api(`/recruiter/codes/${code}/submissions/mine`).then((r) => setBefore(r.submittedAt), () => {}); // applying works without knowing it
  }, [code]);

  const send = async ({ resume, ...answers }) => {
    let sealed;
    try {
      sealed = await encryptForRecruiter(form.publicKey, { ...answers, ...(resume && { resumeName: resume.name }) }, resume);
    } catch {
      throw new Error('Your application could not be encrypted, so nothing was sent. If you moved or changed the resume, choose it again.');
    }
    let answer;
    try {
      answer = await api(`/recruiter/codes/${code}/submissions`, { method: 'POST', body: sealed });
    } catch (e) {
      throw new Error(`Your application was not sent. ${e.message} Your answers are still here.`, { cause: e });
    }
    forgetAnswers(keptAs);
    setBefore(answer.submittedAt);
    setSent({ ...answers, resume });
  };

  if (sent) {
    return (
      <Sent title="Your application was sent" questions={questions} answers={sent}>
        <p>It was encrypted on your device and arrived {moment(before)}. Only the person who made the link can open it, and they can answer you at {sent.email}.</p>
        <p>
          <button type="button" className="form-second" onClick={() => { const { resume: _, ...rest } = sent; setKept(rest); setSent(null); }}>Change it and send again</button>
          <br />
          <TakeBack code={code} onDone={() => { setSent(null); setKept(null); setBefore(null); }} />
        </p>
      </Sent>
    );
  }
  return (
    <main className="form-page">
      <FormPaper
        title={title} questions={questions} kept={kept} onValues={(values) => keepAnswers(keptAs, values)} onSend={send} sendLabel="Send application"
        intro={(
          <>
            {form.formConfig.recruiterNotes && <p className="form-intro">{form.formConfig.recruiterNotes}</p>}
            <Sealed>Your answers{form.formConfig.requestResume && ' and your resume'} are encrypted on your device before they are sent. Only the person who made this link can open them, LedgerAI cannot.</Sealed>
            {before && <div className="form-note" role="status"><span>You applied {moment(before)}. Sending again replaces that application. The form starts empty, because LedgerAI cannot read what you sent.</span><TakeBack code={code} onDone={() => setBefore(null)} /></div>}
          </>
        )}
      >
        <Foot />
      </FormPaper>
    </main>
  );
}

/** /apply/<code>: a candidate applies, and only the recruiter can read it. Without a code it asks for one. */
export default function ApplyPage(props) {
  return (
    <div className="apply">
      <header className="apply-top"><a className="apply-brand" href="/"><img src="/logo.webp" alt="" width="36" height="36" />LedgerAI</a></header>
      <Content {...props} />
    </div>
  );
}

function Content({ user, authReady }) {
  const params = useParams();
  const code = params.code?.toUpperCase();
  const [state, setState] = useState({});
  const load = useCallback(async () => {
    if (!CODE.test(code)) return;
    setState({});
    try {
      const response = await fetch(`${API_BASE_URL}/api/recruiter/codes/${code}`, { cache: 'no-store' });
      if (response.ok) setState({ form: await response.json() });
      else setState({ missing: response.status === 404, failed: true });
    } catch { setState({ failed: true }); }
  }, [code]);
  useEffect(() => { load(); }, [load]);

  const { form, failed } = state;
  const title = form?.title ? `Apply: ${form.title}` : 'Apply';
  useEffect(() => { document.title = `${title} · LedgerAI`; return () => { document.title = 'LedgerAI'; }; }, [title]);

  if (!params.code) return <EnterCode />;
  if (!CODE.test(code) || state.missing) return <Notice key="missing" title="This link does not work"><p>Check that the whole link or code was copied, or ask the person who sent it for a new one.</p><p><Link to="/apply">Enter a code</Link></p></Notice>;
  if (failed) return <Notice key="failed" title="The application could not be loaded"><p>Check your connection. The server can also need a minute to wake up.</p><button type="button" className="form-btn" onClick={load}>Try again</button></Notice>;
  if (!form || !authReady) return <Loading>Loading the application…</Loading>;
  if (form.closed) return <Notice key="closed" title="This application is closed"><p>{form.title && `“${form.title}” `}{form.title ? 'takes' : 'It takes'} no more applications. Ask the person who sent you the link if you can still take part.</p></Notice>;
  return user ? <Application key={user.id} form={form} title={title} user={user} /> : <SignInFirst form={form} title={title} />;
}
