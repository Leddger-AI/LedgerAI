import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import { Bold, Italic, Link2, List, ListOrdered } from 'lucide-react';
import { Button, Card, Dialog, Field } from '../ui';
import { normHeader } from '../utils/templateBind.js';
import { ALWAYS } from './people.js';
import { checkMessage, isEmpty, plainSpaces, wordsOf } from './emailModel.js';
import './email.css';

// What may come in with pasted text: its structure, not the other page's design.
const PASTED = { ALLOWED_TAGS: ['p', 'div', 'br', 'b', 'strong', 'i', 'em', 'u', 'a', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'blockquote'], ALLOWED_ATTR: ['href'] };
const VARIABLE = /{{\s*[^{}]+?\s*}}/g;

/** Colours {{variables}} without touching the text itself, in browsers that can. */
function markVariables(root) {
  if (!window.CSS?.highlights || !window.Highlight) return;
  const ranges = [];
  const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    for (const { index, 0: { length } } of texts.currentNode.data.matchAll(VARIABLE)) {
      const range = new Range();
      range.setStart(texts.currentNode, index);
      range.setEnd(texts.currentNode, index + length);
      ranges.push(range);
    }
  }
  CSS.highlights.set('email-variables', new window.Highlight(...ranges));
}

function LinkDialog({ onDone, onClose }) {
  const [address, setAddress] = useState('');
  const [error, setError] = useState(null);
  const done = (e) => {
    e.preventDefault();
    const text = address.trim();
    const full = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : text.includes('@') ? `mailto:${text}` : `https://${text}`;
    if (!/^(https?:\/\/[^\s/]+\.[^\s]+|mailto:[^\s@]+@[^\s@]+)$/i.test(full)) { setError('Enter a web address such as example.com/jobs, or an email address.'); return; }
    onDone(full);
  };
  return (
    <Dialog title="Add a link" onClose={onClose}>
      <form className="ui-stack" noValidate onSubmit={done}>
        <Field label="Leads to" value={address} error={error} placeholder="https://" onChange={(e) => setAddress(e.target.value)} data-autofocus />
        <div className="ui-dialog-actions"><Button onClick={onClose}>Cancel</Button><Button type="submit" kind="primary">Add link</Button></div>
      </form>
    </Dialog>
  );
}

const TOOLS = [
  { command: 'bold', label: 'Bold', icon: Bold }, { command: 'italic', label: 'Italic', icon: Italic },
  { command: 'insertUnorderedList', label: 'Bulleted list', icon: List }, { command: 'insertOrderedList', label: 'Numbered list', icon: ListOrdered },
];

/** The text of the email. The browser edits it; `insert` puts text where the caret was. */
function Editor({ value, onChange, insertRef, onFocus }) {
  const id = useId();
  const root = useRef(null);
  const caret = useRef(null);
  const [active, setActive] = useState([]);
  const [linking, setLinking] = useState(false);
  const [empty, setEmpty] = useState(() => isEmpty(value));

  const changed = useCallback(() => {
    const html = root.current.innerHTML;
    setEmpty(isEmpty(html));
    markVariables(root.current);
    onChange(plainSpaces(html));
  }, [onChange]);

  // Only when it opens: afterwards the browser owns this text.
  useEffect(() => {
    root.current.innerHTML = DOMPurify.sanitize(value) || '<p><br></p>';
    document.execCommand('defaultParagraphSeparator', false, 'p');
    markVariables(root.current);
    return () => window.CSS?.highlights?.delete('email-variables');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const look = () => {
      const selection = window.getSelection();
      if (!selection.rangeCount || !root.current?.contains(selection.anchorNode)) return;
      caret.current = selection.getRangeAt(0).cloneRange();
      setActive(TOOLS.filter((t) => document.queryCommandState(t.command)).map((t) => t.command));
    };
    document.addEventListener('selectionchange', look);
    return () => document.removeEventListener('selectionchange', look);
  }, []);

  const run = (command, argument) => {
    root.current.focus();
    const selection = window.getSelection();
    if (caret.current && root.current.contains(caret.current.startContainer)) {
      selection.removeAllRanges();
      selection.addRange(caret.current);
    } else {
      selection.selectAllChildren(root.current.lastElementChild || root.current);
      selection.collapseToEnd();
    }
    document.execCommand(command, false, argument);
    changed();
  };
  useEffect(() => { insertRef.current = (text) => run('insertText', text); });

  const link = (address) => {
    setLinking(false);
    // After the dialog has given the focus back.
    requestAnimationFrame(() => {
      if (caret.current && !caret.current.collapsed) run('createLink', address);
      else {
        const a = Object.assign(document.createElement('a'), { href: address, textContent: address.replace(/^mailto:/, '') });
        run('insertHTML', `${a.outerHTML}&nbsp;`);
      }
    });
  };
  const paste = (e) => {
    const html = e.clipboardData.getData('text/html');
    if (!html) return; // plain text: the browser does it right
    e.preventDefault();
    document.execCommand('insertHTML', false, DOMPurify.sanitize(html, PASTED));
  };

  return (
    <div className="em-editor">
      <span id={id} className="ui-label">Message</span>
      <div>
        <div className="em-tools" role="group" aria-label="Text style">
          {TOOLS.map((t) => (
            <Button key={t.command} kind="quiet" icon={t.icon} iconOnly label={t.label} aria-pressed={active.includes(t.command)} onMouseDown={(e) => e.preventDefault()} onClick={() => run(t.command)} />
          ))}
          <Button kind="quiet" icon={Link2} iconOnly label="Add a link" onMouseDown={(e) => e.preventDefault()} onClick={() => setLinking(true)} />
        </div>
        <div
          ref={root} className="em-body" contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-labelledby={id}
          data-empty={empty || undefined} data-placeholder="Write your message" onInput={changed} onPaste={paste} onFocus={onFocus}
        />
      </div>
      {linking && <LinkDialog onDone={link} onClose={() => setLinking(false)} />}
    </div>
  );
}

