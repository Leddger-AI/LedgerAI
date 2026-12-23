import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { File, Clock, CheckCircle2, AlertCircle, Link as LinkIcon, Copy, GraduationCap, Briefcase, Users, Trash2, Inbox, Send, XCircle, Pencil } from 'lucide-react';
import { getAuthToken } from '../supabaseAuth';
import CustomCalendar from '../components/CustomCalendar';

// The calendar hands back local midnight; toISOString() would turn that into
// the previous day east of UTC (e.g. IST), so format the local date instead.
const localYmd = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
import CustomTimePicker from '../components/CustomTimePicker';
import './DraftsView.css';

// Links stay open for a week unless the user picks another date.
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function DraftsView() {
  const navigate = useNavigate();
  const [drafts, setDrafts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedDraft, setSelectedDraft] = useState(null);
  const [typeFilter, setTypeFilter] = useState('all');
  const [draftToDelete, setDraftToDelete] = useState(null);
  const [deleteVerify, setDeleteVerify] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  
  const [expiryDate, setExpiryDate] = useState(() => localYmd(Date.now() + WEEK_MS));
  const [expiryTime, setExpiryTime] = useState('07:00');
  const [isActivating, setIsActivating] = useState(false);
  const [submissions, setSubmissions] = useState([]);
  const [submissionsLoading, setSubmissionsLoading] = useState(false);
  const [showSubmissions, setShowSubmissions] = useState(false);

  // Schedule state
  const [scheduleMode, setScheduleMode] = useState(false);
  const [goesLiveDate, setGoesLiveDate] = useState(localYmd(new Date()));
  const [goesLiveTime, setGoesLiveTime] = useState('09:00');
  const [isScheduling, setIsScheduling] = useState(false);
  const [isCancellingSchedule, setIsCancellingSchedule] = useState(false);

  const fetchDrafts = async () => {
    try {
      const token = await getAuthToken();
      if (!token) return;

      const res = await fetch(`${API_BASE_URL}/api/drafts`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setDrafts(data.drafts || []);
      }
    } catch (err) {
      console.error('Failed to fetch drafts:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(fetchDrafts, 0);
    return () => clearTimeout(t);
  }, []);

  const handleDuplicateDraft = async (draft) => {
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(`${API_BASE_URL}/api/drafts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          title: `${draft.title} (Copy)`,
          templateType: draft.templateType || 'student',
          config: draft.config || {},
        }),
      });
      if (res.ok) fetchDrafts();
    } catch { /* ignore */ }
  };

  const handleDeleteDraft = async () => {
    if (!draftToDelete || !deleteVerify) return;
    setIsDeleting(true);
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/drafts/${draftToDelete.draftId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setDrafts(prev => prev.filter(d => d.draftId !== draftToDelete.draftId));
        if (selectedDraft?.draftId === draftToDelete.draftId) setSelectedDraft(null);
        setDraftToDelete(null);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsDeleting(false);
      setDeleteVerify(false);
    }
  };

  const handleActivateDraft = async () => {
    if (!expiryDate || !expiryTime) {
      alert('Please select both a date and time.');
      return;
    }
    if (new Date(`${expiryDate}T${expiryTime}:00`) <= new Date()) {
      alert('The expiry date and time must be in the future.');
      return;
    }

    setIsActivating(true);
    try {
      const dateTimeString = `${expiryDate}T${expiryTime}:00`;
      const dateObj = new Date(dateTimeString);
      
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/drafts/${selectedDraft.draftId}/activate`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ expiresAt: dateObj.toISOString() })
      });
      
      const data = await res.json();
      if (res.ok) {
        setDrafts(prev => prev.map(d => d.draftId === selectedDraft.draftId ? data.draft : d));
        setSelectedDraft(data.draft);
      } else {
        alert(data.error || 'Failed to activate draft');
      }
    } catch (err) {
      console.error(err);
      alert('Network error while activating draft.');
    } finally {
      setIsActivating(false);
    }
  };

  const getTemplateIcon = (draft) => {
    let type = draft.templateType;
    if (!type || type === 'unknown') {
      if (draft.title.toLowerCase().includes('student')) type = 'student';
      else if (draft.title.toLowerCase().includes('employee') || draft.title.toLowerCase().includes('hr')) type = 'employee';
      else if (draft.title.toLowerCase().includes('team')) type = 'team';
    }
    
    switch(type) {
      case 'student': return <GraduationCap size={16} className="draft-type-icon" />;
      case 'employee': return <Briefcase size={16} className="draft-type-icon" />;
      case 'team': return <Users size={16} className="draft-type-icon" />;
      default: return <File size={16} className="draft-type-icon" />;
    }
  };

  const fetchSubmissions = async (draftId) => {
    setSubmissionsLoading(true);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(`${API_BASE_URL}/api/submissions/${draftId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setSubmissions(data.submissions || []);
      }
    } catch (err) {
      console.error('Failed to fetch submissions:', err);
    } finally {
      setSubmissionsLoading(false);
    }
  };

  const handleSelectDraft = (draft) => {
    setSelectedDraft(draft);
    setSubmissions([]);
    setShowSubmissions(false);
    setScheduleMode(false);
  };

  const handleScheduleDraft = async () => {
    if (!goesLiveDate || !goesLiveTime || !expiryDate || !expiryTime) {
      alert('Please select both go-live and expiry date/time.');
      return;
    }

    const goesLiveStr = `${goesLiveDate}T${goesLiveTime}:00`;
    const expiryStr = `${expiryDate}T${expiryTime}:00`;
    const goesLiveObj = new Date(goesLiveStr);
    const expiryObj = new Date(expiryStr);

    if (goesLiveObj <= new Date()) {
      alert('Go-live time must be in the future.');
      return;
    }
    if (expiryObj <= goesLiveObj) {
      alert('Expiry must be after the go-live time.');
      return;
    }

    setIsScheduling(true);
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/drafts/${selectedDraft.draftId}/schedule`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          goesLiveAt: goesLiveObj.toISOString(),
          expiresAt: expiryObj.toISOString()
        })
      });

      const data = await res.json();
      if (res.ok) {
        setDrafts(prev => prev.map(d => d.draftId === selectedDraft.draftId ? data.draft : d));
        setSelectedDraft(data.draft);
      } else {
        alert(data.error || 'Failed to schedule draft');
      }
    } catch (err) {
      console.error(err);
      alert('Network error while scheduling draft.');
    } finally {
      setIsScheduling(false);
    }
  };

  const handleCancelSchedule = async () => {
    setIsCancellingSchedule(true);
    try {
      const token = await getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/drafts/${selectedDraft.draftId}/schedule`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });

      const data = await res.json();
      if (res.ok) {
        setDrafts(prev => prev.map(d => d.draftId === selectedDraft.draftId ? data.draft : d));
        setSelectedDraft(data.draft);
      } else {
        alert(data.error || 'Failed to cancel schedule');
      }
    } catch (err) {
      console.error(err);
      alert('Network error while cancelling schedule.');
    } finally {
      setIsCancellingSchedule(false);
    }
  };

  const handleViewSubmissions = () => {
    if (!selectedDraft) return;
    setShowSubmissions(true);
    fetchSubmissions(selectedDraft.draftId);
  };

  const filteredDrafts = drafts.filter(draft => {
    if (typeFilter === 'all') return true;
    return draft.templateType === typeFilter || (!draft.templateType && getTemplateIcon(draft).props.className === 'draft-type-icon');
  });

  // The server flips an active link to 'expired' only when someone opens it,
  // so judge expiry from expiresAt as Active Links does.
  const effectiveStatus = (d) => (d?.status === 'active' && d.expiresAt && new Date(d.expiresAt) < new Date() ? 'expired' : d?.status);

  const getStatusBadge = (status) => {
    switch (status) {
      case 'active':
        return <span className="status-badge active">Active</span>;
      case 'expired':
        return <span className="status-badge expired">Expired</span>;
      case 'scheduled':
        return <span className="status-badge" style={{ background: 'rgba(6, 182, 212, 0.1)', color: 'var(--teal-dark)' }}>Scheduled</span>;
      default:
        return <span className="status-badge draft">Draft</span>;
    }
  };

  return (
    <div className="drafts-container">
      {/* MAIN PANEL - Drafts List */}
      <div className="drafts-main-panel">
        <div className="drafts-header">
          <h2>Your Saved Drafts</h2>
          <p>Select a draft to schedule its expiration and generate a public link.</p>
        </div>
        
        <div className="drafts-filter-toggle">
          <button type="button" aria-label="Show Student drafts" aria-pressed={typeFilter === 'student'}
            className={`drafts-filter-btn ${typeFilter === 'student' ? 'active' : ''}`}
            onClick={() => setTypeFilter('student')}
          ><GraduationCap size={16} /></button>
          <button type="button" aria-label="Show Employee drafts" aria-pressed={typeFilter === 'employee'}
            className={`drafts-filter-btn ${typeFilter === 'employee' ? 'active' : ''}`}
            onClick={() => setTypeFilter('employee')}
          ><Briefcase size={16} /></button>
          <button type="button" aria-label="Show Team drafts" aria-pressed={typeFilter === 'team'}
            className={`drafts-filter-btn ${typeFilter === 'team' ? 'active' : ''}`}
            onClick={() => setTypeFilter('team')}
          ><Users size={16} /></button>
        </div>

        {loading ? (
          <p style={{ color: 'var(--ink-3)', fontSize: '13px' }}>Loading drafts...</p>
        ) : drafts.length === 0 ? (
          <div className="empty-state">
            <File size={48} />
            <h3>No Drafts Yet</h3>
            <p>You haven't saved any drafts. Create one in the template builder.</p>
          </div>
        ) : (
          <div className="draft-list">
            {filteredDrafts.map(draft => (
              <div 
                key={draft.draftId} 
                className={`draft-card ${selectedDraft?.draftId === draft.draftId ? 'selected' : ''}`}
                onClick={() => handleSelectDraft(draft)}
                role="button" tabIndex={0} aria-pressed={selectedDraft?.draftId === draft.draftId}
                onKeyDown={(e) => {
                  if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); handleSelectDraft(draft); }
                }}
              >
                <div className="draft-card-title-row">
                  {getTemplateIcon(draft)}
                  <div className="draft-card-title">{draft.title}</div>
                </div>
                <div className="draft-card-meta">
                  <span>{new Date(draft.createdAt).toLocaleDateString()}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {getStatusBadge(effectiveStatus(draft))}
                    {draft.status === 'draft' && ['student', 'employee', 'team'].includes(draft.templateType) && (
                      <button
                        className="draft-delete-icon"
                        title="Edit in builder"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/dashboard/templates/${draft.templateType}`, { state: { draft } });
                        }}
                      >
                        <Pencil size={16} />
                      </button>
                    )}
                    <button
                      className="draft-delete-icon"
                      title="Duplicate draft"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDuplicateDraft(draft);
                      }}
                    >
                      <Copy size={16} />
                    </button>
                    <button type="button"
                      className="draft-delete-icon"
                      title="Delete draft" aria-label={`Delete ${draft.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setDraftToDelete(draft);
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* RIGHT SIDEBAR - Scheduler */}
      <div className="drafts-sidebar-panel">

        {/* Mode Toggle: Activate Now vs Schedule */}
        {selectedDraft && selectedDraft.status === 'draft' && (
          <div style={{ display: 'flex', gap: '0', marginBottom: '20px', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--line)' }}>
            <button
              onClick={() => setScheduleMode(false)}
              style={{
                flex: 1, padding: '10px', fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                background: !scheduleMode ? 'var(--ink)' : 'var(--wash)',
                color: !scheduleMode ? 'var(--white)' : 'var(--ink-3)'
              }}
            >
              <LinkIcon size={14} />
              Activate Now
            </button>
            <button
              onClick={() => setScheduleMode(true)}
              style={{
                flex: 1, padding: '10px', fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                background: scheduleMode ? 'var(--ink)' : 'var(--wash)',
                color: scheduleMode ? 'var(--white)' : 'var(--ink-3)'
              }}
            >
              <Clock size={14} />
              Schedule
            </button>
          </div>
        )}

        {/* Schedule Mode: Go-Live + Expiry pickers */}
        {selectedDraft && selectedDraft.status === 'draft' && scheduleMode ? (
          <>
            <div style={{ marginBottom: '16px' }}>
              <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--ink)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Send size={13} style={{ color: 'var(--teal-dark)' }} />
                Goes Live At
              </label>
              <CustomCalendar
                value={goesLiveDate}
                onChange={(val) => setGoesLiveDate(localYmd(val))}
              />
            </div>
            <div style={{ marginBottom: '20px' }}>
              <CustomTimePicker
                value={goesLiveTime}
                onChange={(val) => setGoesLiveTime(val)}
              />
            </div>

            <div style={{ marginBottom: '16px' }}>
              <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--ink)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Clock size={13} style={{ color: 'var(--bad)' }} />
                Expires At
              </label>
              <CustomCalendar
                value={expiryDate}
                onChange={(val) => setExpiryDate(localYmd(val))}
              />
            </div>
            <div style={{ marginBottom: '24px' }}>
              <CustomTimePicker
                value={expiryTime}
                onChange={(val) => setExpiryTime(val)}
              />
            </div>

            <button
              className="activate-btn"
              onClick={handleScheduleDraft}
              disabled={isScheduling || !goesLiveDate || !goesLiveTime || !expiryDate || !expiryTime}
              style={{ background: 'var(--teal)' }}
            >
              <Clock size={16} />
              {isScheduling ? 'Scheduling...' : 'Schedule Activation'}
            </button>
          </>
        ) : selectedDraft && selectedDraft.status === 'draft' ? (
          <>
            {/* Activate Now Mode: Expiry picker only */}
            <div style={{ marginBottom: '16px' }}>
              <CustomCalendar
                value={expiryDate}
                onChange={(val) => setExpiryDate(localYmd(val))}
              />
            </div>
            <div style={{ marginBottom: '24px' }}>
              <CustomTimePicker
                value={expiryTime}
                onChange={(val) => setExpiryTime(val)}
              />
            </div>
            <button
              className="activate-btn"
              onClick={handleActivateDraft}
              disabled={isActivating || !expiryDate || !expiryTime}
            >
              <LinkIcon size={16} />
              {isActivating ? 'Generating Link...' : 'Activate & Generate Link'}
            </button>
          </>
        ) : selectedDraft && selectedDraft.status === 'scheduled' ? (
          <div className="live-link-panel">
            <div className="live-link-title" style={{ color: 'var(--teal-dark)' }}>
              <Clock size={16} />
              Scheduled
            </div>
            <div style={{ fontSize: '12px', color: 'var(--ink-2)', marginBottom: '8px' }}>
              <strong>Goes live at:</strong><br />
              {selectedDraft.goesLiveAt ? new Date(selectedDraft.goesLiveAt).toLocaleString() : '—'}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--ink-2)', marginBottom: '12px' }}>
              <strong>Expires at:</strong><br />
              {selectedDraft.expiresAt ? new Date(selectedDraft.expiresAt).toLocaleString() : '—'}
            </div>
            <div className="live-link-box">
              <input
                type="text"
                className="live-link-input"
                value={`${window.location.origin}/form/${encodeURIComponent(selectedDraft.title)}/${selectedDraft.draftId}`}
                aria-label="Public form link"
                readOnly
              />
              <button
                type="button"
                title="Copy link" aria-label="Copy link"
                className="copy-btn"
                onClick={() => navigator.clipboard?.writeText(`${window.location.origin}/form/${encodeURIComponent(selectedDraft.title)}/${selectedDraft.draftId}`)?.catch(() => {})}
              >
                <Copy size={16} />
              </button>
            </div>
            <p style={{ fontSize: '11px', color: 'var(--ink-3)', marginTop: '8px', marginBottom: '12px' }}>
              Link will be accessible to applicants at the scheduled go-live time.
            </p>
            <button
              onClick={handleCancelSchedule}
              disabled={isCancellingSchedule}
              style={{ width: '100%', padding: '10px', background: 'none', color: 'var(--bad)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: '8px', fontSize: '13px', fontWeight: 600, cursor: isCancellingSchedule ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', opacity: isCancellingSchedule ? 0.6 : 1 }}
            >
              <XCircle size={16} />
              {isCancellingSchedule ? 'Cancelling...' : 'Cancel Schedule'}
            </button>
          </div>
        ) : selectedDraft ? (
          <div className="live-link-panel">
            <div className="live-link-title">
              {effectiveStatus(selectedDraft) === 'active' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
              {effectiveStatus(selectedDraft) === 'active' ? 'Link is Live' : 'Link Expired'}
            </div>
            <p style={{ fontSize: '12px', color: 'var(--teal-dark)', marginBottom: '12px' }}>
              Expires at: {new Date(selectedDraft.expiresAt).toLocaleString()}
            </p>
            <div className="live-link-box">
              <input
                type="text"
                className="live-link-input"
                value={`${window.location.origin}/form/${encodeURIComponent(selectedDraft.title)}/${selectedDraft.draftId}`}
                aria-label="Public form link"
                readOnly
              />
              <button
                type="button"
                title="Copy link" aria-label="Copy link"
                className="copy-btn"
                onClick={() => navigator.clipboard?.writeText(`${window.location.origin}/form/${encodeURIComponent(selectedDraft.title)}/${selectedDraft.draftId}`)?.catch(() => {})}
              >
                <Copy size={16} />
              </button>
            </div>
            <button
              className="view-submissions-btn"
              onClick={handleViewSubmissions}
              style={{ marginTop: '12px', width: '100%', padding: '10px', background: 'var(--ink)', color: 'var(--white)', border: 'none', borderRadius: '8px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
            >
              <Inbox size={16} />
              View Submissions
            </button>
          </div>
        ) : (
          <button
            className="activate-btn"
            disabled={true}
          >
            <LinkIcon size={16} />
            Select a draft to schedule
          </button>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {draftToDelete && (
        <div className="delete-modal-overlay">
          <div className="delete-modal-card">
            <h3 className="delete-modal-title">Delete Draft</h3>
            <p className="delete-modal-desc">
              Are you sure you want to delete the draft <strong>"{draftToDelete.title}"</strong>? 
              This action cannot be undone. Any generated links will stop working immediately.
            </p>
            
            <label className="delete-modal-checkbox">
              <input 
                type="checkbox" 
                checked={deleteVerify}
                onChange={(e) => setDeleteVerify(e.target.checked)}
              />
              <span>I understand that this deletion is permanent.</span>
            </label>
            
            <div className="delete-modal-actions">
              <button 
                className="delete-modal-btn cancel"
                onClick={() => {
                  setDraftToDelete(null);
                  setDeleteVerify(false);
                }}
                disabled={isDeleting}
              >
                Cancel
              </button>
              <button 
                className="delete-modal-btn confirm"
                onClick={handleDeleteDraft}
                disabled={!deleteVerify || isDeleting}
              >
                {isDeleting ? 'Deleting...' : 'Delete Draft'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showSubmissions && selectedDraft && (
        <div className="delete-modal-overlay" onClick={() => setShowSubmissions(false)}>
          <div className="delete-modal-card" style={{ maxWidth: '600px', maxHeight: '80vh', overflow: 'auto' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 className="delete-modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Inbox size={18} />
                Submissions — {selectedDraft.title}
              </h3>
              <button onClick={() => setShowSubmissions(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '18px', color: 'var(--ink-3)' }}>&times;</button>
            </div>

            {submissionsLoading ? (
              <p style={{ color: 'var(--ink-3)', fontSize: '13px', textAlign: 'center', padding: '20px' }}>Loading submissions...</p>
            ) : submissions.length === 0 ? (
              <p style={{ color: 'var(--ink-3)', fontSize: '13px', textAlign: 'center', padding: '40px 0' }}>No submissions yet for this form.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {submissions.map((sub, idx) => (
                  <div key={sub.submissionId} style={{ border: '1px solid var(--line)', borderRadius: '8px', padding: '14px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink)' }}>Submission #{idx + 1}</span>
                      <span style={{ fontSize: '11px', color: 'var(--ink-3)' }}>{new Date(sub.submittedAt).toLocaleString()}</span>
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--ink-2)', lineHeight: '1.5' }}>
                      {Object.entries(sub.submittedData || {}).map(([key, value]) => (
                        <div key={key} style={{ display: 'flex', gap: '8px', padding: '2px 0' }}>
                          <span style={{ fontWeight: 600, minWidth: '120px', textTransform: 'capitalize' }}>{key.replace(/_/g, ' ')}:</span>
                          <span>{String(value)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}






