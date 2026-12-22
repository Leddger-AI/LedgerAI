import { useSyncExternalStore } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { dismiss, feedbackStore } from '../utils/feedback.js';
import Modal, { CloseButton } from './Modal.jsx';
import './Feedback.css';

/** Draws confirmAction(), showError() and showSuccess(). Rendered once, in main.jsx. */
export default function Feedback() {
  const { question, messages } = useSyncExternalStore(feedbackStore.subscribe, feedbackStore.get);
  return (
    <>
      <div className="message-bar" role="status">
        {messages.map(({ id, kind, text }) => (
          <div key={id} className={`message ${kind}`}>
            {kind === 'error' ? <AlertTriangle size={18} aria-label="Error" /> : <CheckCircle2 size={18} aria-hidden />}
            <p>{text}</p>
            <CloseButton size={16} onClick={() => dismiss(id)} aria-label="Dismiss message" />
          </div>
        ))}
      </div>
      {question && (
        <Modal label={question.title} onClose={() => question.answer(false)}>
          <div className="confirm-box">
            <h2>{question.title}</h2>
            <p>{question.message}</p>
            <div className="confirm-actions">
              <button type="button" data-autofocus onClick={() => question.answer(false)}>Cancel</button>
              <button type="button" className={question.danger ? 'danger' : 'primary'} onClick={() => question.answer(true)}>{question.confirmLabel}</button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
