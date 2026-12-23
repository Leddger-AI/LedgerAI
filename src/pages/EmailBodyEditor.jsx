import { useRef, useState, useEffect, useCallback } from 'react';
import Papa from 'papaparse';
import { readWorkbook } from '../utils/readWorkbook';
import {
  AlignLeft, ChevronDown, Bold, Italic, Underline,
  List, ListOrdered, Variable, X, UploadCloud, FileSpreadsheet,
  Cloud, Loader2, FileUp, AlertTriangle, Save, CheckCircle2
} from 'lucide-react';
import { getAuthToken } from '../supabaseAuth';
import { extractVars, normHeader, canonicalizeTemplate } from '../utils/templateBind';
import './EmailBodyEditor.css';
import { PageHeader } from '../ui';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const DEFAULT_VARIABLES = [
  { id: 'company_name', label: '{{company_name}}' },
  { id: 'first_name', label: '{{first_name}}' },
  { id: 'last_name', label: '{{last_name}}' },
  { id: 'email_address', label: '{{email_address}}' },
  { id: 'recent_topic', label: '{{recent_topic}}' },
  { id: 'product_name', label: '{{product_name}}' },
  { id: 'sender_name', label: '{{sender_name}}' },
];

const SignalBars = ({ level }) => {
  // level: 'high' (green, 3 bars), 'med' (yellow, 2 bars), 'low' (red, 1 bar), 'none' (grey, 0 active)
  let color1 = 'var(--line)', color2 = 'var(--line)', color3 = 'var(--line)';
  
  if (level === 'high') { color1 = 'var(--good-bright)'; color2 = 'var(--good-bright)'; color3 = 'var(--good-bright)'; }
  else if (level === 'med') { color1 = 'var(--warn-bright)'; color2 = 'var(--warn-bright)'; }
  else if (level === 'low') { color1 = 'var(--bad-bright)'; }

  return (
    <div className="signal-bars">
      <div className="signal-bar" style={{ backgroundColor: color1 }} />
      <div className="signal-bar" style={{ backgroundColor: color2 }} />
      <div className="signal-bar" style={{ backgroundColor: color3 }} />
    </div>
  );
};

// Words that mail filters often react to. A hint for the writer, not a score.
const SPAM_WORDS = /\b(act now|buy now|cash bonus|click here|free money|guaranteed?|limited time|no risk|urgent|winner|100% free)\b/gi;

