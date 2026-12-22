// One way to ask and one way to tell, used instead of the browser's own
// confirm() and alert(). components/Feedback.jsx draws them.
let state = { question: null, messages: [] };
let nextId = 1;
const listeners = new Set();

const update = (changes) => {
  state = { ...state, ...changes };
  listeners.forEach((listener) => listener());
};

export const feedbackStore = {
  subscribe: (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  get: () => state,
};

/** Asks before something that matters. Resolves to true or false. */
export const confirmAction = ({ title, message, confirmLabel, danger = true }) => new Promise((resolve) => {
  state.question?.answer(false);
  update({
    question: {
      title, message, confirmLabel, danger,
      answer: (value) => { update({ question: null }); resolve(value); },
    },
  });
});

export const dismiss = (id) => update({ messages: state.messages.filter((message) => message.id !== id) });

const show = (kind, text) => {
  // The same message again replaces the old one instead of piling up, and once
  // something works, the error from the earlier try is no longer true.
  const messages = state.messages.filter((message) => message.text !== text && !(kind === 'success' && message.kind === 'error'));
  const id = nextId++;
  update({ messages: [...messages, { id, kind, text }].slice(-3) });
  // Errors stay until closed, so nobody has to read them in a hurry.
  if (kind === 'success') setTimeout(() => dismiss(id), 6000);
};

export const showError = (text) => show('error', text);
export const showSuccess = (text) => show('success', text);
