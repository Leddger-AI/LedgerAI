import { useState } from 'react';
import { Button, Field } from '../ui';
import './account.css';

/** A password that can be shown while typing, so long ones are no trouble on a phone. */
export default function PasswordField(props) {
  const [shown, setShown] = useState(false);
  return (
    <div className="account-password">
      <Field {...props} type={shown ? 'text' : 'password'} />
      <Button kind="quiet" className="account-show" aria-pressed={shown} aria-label="Show what is typed" onClick={() => setShown(!shown)}>{shown ? 'Hide' : 'Show'}</Button>
    </div>
  );
}