export default function EmailBodyEditor() {
  const subjectRef = useRef(null);
  const bodyRef = useRef(null);
  
  const [showVariables, setShowVariables] = useState(false);
  const [savedSelection, setSavedSelection] = useState(null);

  const [variables, setVariables] = useState(DEFAULT_VARIABLES);
  const fileInputRef = useRef(null);

  const [dataSourceTab, setDataSourceTab] = useState('upload');
  const [cloudFiles, setCloudFiles] = useState([]);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudError, setCloudError] = useState(null);
  const [cloudSelectedId, setCloudSelectedId] = useState(null);
  const [cloudImporting, setCloudImporting] = useState(false);
  const [importSource, setImportSource] = useState(null);
  const [dataSourceType, setDataSourceType] = useState('none');
  const [showRosterModal, setShowRosterModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState(null);
  const [savedDraftId, setSavedDraftId] = useState(null);
  const saveTimerRef = useRef(null);

  useEffect(() => () => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
  }, []);

  // Autocomplete + sheet visibility (same engine as Email page)
  const [autoSuggestBody, setAutoSuggestBody] = useState(true);
  const [varFilter, setVarFilter] = useState('');
  const [attachedSheet, setAttachedSheet] = useState(null); // { name, headers, rows|null, valid, invalid }
  const [sheetUnmapped, setSheetUnmapped] = useState([]);
  const typedTokenRef = useRef(''); // text typed to trigger the open suggestion

  const detectBodyToken = () => {
    if (!autoSuggestBody) return;
    try {
      const sel = window.getSelection();
      if (!sel.rangeCount) return;
      const node = sel.anchorNode;
      const text = (node?.textContent || '').slice(0, sel.anchorOffset);
      const brace = /{{([\w.]*)$/.exec(text);
      const word = brace ? null : /([A-Za-z][\w.]{1,})$/.exec(text);
      const q = brace ? brace[1] : word ? word[1] : '';
      typedTokenRef.current = '';
      if (!q) { setVarFilter(''); return; }
      const hit = variables.some(v =>
        v.id.replace(/_/g, '').includes(q.toLowerCase().replace(/_/g, '')) ||
        (v.label || '').toLowerCase().includes(q.toLowerCase())
      );
      if (hit) {
        typedTokenRef.current = brace ? `{{${q}` : q;
        setVarFilter(q);
        setShowVariables(true);
      } else {
        setVarFilter('');
      }
    } catch { /* caret unreadable — ignore */ }
  };

  const handleEditorInput = () => {
    calculateMetrics();
    detectBodyToken();
  };

  // Insight panels (read-only display sources)
  const [senderAccounts, setSenderAccounts] = useState([]);
  const [suppressionCount, setSuppressionCount] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const token = await getAuthToken();
        if (!token) return;
        const [accRes, supRes] = await Promise.all([
          fetch(`${API_BASE_URL}/api/email/accounts`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => null),
          fetch(`${API_BASE_URL}/api/email/suppressions`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => null),
        ]);
        if (cancelled) return;
        if (accRes && accRes.ok) {
          const d = await accRes.json().catch(() => ({}));
          setSenderAccounts(d.accounts || []);
        }
        if (supRes && supRes.ok) {
          const d = await supRes.json().catch(() => ({}));
          setSuppressionCount((d.suppressions || []).length);
        }
      } catch { /* panels are optional — never break editor */ }
    })();
    return () => { cancelled = true; };
  }, []);

  const [metrics, setMetrics] = useState({
    subjectLength: 0,
    wordCount: 0,
    readingTime: 0,
    links: 0,
    questions: 0,
    spamWords: 0,
    variables: 0,
  });

  const calculateMetrics = useCallback(() => {
    let subLen = 0;
    if (subjectRef.current) {
      subLen = subjectRef.current.innerText.trim().length;
    }
    
    let words = 0;
    let links = 0;
    let questions = 0;
    let spamWords = 0;
    let variables = 0;
    if (bodyRef.current) {
      const text = bodyRef.current.innerText.trim();
      words = text ? text.split(/\s+/).length : 0;
      
      const typedLinks = (text.match(/https?:\/\/\S+/gi) || []).length;
      const anchors = [...bodyRef.current.querySelectorAll('a[href]')];
      // A pasted address inside a link is one link, not two.
      links = typedLinks + anchors.filter((a) => !/https?:\/\//i.test(a.innerText)).length;
      questions = (text.replace(/https?:\/\/\S+/gi, '').match(/\?+/g) || []).length;
      spamWords = (text.match(SPAM_WORDS) || []).length;
      variables = bodyRef.current.querySelectorAll('.variable-pill').length;
    }
    
    const readTimeSeconds = Math.ceil((words / 240) * 60);

    setMetrics({
      subjectLength: subLen,
      wordCount: words,
      readingTime: readTimeSeconds,
      links,
      questions,
      spamWords,
      variables
    });

    // Mismatch strip: pills used in body/subject with no matching variable
    try {
      const subText = subjectRef.current?.innerText || '';
      const bodyText = bodyRef.current?.innerText || '';
      const used = extractVars(subText, bodyText);
      const known = new Set(variables.map(v => v.id));
      const missing = used.filter(id => !known.has(id));
      setSheetUnmapped(missing);
    } catch { /* ignore */ }
  }, [variables]);

  useEffect(() => {
    // Start empty: the subject and body show placeholders until the user types.
    calculateMetrics();
  }, [calculateMetrics]);

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel.getRangeAt && sel.rangeCount) {
      setSavedSelection(sel.getRangeAt(0));
    }
  };

  const restoreSelection = () => {
    if (savedSelection) {
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(savedSelection);
    }
  };

  const handleBlur = () => {
    saveSelection();
  };

  const addVariablesFromHeaders = (headers) => {
    const newVars = headers.filter(f => normHeader(f)).map(field => {
      const id = normHeader(field);
      return { id, label: `{{${id}}}` };
    });
    setVariables(prev => {
      const existingIds = new Set(prev.map(v => v.id));
      const toAdd = newVars.filter(h => !existingIds.has(h.id));
      return [...prev, ...toAdd];
    });
  };

  const emailStatsFor = (headers, rows) => {
    const emailCol = (headers || []).find(h => normHeader(h).includes('email'));
    if (!emailCol || !rows) return null;
    let valid = 0;
    for (const r of rows) {
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(r[emailCol] ?? '').trim())) valid++;
    }
    return { valid, invalid: rows.length - valid };
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const fileName = file.name.toLowerCase();
    setImportSource(file.name);
    setDataSourceType('upload');

    if (fileName.endsWith('.csv')) {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: function(results) {
          if (results.meta && results.meta.fields) {
            addVariablesFromHeaders(results.meta.fields);
            const rows = results.data || [];
            setAttachedSheet({
              name: file.name,
              headers: results.meta.fields,
              rows,
              ...emailStatsFor(results.meta.fields, rows),
            });
          }
        }
      });
    } else if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
      readWorkbook(file).then(({ headerRow, rows }) => {
        const headers = headerRow.filter(Boolean).map(String);
        if (!headers.length) throw new Error('No headers found');
        addVariablesFromHeaders(headers);
        setAttachedSheet({ name: file.name, headers, rows, ...emailStatsFor(headers, rows) });
      }).catch((err) => {
        console.error('Excel parse error:', err);
        setSaveStatus({ type: 'error', message: `Could not read "${file.name}": ${err.message}` });
      });
    }
    
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const fetchCloudFiles = useCallback(async () => {
    setCloudLoading(true);
    setCloudError(null);
    try {
      const token = await getAuthToken();
      if (!token) {
        setCloudError('Not authenticated.');
        setCloudLoading(false);
        return;
      }
      const res = await fetch(`${API_BASE_URL}/api/spreadsheets/metadata`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to fetch files');
      const data = await res.json();
      setCloudFiles(data.spreadsheets || []);
    } catch (err) {
      console.error('Error fetching cloud files:', err);
      setCloudError('Failed to load files.');
    } finally {
      setCloudLoading(false);
    }
  }, []);

  const handleCloudFileSelect = async (fileId, fileName) => {
    setCloudSelectedId(fileId);
    setCloudImporting(true);
    setCloudError(null);
    try {
      const token = await getAuthToken();
      if (!token) {
        setCloudError('Not authenticated.');
        return;
      }
      const res = await fetch(`${API_BASE_URL}/api/spreadsheets/${fileId}/headers`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to fetch headers');
      const data = await res.json();
      if (data.headers && data.headers.length > 0) {
        addVariablesFromHeaders(data.headers);
        setImportSource(fileName);
        setDataSourceType('roster_studio');
        setAttachedSheet({ name: fileName, headers: data.headers, rows: null });
        setShowRosterModal(false);
      } else {
        setCloudError('No headers found in this spreadsheet.');
      }
    } catch (err) {
      console.error('Error fetching cloud headers:', err);
      setCloudError('Failed to load headers.');
    } finally {
      setCloudImporting(false);
    }
  };

  const handleSaveDraft = async () => {
    setSaving(true);
    setSaveStatus(null);
    try {
      const token = await getAuthToken();
      if (!token) {
        setSaveStatus({ type: 'error', message: 'Not authenticated. Please sign in.' });
        return;
      }
      const subject = canonicalizeTemplate(subjectRef.current?.innerText || '');
      const bodyHtml = canonicalizeTemplate(bodyRef.current?.innerHTML || '');
      if (!subject.trim() && !(bodyRef.current?.innerText || '').trim()) {
        setSaveStatus({ type: 'error', message: 'Write a subject or body first.' });
        return;
      }
      const usedVariables = extractVars(subject, bodyHtml).map(id => ({ id, label: `{{${id}}}` }));
      const payload = {
        subject,
        bodyHtml,
        variables: usedVariables,
        dataSourceType,
        dataSourceFile: importSource || null,
      };
      const url = savedDraftId
        ? `${API_BASE_URL}/api/email/drafts/${savedDraftId}`
        : `${API_BASE_URL}/api/email/drafts`;
      const method = savedDraftId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('Failed to save draft');
      const data = await res.json();
      if (data.draft?._id) setSavedDraftId(data.draft._id);
      setSaveStatus({ type: 'success', message: savedDraftId ? 'Draft updated successfully!' : 'Draft saved successfully!' });
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => setSaveStatus(null), 3000);
    } catch (err) {
      console.error('Error saving draft:', err);
      setSaveStatus({ type: 'error', message: 'Failed to save draft.' });
    } finally {
      setSaving(false);
    }
  };

  const editorContaining = (node) =>
    [subjectRef.current, bodyRef.current].find(ed => ed && node && ed.contains(node)) || null;

  const insertVariable = (variable) => {
    // Autocomplete keeps focus in the editor, so the live caret is the right
    // place. Only fall back to the range saved on blur (e.g. after clicking
    // the Variables button) — restoring it unconditionally sent body
    // suggestions into the subject when the subject was edited earlier.
    if (!editorContaining(window.getSelection().anchorNode)) restoreSelection();

    // Fallback to body if no editor active
    if (!editorContaining(window.getSelection().anchorNode) && bodyRef.current) {
      bodyRef.current.focus();
      saveSelection();
    }

    // Replace the text that triggered the suggestion ("{{fir", "fir") so it
    // does not stay in front of the inserted pill.
    const token = typedTokenRef.current;
    typedTokenRef.current = '';
    if (token) {
      const sel = window.getSelection();
      const node = sel.anchorNode;
      if (sel.isCollapsed && node?.nodeType === Node.TEXT_NODE && node.textContent.slice(0, sel.anchorOffset).endsWith(token)) {
        const range = document.createRange();
        range.setStart(node, sel.anchorOffset - token.length);
        range.setEnd(node, sel.anchorOffset);
        sel.removeAllRanges();
        sel.addRange(range);
      }
    }

    // Insert the pill at the caret with a Range: Chrome's insertHTML moves a
    // contenteditable=false span out of the surrounding paragraph. textContent
    // keeps a malicious variable name from injecting markup.
    const sel = window.getSelection();
    if (sel.rangeCount && editorContaining(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const pill = document.createElement('span');
      pill.className = 'variable-pill';
      pill.contentEditable = 'false';
      pill.textContent = String(variable.label ?? '');
      const space = document.createTextNode(' ');
      range.insertNode(space);
      range.insertNode(pill);
      range.setStartAfter(space);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    }
    setShowVariables(false);
    setVarFilter('');
    calculateMetrics();
  };

  const formatText = (command, value = null) => {
    document.execCommand(command, false, value);
    if (bodyRef.current) {
      bodyRef.current.focus();
    }
    calculateMetrics();
  };

  // Helpers to determine signal strength
  const getSubjectLevel = (len) => len > 0 && len < 60 ? 'high' : len > 60 ? 'med' : 'none';
  const getWordLevel = (words) => words > 100 && words < 400 ? 'med' : words > 0 ? 'high' : 'none';
  const getReadTimeLevel = (sec) => sec < 30 ? 'low' : sec < 90 ? 'med' : sec > 0 ? 'high' : 'none';
  const getCountLevel = (n) => n === 0 ? 'none' : n < 3 ? 'low' : n < 6 ? 'med' : 'high';

  return (
    <div className="email-editor-container">
      <PageHeader title="Email body" />
      <div className="email-editor-layout">
        <div className="editor-card">
          {/* Subject Line */}
          <div className="subject-container">
            <div 
              className="subject-input"
              role="textbox"
              aria-label="Subject"
              contentEditable
              ref={subjectRef}
              onBlur={handleBlur}
              onInput={handleEditorInput}
              placeholder="Subject..."
              aria-placeholder="Subject..."
              suppressContentEditableWarning={true}
            />
          </div>

          {/* Body Editor */}
          <div className="body-container">
            <div 
              className="body-input"
              role="textbox"
              aria-multiline="true"
              aria-label="Email body"
              contentEditable
              ref={bodyRef}
              onBlur={handleBlur}
              onInput={handleEditorInput}
              placeholder="Type your email here... (type d1.. or {{ to insert Excel columns)"
              aria-placeholder="Type your email here"
              suppressContentEditableWarning={true}
            />
          </div>

          {/* Toolbar */}
          <div className="editor-toolbar">
            <div className="toolbar-left">
              <button className="tool-btn" title="Align" onClick={() => formatText('justifyLeft')}>
                <AlignLeft size={18} />
                <ChevronDown size={14} style={{ marginLeft: '-2px' }} />
              </button>
              <div className="toolbar-divider" />
              <button className="tool-btn" title="Bold" onClick={() => formatText('bold')}>
                <Bold size={18} />
              </button>
              <button className="tool-btn" title="Italic" onClick={() => formatText('italic')}>
                <Italic size={18} />
              </button>
              <button className="tool-btn" title="Underline" onClick={() => formatText('underline')}>
                <Underline size={18} />
              </button>
              <div className="toolbar-divider" />
              <button className="tool-btn" title="Bullet List" onClick={() => formatText('insertUnorderedList')}>
                <List size={18} />
              </button>
              <button className="tool-btn" title="Numbered List" onClick={() => formatText('insertOrderedList')}>
                <ListOrdered size={18} />
              </button>
            </div>

            <div className="toolbar-right">
              <button
                className={`save-draft-btn ${saving ? 'saving' : ''}`}
                onClick={handleSaveDraft}
                disabled={saving}
              >
                {saving ? <Loader2 size={16} className="spin" /> : <Save size={16} />}
                {saving ? 'Saving...' : savedDraftId ? 'Update Draft' : 'Save Draft'}
              </button>
              <div className="variables-dropdown-container">
                <button 
                  className="variables-btn"
                  onClick={() => { typedTokenRef.current = ''; setVarFilter(''); setShowVariables(!showVariables); }}
                >
                  <Variable size={16} />
                  Variables
                  <ChevronDown size={14} />
                </button>
                
                {showVariables && (
                  <div className="variables-dropdown">
                    <div style={{ padding: '4px 8px', borderBottom: '1px solid var(--line)', marginBottom: '4px', display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <span style={{ fontSize: '11px', color: 'var(--ink-3)' }}>
                        {varFilter ? `matching “${varFilter}” — click to insert` : 'click to insert at caret'}
                      </span>
                      <label style={{ marginLeft: 'auto', fontSize: '11px', color: 'var(--ink-3)', display: 'flex', gap: '4px', alignItems: 'center', cursor: 'pointer' }}>
                        <input type="checkbox" checked={autoSuggestBody} onChange={e => { setAutoSuggestBody(e.target.checked); if (!e.target.checked) setVarFilter(''); }} />
                        auto
                      </label>
                    </div>
                    {variables
                      .filter(v => {
                        if (!varFilter) return true;
                        const q = varFilter.toLowerCase().replace(/_/g, '');
                        return v.id.replace(/_/g, '').includes(q) || (v.label || '').toLowerCase().includes(varFilter.toLowerCase());
                      })
                      .map(v => (
                      <div 
                        key={v.id} 
                        className="variable-option"
                        onMouseDown={(e) => {
                          e.preventDefault(); // Prevent losing focus
                          insertVariable(v);
                          setVarFilter('');
                        }}
                      >
                        {v.label}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Sheet status strip: columns / rows / email counts / unmapped */}
          <div className="insight-card" style={{ borderRadius: '0 0 8px 8px', borderTop: '1px dashed var(--line-2)' }}>
            {!attachedSheet ? (
              <p className="insight-hint" style={{ margin: 0 }}>Attach an Excel/CSV or Roster sheet to bind columns — type <b>d1..</b> or <b>{`{{`}</b> to auto-insert them as pills.</p>
            ) : (
              <>
                <div className="insight-row">
                  <span>Sheet</span>
                  <span className="insight-chip">{attachedSheet.name}</span>
                </div>
                <div className="insight-row">
                  <span>Columns</span>
                  <span className="insight-chip">{attachedSheet.headers.length}: {attachedSheet.headers.slice(0, 6).join(', ')}{attachedSheet.headers.length > 6 ? '…' : ''}</span>
                </div>
                <div className="insight-row">
                  <span>Rows / emails to send</span>
                  <span className="insight-chip ok">
                    {attachedSheet.rows === null
                      ? 'headers only — rows load at send'
                      : `${attachedSheet.rows.length} rows · ${attachedSheet.valid ?? '?'} valid`}
                  </span>
                </div>
                {attachedSheet.rows !== null && (attachedSheet.invalid ?? 0) > 0 && (
                  <div className="insight-row">
                    <span>Quarantined</span>
                    <span className="insight-chip warn">{attachedSheet.invalid} bad emails excluded at send</span>
                  </div>
                )}
                <div className="insight-row">
                  <span>Unmapped pills</span>
                  {sheetUnmapped.length === 0
                    ? <span className="insight-chip ok">all bound</span>
                    : <span className="insight-chip bad">{sheetUnmapped.map(id => `{{${id}}}`).join(', ')}</span>}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Sidebar Column */}
        <div className="sidebar-column">
          {/* Check Template Sidebar */}
          <div className="check-template-sidebar">
          <button className="check-template-btn">Check Template</button>
          
          <div className="metric-row">
            <span className="metric-label">Subject Length</span>
            <div className="metric-value-container">
              <span className="metric-value">: {metrics.subjectLength}</span>
              <SignalBars level={getSubjectLevel(metrics.subjectLength)} />
            </div>
          </div>
          
          <div className="metric-row">
            <span className="metric-label">Word Count</span>
            <div className="metric-value-container">
              <span className="metric-value">: {metrics.wordCount}</span>
              <SignalBars level={getWordLevel(metrics.wordCount)} />
            </div>
          </div>

          <div className="metric-row">
            <span className="metric-label">Reading Time</span>
            <div className="metric-value-container">
              <span className="metric-value">: {metrics.readingTime}</span>
              <SignalBars level={getReadTimeLevel(metrics.readingTime)} />
            </div>
          </div>

          <div className="metric-row">
            <span className="metric-label">Number of Links</span>
            <div className="metric-value-container">
              <span className="metric-value">: {metrics.links}</span>
              <SignalBars level={getCountLevel(metrics.links)} />
            </div>
          </div>

          <div className="metric-row">
            <span className="metric-label">Question Count</span>
            <div className="metric-value-container">
              <span className="metric-value">: {metrics.questions}</span>
              <SignalBars level={getCountLevel(metrics.questions)} />
            </div>
          </div>

          <div className="metric-row">
            <span className="metric-label">Spammy Word Count</span>
            <div className="metric-value-container">
              <span className="metric-value">: {metrics.spamWords}</span>
              <SignalBars level={getCountLevel(metrics.spamWords)} />
            </div>
          </div>

          <div className="metric-row" style={{ marginBottom: 0 }}>
            <span className="metric-label">Variables Used</span>
            <div className="metric-value-container">
              <span className="metric-value">: {metrics.variables}</span>
              <SignalBars level={getCountLevel(metrics.variables)} />
            </div>
          </div>
        </div>
        
        {/* Data Source Card */}
        <div className="data-source-card">
          <h3 className="data-source-title">
            <FileSpreadsheet size={16} /> Data Source
          </h3>
          <p className="data-source-desc">Import variables from a local file or your Roster Studio cloud spreadsheets.</p>

          {/* Source Option Buttons */}
          <div className="ds-options-row">
            <button
              className={`ds-option-btn ${dataSourceTab === 'upload' ? 'active' : ''}`}
              onClick={() => setDataSourceTab('upload')}
            >
              <FileUp size={18} /> Upload File
            </button>
            <button
              className={`ds-option-btn ${dataSourceTab === 'roster' ? 'active' : ''}`}
              onClick={() => {
                setDataSourceTab('roster');
                setShowRosterModal(true);
                if (cloudFiles.length === 0 && !cloudLoading) fetchCloudFiles();
              }}
            >
              <Cloud size={18} /> Roster Studio
            </button>
          </div>

          {/* Upload Section */}
          {dataSourceTab === 'upload' && (
            <>
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                ref={fileInputRef}
                onChange={handleFileUpload}
                style={{ display: 'none' }}
                id="csv-upload"
              />
              <label htmlFor="csv-upload" className="upload-csv-btn">
                <UploadCloud size={16} /> Import Variables
              </label>
            </>
          )}

          {/* Roster Studio Section — shows selected file or prompt */}
          {dataSourceTab === 'roster' && (
            <div className="ds-roster-selected">
              {cloudSelectedId && importSource ? (
                <div className="ds-roster-chip">
                  <FileSpreadsheet size={14} />
                  <span>{importSource}</span>
                  <button onClick={() => setShowRosterModal(true)}>Change</button>
                </div>
              ) : (
                <button className="ds-roster-pick-btn" onClick={() => {
                  setShowRosterModal(true);
                  if (cloudFiles.length === 0 && !cloudLoading) fetchCloudFiles();
                }}>
                  <Cloud size={16} /> Select a Spreadsheet
                </button>
              )}
            </div>
          )}

          {/* Roster Studio Modal */}
          {showRosterModal && (
            <div className="ds-modal-overlay" onClick={() => !cloudImporting && setShowRosterModal(false)}>
              <div className="ds-modal" onClick={(e) => e.stopPropagation()}>
                <div className="ds-modal-header">
                  <h3>Select a Roster Studio Spreadsheet</h3>
                  <X size={18} className="ds-modal-close" onClick={() => !cloudImporting && setShowRosterModal(false)} />
                </div>
                <div className="ds-modal-body">
                  {cloudLoading ? (
                    <div className="ds-cloud-loading">
                      <Loader2 size={24} className="ds-spinner" />
                      <span>Loading your files...</span>
                    </div>
                  ) : cloudError ? (
                    <div className="ds-cloud-error">
                      <AlertTriangle size={16} />
                      <span>{cloudError}</span>
                      <button className="ds-retry-btn" onClick={fetchCloudFiles}>Retry</button>
                    </div>
                  ) : cloudFiles.length === 0 ? (
                    <div className="ds-cloud-empty">
                      <FileSpreadsheet size={32} />
                      <p>No saved spreadsheets yet.</p>
                      <span>Create one in Roster Studio first.</span>
                    </div>
                  ) : (
                    <div className="ds-cloud-list">
                      {cloudFiles.map((file) => (
                        <div
                          key={file._id}
                          className={`ds-cloud-item ${cloudSelectedId === file._id ? 'selected' : ''}`}
                          onClick={() => !cloudImporting && handleCloudFileSelect(file._id, file.name)}
                        >
                          <FileSpreadsheet size={16} />
                          <div className="ds-cloud-item-info">
                            <span className="ds-cloud-item-name">{file.name}</span>
                            <span className="ds-cloud-item-meta">{file.sheetCount} {file.sheetCount === 1 ? 'sheet' : 'sheets'}</span>
                          </div>
                          {cloudImporting && cloudSelectedId === file._id && (
                            <Loader2 size={14} className="ds-spinner" />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="ds-modal-actions">
                  <button className="ds-modal-btn cancel" onClick={() => setShowRosterModal(false)}>Close</button>
                </div>
              </div>
            </div>
          )}

          {/* Import Status */}
          {variables.length > DEFAULT_VARIABLES.length && (
            <div className="imported-vars-success">
              <span>✓ Added {variables.length - DEFAULT_VARIABLES.length} custom variables{importSource ? ` from ${importSource}` : ''}!</span>
              <button
                className="ds-clear-btn"
                onClick={() => {
                  setVariables(DEFAULT_VARIABLES);
                  setImportSource(null);
                  setCloudSelectedId(null);
                  setAttachedSheet(null);
                  setVarFilter('');
                }}
              >
                <X size={12} /> Clear
              </button>
            </div>
          )}
        </div>

        {/* Source live map */}
        <div className="insight-card">
          <h4 className="insight-title"><FileSpreadsheet size={14} /> Source Live Map</h4>
          <div className="insight-row">
            <span>File</span>
            <span className="insight-chip">{importSource || 'None yet'}</span>
          </div>
          <div className="insight-row">
            <span>Variables</span>
            <span className="insight-chip ok">{variables.length} total</span>
          </div>
          <div className="insight-row">
            <span>Custom</span>
            <span className={`insight-chip ${variables.length > DEFAULT_VARIABLES.length ? 'ok' : ''}`}>{Math.max(0, variables.length - DEFAULT_VARIABLES.length)} added</span>
          </div>
          <p className="insight-hint">Import a file to map columns → pills. Unmapped pills send raw.</p>
        </div>

        {/* Deliverability */}
        <div className="insight-card">
          <h4 className="insight-title"><CheckCircle2 size={14} /> Deliverability</h4>
          <div className="insight-row">
            <span>Sender</span>
            <span className="insight-chip">{senderAccounts.length === 0 ? 'Not set' : (senderAccounts.find(a => a.isDefault) || senderAccounts[0]).email}</span>
          </div>
          <div className="insight-row">
            <span>Accounts</span>
            <span className="insight-chip">{senderAccounts.length}</span>
          </div>
          <div className="insight-row">
            <span>Suppressed</span>
            <span className={`insight-chip ${suppressionCount ? 'warn' : ''}`}>{suppressionCount === null ? '—' : suppressionCount}</span>
          </div>
          <div className="insight-row">
            <span>Subject</span>
            <span className={`insight-chip ${metrics.subjectLength > 0 && metrics.subjectLength < 60 ? 'ok' : 'warn'}`}>{metrics.subjectLength} chars</span>
          </div>
          <p className="insight-hint">Unsubscribe footer + List-Unsubscribe are auto-added on send.</p>
        </div>
        </div>
        {/* End Sidebar Column */}
      </div>
      {/* End Sidebar Wrapper */}

      {saveStatus && (
        <div className={`save-toast ${saveStatus.type}`}>
          {saveStatus.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
          {saveStatus.message}
        </div>
      )}

    </div>
  );
}
