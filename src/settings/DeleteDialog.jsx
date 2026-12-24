import { useEffect, useState } from 'react';
import { api } from '../utils/api.js';
import { Button, Dialog, Field } from '../ui';

const AGAIN_AFTER = 60; // seconds, the same wait the server asks for

/** Seconds left until `time`, counting down. */
function useWait(time) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.ceil((time - Date.now()) / 1000)));
    const timer = setInterval(tick, 1000);
    tick();
    return () => clearInterval(timer);
  }, [time]);
  return left;
}

/**
 * Deletes everything, or the account too, in three steps: what goes, whose it
 * is, and a code from the person's inbox. `done` is what the last screen says.
 */
export default function DeleteDialog({ title, action, path, kind, email, children, done, onDeleted, onClose }) {
  const [step, setStep] = useState('read'); // read, email, code, done
  const [typed, setTyped] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [nextCode, setNextCode] = useState(0);
  const wait = useWait(nextCode);

  const run = async (work) => {
    setBusy(true);
    setError(null);
    try { await work(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const sendCode = () => run(async () => {
    await api('/user/send-otp', { method: 'POST', body: { action: kind } });
    setNextCode(Date.now() + AGAIN_AFTER * 1000);
    setCode('');
    setStep('code');
  });
  const checkEmail = (e) => {
    e.preventDefault();
    if (typed.trim().toLowerCase() !== email.toLowerCase()) { setError(`Type ${email} to go on.`); return; }
    sendCode();
  };
  const remove = (e) => {
    e.preventDefault();
    if (code.length !== 6) { setError('Type the 6 numbers from the email.'); return; }
    run(async () => {
      await api(path, { method: 'DELETE', body: { confirmEmail: email, otp: code } });
      setStep('done');
    });
  };

  if (step === 'done') {
    return <Dialog title={done.title} onClose={onDeleted} actions={<Button kind="primary" onClick={onDeleted} data-autofocus>{done.action}</Button>}><p className="set-text">{done.text}</p></Dialog>;
  }
  const cancel = <Button onClick={onClose} disabled={busy} data-autofocus={step === 'read' ? true : undefined}>Cancel</Button>;
  return (
    <Dialog key={step} title={title} onClose={onClose} busy={busy} error={error}>
      {step === 'read' && (
        <div className="ui-stack">
          {children}
          <div className="ui-dialog-actions">{cancel}<Button onClick={() => setStep('email')}>Continue</Button></div>
        </div>
      )}
      {step === 'email' && (
        <form className="ui-stack" onSubmit={checkEmail} noValidate>
          <Field label={`Type ${email}`} type="email" autoComplete="off" value={typed} onChange={(e) => { setTyped(e.target.value); setError(null); }} hint="Then we send a code to this address, to be sure that it is you." data-autofocus />
          <div className="ui-dialog-actions">{cancel}<Button type="submit" busy={busy}>Send me a code</Button></div>
        </form>
      )}
      {step === 'code' && (
        <form className="ui-stack" onSubmit={remove} noValidate>
          <Field label="Code from the email" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setError(null); }} hint={`Sent to ${email}. Look in your spam folder too.`} data-autofocus />
          <span><Button kind="quiet" disabled={busy || wait > 0} onClick={sendCode}>{wait > 0 ? `Send another code in ${wait} s` : 'Send another code'}</Button></span>
          <div className="ui-dialog-actions">{cancel}<Button type="submit" kind="danger" busy={busy}>{action}</Button></div>
        </form>
      )}
    </Dialog>
  );
}