export default function MessageStep({ edit, setEdit, columns }) {
  const subject = useRef(null);
  const intoBody = useRef(null);
  const inSubject = useRef(false);
  const check = useMemo(() => checkMessage(edit), [edit]);
  const setBody = useCallback((bodyHtml) => setEdit((e) => (e.bodyHtml === bodyHtml ? e : { ...e, bodyHtml })), [setEdit]);

  // Always useful ones, then the columns of the chosen list, then what is in use already.
  const offers = new Map(ALWAYS.map((v) => [v.id, v.label]));
  columns.forEach((c) => { const id = normHeader(c); if (id && !offers.has(id)) offers.set(id, c); });
  check.variables.forEach((id) => { if (!offers.has(id)) offers.set(id, wordsOf(id)); });

  const insert = (id) => {
    if (!inSubject.current) { intoBody.current(`{{${id}}}`); return; }
    const input = subject.current.querySelector('input');
    input.focus();
    input.setRangeText(`{{${id}}}`, input.selectionStart, input.selectionEnd, 'end');
    setEdit((e) => ({ ...e, subject: input.value }));
  };
  const facts = [
    ['Words', check.words.toLocaleString('en-US')],
    ['Time to read', check.seconds < 60 ? `${check.seconds} s` : `${Math.round(check.seconds / 60)} min`],
    ['Links', check.links],
    ['Personal details', check.variables.length],
  ];

  return (
    <div className="em-side">
      <div className="ui-stack">
        <div ref={subject} onFocus={() => { inSubject.current = true; }}>
          <Field
            label="Subject" maxLength={200} value={edit.subject} onChange={(e) => setEdit((now) => ({ ...now, subject: e.target.value }))}
            hint={check.subjectLength > 60 ? `${check.subjectLength} characters. Phones cut off long subjects, so start with what matters.` : undefined}
          />
        </div>
        <Editor value={edit.bodyHtml} onChange={setBody} insertRef={intoBody} onFocus={() => { inSubject.current = false; }} />
      </div>
      <div className="ui-stack">
        <Card title="Make it personal">
          <p className="ui-note" style={{ marginBottom: 'var(--space-3)' }}>Click a detail to put it where your cursor is. Everybody gets their own.</p>
          <div className="em-chips">
            {[...offers].map(([id, label]) => <Button key={id} aria-label={`Insert ${label}`} onMouseDown={(e) => e.preventDefault()} onClick={() => insert(id)}>{label}</Button>)}
          </div>
          <p className="ui-note" style={{ marginTop: 'var(--space-3)' }}>The columns of your list appear here when you have chosen the people.</p>
        </Card>
        <Card title="Your message in numbers">
          <dl className="em-facts">{facts.map(([name, value]) => <div key={name} style={{ display: 'contents' }}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
          {check.filtered.length > 0 && <p className="ui-note" style={{ marginTop: 'var(--space-3)' }}>Spam filters often react to: {check.filtered.join(', ')}.</p>}
        </Card>
      </div>
    </div>
  );
}
