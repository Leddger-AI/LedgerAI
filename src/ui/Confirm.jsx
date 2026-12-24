import { useState } from 'react';
import Button from './Button.jsx';
import { Dialog } from './Dialog.jsx';

/** Asks before something that cannot be undone. `action` names it; run() does it, and an error stays readable. */
export default function Confirm({ title, children, action, keep = 'Cancel', kind = 'danger', disabled, run, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const go = async () => {
    setBusy(true);
    setError(null);
    try { await run(); onClose(); } catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <Dialog
      title={title} onClose={onClose} busy={busy} error={error}
      actions={<><Button data-autofocus onClick={onClose} disabled={busy}>{keep}</Button><Button kind={kind} busy={busy} disabled={disabled} onClick={go}>{action}</Button></>}
    >
      {children}
    </Dialog>
  );
}
