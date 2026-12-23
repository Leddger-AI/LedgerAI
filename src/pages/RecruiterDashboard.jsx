import { useState, useEffect, useCallback } from 'react';
import { Shield, Key, FileText, ArrowRight, UserCheck, Eye, Settings, FileUp, GitBranch, Globe, Mail, Upload, X, Link2, Lock } from 'lucide-react';
import Papa from 'papaparse';
import { useNavigate } from 'react-router-dom';
import ToggleField from '../components/ToggleField';
import PrefixedLinkInput from '../components/PrefixedLinkInput';
import CandidateAvatar from '../components/CandidateAvatar';
import GithubAnalysis from '../components/GithubAnalysis';
import '../LandingPage.css';
import { getAuthToken } from '../supabaseAuth';
import { generateRecruiterKeys, decryptApplication, readKeyring, saveKey, forgetKey, importKeyring, keyringBackup } from '../utils/portalCrypto';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

async function api(path, options = {}) {
  const token = await getAuthToken();
  if (!token) throw new Error('Please sign in to manage access codes.');
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(options.headers || {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'Request failed');
  return body;
}

export default function RecruiterDashboard() {
  const navigate = useNavigate();
  
  // View states
  const [activeTab, setActiveTab] = useState('form-creator');

  // Form customizer states
  const [requestResume, setRequestResume] = useState(true);
  const [requestGithub, setRequestGithub] = useState(true);
  const [requestGithubPrivate, setRequestGithubPrivate] = useState(false);
  const [requestLinkedin, setRequestLinkedin] = useState(true);
  // Live preview inputs (controlled so the preview fields stay editable)
  const [previewGithub, setPreviewGithub] = useState('');
  const [previewLinkedin, setPreviewLinkedin] = useState('');
  const [requestPortfolio, setRequestPortfolio] = useState(true);
  const [recruiterNotes, setRecruiterNotes] = useState(
    'Please provide detailed descriptions of your past engineering projects and experience. Upload your verified code repositories for cryptographic validation.'
  );

  // Phase 2 Drawer & Invite states
  const [showInviteDrawer, setShowInviteDrawer] = useState(false);
  const [inviteTab, setInviteTab] = useState('single'); // 'single' | 'bulk'
  const [singleEmail, setSingleEmail] = useState('');
  const [singleStatus, setSingleStatus] = useState(''); // '' | 'unavailable'
  const [bulkCandidates, setBulkCandidates] = useState([]);
  const [campaignStatus, setCampaignStatus] = useState(''); // '' | 'unavailable'
  const [dragOver, setDragOver] = useState(false);

  // Access codes and encrypted applications
  const [uniqueCode, setUniqueCode] = useState('');
  const [codes, setCodes] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [decryptedData, setDecryptedData] = useState({});
  const [keyring, setKeyring] = useState(() => readKeyring());
  const [codesBusy, setCodesBusy] = useState(false);
  const [codesError, setCodesError] = useState('');
  const [codesNote, setCodesNote] = useState('');
  const [csvData, setCsvData] = useState([]);

  const loadCodes = useCallback(async () => {
    try {
      const [c, s] = await Promise.all([api('/api/recruiter/codes'), api('/api/recruiter/submissions')]);
      setCodes(c.codes || []);
      setCandidates(s.submissions || []);
      setCodesError('');
    } catch (e) {
      setCodesError(e.message);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'submissions') loadCodes();
  }, [activeTab, loadCodes]);

  const generateCode = async () => {
    // A fresh key pair per code: the public half goes to the server with the
    // code, the private half stays in this browser to decrypt applications.
    const formConfig = {
      requestResume,
      requestGithub,
      requestGithubPrivate: requestGithub && requestGithubPrivate,
      requestLinkedin,
      requestPortfolio,
      recruiterNotes
    };
    setCodesBusy(true);
    setCodesError('');
    setCodesNote('');
    try {
      const { publicJwk, privateJwk } = await generateRecruiterKeys();
      const { code } = await api('/api/recruiter/codes', { method: 'POST', body: JSON.stringify({ publicKey: publicJwk, formConfig }) });
      saveKey(code.code, privateJwk);
      setKeyring(readKeyring());
      setUniqueCode(code.code);
      setCodes(prev => [code, ...prev]);
    } catch (e) {
      setCodesError(e.message || 'Could not create a code.');
    } finally {
      setCodesBusy(false);
    }
  };

  const revokeCode = async (code) => {
    if (!window.confirm(`Revoke ${code}? Candidates can no longer apply with it, and its applications are deleted.`)) return;
    try {
      await api(`/api/recruiter/codes/${code}`, { method: 'DELETE' });
      forgetKey(code);
      setKeyring(readKeyring());
      if (uniqueCode === code) setUniqueCode('');
      await loadCodes();
    } catch (e) {
      setCodesError(e.message);
    }
  };

  const downloadKeys = () => {
    const blob = new Blob([keyringBackup()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ledgerai-recruiter-keys-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importKeys = async (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try {
      const added = importKeyring(await file.text());
      setKeyring(readKeyring());
      setCodesError('');
      setCodesNote(added ? `Imported ${added} key${added === 1 ? '' : 's'}.` : 'No new keys in that file.');
    } catch {
      setCodesError('That file is not a LedgerAI key backup.');
    }
  };

  const handleDecrypt = async (candidate) => {
    const privateJwk = keyring[candidate.code];
    if (!privateJwk) {
      setCodesError(`This browser has no key for ${candidate.code}. Import your key backup to read it.`);
      return;
    }
    try {
      const parsed = await decryptApplication(privateJwk, candidate);
      setDecryptedData(prev => ({ ...prev, [candidate.id]: parsed }));
    } catch {
      setCodesError('This application could not be decrypted with the key in this browser.');
    }
  };

  const deleteApplication = async (candidate) => {
    if (!window.confirm('Delete this application? This cannot be undone.')) return;
    try {
      await api(`/api/recruiter/submissions/${candidate.id}`, { method: 'DELETE' });
      setCandidates(prev => prev.filter(c => c.id !== candidate.id));
      setCodes(prev => prev.map(c => c.code === candidate.code ? { ...c, submissions: Math.max(0, c.submissions - 1) } : c));
    } catch (e) {
      setCodesError(e.message);
    }
  };

  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (file) {
      Papa.parse(file, {
        header: true,
        complete: (results) => {
          setCsvData(results.data);
        }
      });
    }
  };

  // Phase 2 Handlers
  // Invites aren't sent from this page yet; say so instead of pretending.
  const handleSendSingleInvite = () => setSingleStatus('unavailable');

  const handleBulkUpload = (event) => {
    const file = event.target.files[0];
    if (file) {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          const parsed = results.data.map(row => {
            const keys = Object.keys(row);
            const emailKey = keys.find(k => k.toLowerCase().includes('email')) || keys[0];
            const nameKey = keys.find(k => k.toLowerCase().includes('name')) || keys[1];
            return {
              name: row[nameKey],
              email: row[emailKey]
            };
          });
          setBulkCandidates(parsed);
          setCampaignStatus('');
        }
      });
    }
  };

  const handleBulkDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file && file.name.endsWith('.csv')) {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          const parsed = results.data.map(row => {
            const keys = Object.keys(row);
            const emailKey = keys.find(k => k.toLowerCase().includes('email')) || keys[0];
            const nameKey = keys.find(k => k.toLowerCase().includes('name')) || keys[1];
            return {
              name: row[nameKey],
              email: row[emailKey]
            };
          });
          setBulkCandidates(parsed);
          setCampaignStatus('');
        }
      });
    }
  };

  const handleRunCampaign = () => setCampaignStatus('unavailable');

  return (
    <div className="lp-wrapper" style={{ minHeight: '100vh', background: '#1A1D1D', color: '#fff' }}>
      <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '120px clamp(16px, 4vw, 40px) 40px' }}>
        
        {/* Header Section */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '35px', flexWrap: 'wrap', gap: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <Shield size={32} color="#D7FEFA" />
            <h1 style={{ fontSize: '32px', fontWeight: '700', letterSpacing: '-0.03em', margin: 0 }}>Recruiter Control Center</h1>
          </div>
          <button 
            className="cz-btn-tour" 
            style={{ backgroundColor: '#D7FEFA', borderColor: '#D7FEFA', color: '#1A1D1D', padding: '10px 20px', borderRadius: '9999px', fontSize: '13px', fontWeight: '600' }} 
            onClick={() => navigate('/analytics')}
          >
            Open Analytics Engine
          </button>
        </div>

        {/* Tab Selector (Pill Capsule Design) */}
        <div style={{ display: 'inline-flex', backgroundColor: 'rgba(255,255,255,0.03)', padding: '4px', borderRadius: '9999px', border: '1px solid rgba(255,255,255,0.05)', marginBottom: '35px' }}>
          <button 
            onClick={() => setActiveTab('form-creator')}
            style={{
              backgroundColor: activeTab === 'form-creator' ? '#D7FEFA' : 'transparent',
              color: activeTab === 'form-creator' ? '#1A1D1D' : 'rgba(255,255,255,0.6)',
              border: 'none',
              padding: '8px 24px',
              borderRadius: '9999px',
              cursor: 'pointer',
              fontSize: '13px',
              fontWeight: '600',
              transition: 'all 0.3s cubic-bezier(0.25, 1, 0.5, 1)',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <Settings size={14} />
            Form Customizer
          </button>
          <button 
            onClick={() => setActiveTab('submissions')}
            style={{
              backgroundColor: activeTab === 'submissions' ? '#D7FEFA' : 'transparent',
              color: activeTab === 'submissions' ? '#1A1D1D' : 'rgba(255,255,255,0.6)',
              border: 'none',
              padding: '8px 24px',
              borderRadius: '9999px',
              cursor: 'pointer',
              fontSize: '13px',
              fontWeight: '600',
              transition: 'all 0.3s cubic-bezier(0.25, 1, 0.5, 1)',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <UserCheck size={14} />
            Submissions & Keys
          </button>
        </div>

        {/* Tab 1: Form Customizer */}
        {activeTab === 'form-creator' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: 'clamp(20px, 4vw, 40px)', alignItems: 'start' }}>
            
            {/* Customizer Settings Card */}
            <div style={{ backgroundColor: '#2B2E2E', padding: '30px', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.05)', boxShadow: '0 8px 30px rgba(0,0,0,0.2)', display: 'flex', flexDirection: 'column', gap: '24px' }}>
              <div>
                <h2 style={{ fontSize: '18px', fontWeight: '700', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Settings size={18} color="#D7FEFA" />
                  Form Settings
                </h2>
                <p style={{ color: 'rgba(255, 255, 255, 0.5)', fontSize: '13px', lineHeight: '1.4' }}>
                  Customize the fields and instructions candidates will see in their application portal.
                </p>
              </div>

              {/* Instructions Text Field */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'rgba(255,255,255,0.6)' }}>
                  Recruiter Notes / Instructions
                </label>
                <textarea
                  rows={4}
                  value={recruiterNotes}
                  onChange={(e) => setRecruiterNotes(e.target.value)}
                  placeholder="Enter notes for candidates..."
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    backgroundColor: '#1A1D1D',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: '12px',
                    color: '#fff',
                    fontSize: '13px',
                    lineHeight: '1.5',
                    resize: 'vertical',
                    outline: 'none',
                    transition: 'border-color 0.2s ease'
                  }}
                />
              </div>

              {/* Toggle Switches */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <span style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'rgba(255,255,255,0.6)', marginBottom: '4px' }}>
                  Optional Fields Toggles
                </span>

                <ToggleField
                  title="Request Resume"
                  description="Let freshers upload their PDF resume."
                  checked={requestResume}
                  onChange={() => setRequestResume(!requestResume)}
                />

                <ToggleField
                  title="Request GitHub Username"
                  description="Ask for the candidate's GitHub handle for code analysis."
                  checked={requestGithub}
                  onChange={() => setRequestGithub(!requestGithub)}
                />

                <ToggleField
                  title="Request Private Repository Access"
                  description="Securely connect and analyze private repositories."
                  checked={requestGithubPrivate}
                  onChange={() => setRequestGithubPrivate(!requestGithubPrivate)}
                  disabled={!requestGithub}
                  indent
                />

                <ToggleField
                  title="Request LinkedIn Profile"
                  description="Candidate only types their handle after linkedin.com/in/"
                  checked={requestLinkedin}
                  onChange={() => setRequestLinkedin(!requestLinkedin)}
                />

                <ToggleField
                  title="Require Portfolio Link"
                  description="Ask for candidate portfolio URL."
                  checked={requestPortfolio}
                  onChange={() => setRequestPortfolio(!requestPortfolio)}
                />
              </div>

              {/* Share Form Trigger Button */}
              <button 
                onClick={() => setShowInviteDrawer(true)}
                style={{
                  width: '100%',
                  padding: '14px',
                  backgroundColor: '#D7FEFA',
                  color: '#1A1D1D',
                  border: 'none',
                  borderRadius: '9999px',
                  fontWeight: '700',
                  fontSize: '13px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  marginTop: '10px',
                  boxShadow: '0 4px 12px rgba(215, 254, 250, 0.2)',
                  transition: 'transform 0.2s ease'
                }}
              >
                <Mail size={16} />
                <span>Share Form / Invite Candidates</span>
              </button>
            </div>

            {/* Live Form Preview Panel */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'rgba(255,255,255,0.5)' }}>
                <Eye size={16} />
                <span style={{ fontSize: '13px', fontWeight: '500' }}>Live Candidate Portal Preview</span>
              </div>

              {/* Browser Shell Mockup */}
              <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.08)', boxShadow: '0 20px 50px rgba(0,0,0,0.45)', overflow: 'hidden' }}>
                
                {/* Browser Address Bar */}
                <div style={{ backgroundColor: '#2B2E2E', height: '40px', display: 'flex', alignItems: 'center', padding: '0 16px', gap: '8px', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <div style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: 'rgba(255,255,255,0.2)' }} />
                    <div style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: 'rgba(255,255,255,0.2)' }} />
                    <div style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: 'rgba(255,255,255,0.2)' }} />
                  </div>
                  <div style={{ flex: 1, backgroundColor: '#1A1D1D', height: '24px', borderRadius: '6px', fontSize: '10px', color: 'rgba(255,255,255,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'monospace' }}>
                    https://ledgerai.co/apply/REC-MOCK-CODE
                  </div>
                </div>

                {/* Candidate Portal Form content */}
                <div style={{ padding: '30px', backgroundColor: '#FFFFFF', color: '#1A1D1D', display: 'flex', flexDirection: 'column', gap: '20px', maxHeight: '550px', overflowY: 'auto' }}>
                  
                  {/* Portal Header */}
                  <div style={{ textAlign: 'center', borderBottom: '1px solid rgba(0,0,0,0.06)', paddingBottom: '20px' }}>
                    <h3 style={{ fontSize: '22px', fontWeight: '700', color: '#1a1d1d', margin: '0 0 8px 0', letterSpacing: '-0.02em' }}>
                      Student Candidate Portal
                    </h3>
                    
                    {/* Live Recruiter Notes display */}
                    {recruiterNotes && (
                      <div style={{ backgroundColor: '#D7FEFA', padding: '12px 16px', borderRadius: '12px', fontSize: '12px', color: '#1a1d1d', textAlign: 'left', lineHeight: '1.4', marginTop: '12px', borderLeft: '4px solid #2B2E2E' }}>
                        <strong>Recruiter Instructions:</strong><br/>
                        {recruiterNotes}
                      </div>
                    )}
                  </div>

                  {/* Core fields (Always enabled) */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: '#1a1d1d' }}>Project Idea *</label>
                    <textarea 
                      disabled
                      rows={2}
                      placeholder="Describe your core concept..."
                      style={{ width: '100%', padding: '10px 12px', border: '1px solid rgba(0,0,0,0.12)', borderRadius: '8px', backgroundColor: 'rgba(0,0,0,0.02)', fontSize: '12px', resize: 'none' }}
                    />
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: '#1a1d1d' }}>Working Procedure *</label>
                    <textarea 
                      disabled
                      rows={2}
                      placeholder="How will you implement this?"
                      style={{ width: '100%', padding: '10px 12px', border: '1px solid rgba(0,0,0,0.12)', borderRadius: '8px', backgroundColor: 'rgba(0,0,0,0.02)', fontSize: '12px', resize: 'none' }}
                    />
                  </div>

                  {/* Toggled Field 1: Resume */}
                  {requestResume && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', padding: '12px', border: '1px dashed rgba(0,0,0,0.15)', borderRadius: '8px', backgroundColor: 'rgba(0,0,0,0.01)' }}>
                      <label style={{ fontSize: '12px', fontWeight: '600', color: '#1a1d1d', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <FileUp size={14} />
                        Upload PDF Resume *
                      </label>
                      <div style={{ border: '1px dashed rgba(0,0,0,0.15)', padding: '16px', borderRadius: '6px', textAlign: 'center', color: 'rgba(0,0,0,0.5)', fontSize: '11px', cursor: 'default' }}>
                        Drag & Drop or click to browse files
                      </div>
                    </div>
                  )}

                  {/* Toggled Field 2: GitHub */}
                  {requestGithub && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <label style={{ fontSize: '12px', fontWeight: '600', color: '#1a1d1d', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <GitBranch size={14} />
                        GitHub Username *
                      </label>
                      <PrefixedLinkInput prefix="github.com/" value={previewGithub} onChange={setPreviewGithub} placeholder="username" />
                      {requestGithubPrivate && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px', fontSize: '11px', color: 'rgba(0,0,0,0.55)' }}>
                          <Lock size={11} />
                          Candidate will be asked to grant private repository access
                        </div>
                      )}
                    </div>
                  )}

                  {/* Toggled Field: LinkedIn */}
                  {requestLinkedin && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <label style={{ fontSize: '12px', fontWeight: '600', color: '#1a1d1d', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Link2 size={14} />
                        LinkedIn Profile *
                      </label>
                      <PrefixedLinkInput prefix="linkedin.com/in/" value={previewLinkedin} onChange={setPreviewLinkedin} placeholder="username" />
                    </div>
                  )}

                  {/* Toggled Field 3: Portfolio */}
                  {requestPortfolio && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <label style={{ fontSize: '12px', fontWeight: '600', color: '#1a1d1d', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Globe size={14} />
                        Portfolio URL *
                      </label>
                      <input 
                        type="text" 
                        disabled
                        placeholder="https://myportfolio.dev"
                        style={{ width: '100%', padding: '10px 12px', border: '1px solid rgba(0,0,0,0.12)', borderRadius: '8px', backgroundColor: 'rgba(0,0,0,0.02)', fontSize: '12px' }}
                      />
                    </div>
                  )}

                  {/* Submit Button (Pill Design) */}
                  <button 
                    disabled 
                    style={{ 
                      width: '100%', 
                      padding: '14px', 
                      backgroundColor: '#D7FEFA', 
                      color: '#1A1D1D', 
                      border: 'none', 
                      borderRadius: '9999px', 
                      fontWeight: '700', 
                      fontSize: '13px',
                      cursor: 'default',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      marginTop: '8px',
                      boxShadow: '0 4px 12px rgba(215, 254, 250, 0.2)'
                    }}
                  >
                    <span>Encrypt Application</span>
                  </button>

                </div>
              </div>
            </div>

          </div>
        )}

        {/* Tab 2: Submissions & Key Gen (Original Dashboard) */}
        {activeTab === 'submissions' && (
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: 'clamp(20px, 4vw, 40px)' }}>
              {/* LEFT COL: Key Generation */}
              <div style={{ backgroundColor: '#2B2E2E', padding: '30px', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.05)', boxShadow: '0 8px 30px rgba(0,0,0,0.2)' }}>
                <h2 style={{ fontSize: '18px', fontWeight: '700', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Key size={18} color="#f25530" /> Generate Access Key
                </h2>
                <p style={{ color: 'rgba(255, 255, 255, 0.5)', fontSize: '13px', lineHeight: '1.4', marginBottom: '20px' }}>
                  Create a code to send to candidates. Each code gets its own key pair: candidates encrypt with the public key, and only the private key kept in this browser can read their applications.
                </p>
                <button className="cz-btn-hero-primary" style={{ width: '100%', borderRadius: '9999px', marginBottom: '20px' }} onClick={generateCode} disabled={codesBusy}>
                  {codesBusy ? 'Creating keys…' : 'Generate Unique Code'}
                </button>

                {uniqueCode && (
                  <div style={{ backgroundColor: '#1A1D1D', padding: '15px', borderRadius: '12px', border: '1px dashed #D7FEFA', marginBottom: '16px' }}>
                    <div style={{ fontSize: '12px', color: 'rgba(255, 255, 255, 0.5)', marginBottom: '4px' }}>Send this code to the candidate:</div>
                    <div style={{ fontSize: '22px', fontWeight: 'bold', color: '#D7FEFA', fontFamily: 'monospace', wordBreak: 'break-all' }}>{uniqueCode}</div>
                  </div>
                )}

                <div style={{ fontSize: '12px', color: 'rgba(255, 255, 255, 0.6)', lineHeight: 1.5, marginBottom: '12px' }}>
                  Private keys live only in this browser. Download a backup to read applications on another device or after clearing browser data.
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '20px' }}>
                  <button type="button" className="cz-btn-tour" onClick={downloadKeys} disabled={Object.keys(keyring).length === 0}
                    style={{ borderRadius: '9999px' }}>
                    Download key backup
                  </button>
                  <label className="cz-btn-tour" style={{ borderRadius: '9999px', cursor: 'pointer' }}>
                    Import key backup
                    <input type="file" accept="application/json,.json" onChange={importKeys} style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} />
                  </label>
                </div>
                {codesNote && <div role="status" style={{ color: '#D7FEFA', fontSize: '13px', marginBottom: '12px' }}>{codesNote}</div>}
                {codesError && <div role="alert" style={{ color: '#ff8a65', fontSize: '13px', marginBottom: '12px' }}>{codesError}</div>}

                <h3 style={{ fontSize: '14px', fontWeight: 700, margin: '8px 0 10px' }}>Your codes</h3>
                {codes.length === 0 ? (
                  <div style={{ color: 'rgba(255, 255, 255, 0.5)', fontSize: '13px' }}>You haven't created any codes yet.</div>
                ) : (
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {codes.map(c => (
                      <li key={c.code} style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', backgroundColor: '#1A1D1D', padding: '10px 12px', borderRadius: '10px' }}>
                        <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#D7FEFA' }}>{c.code}</span>
                        <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.6)' }}>
                          {c.submissions} application{c.submissions === 1 ? '' : 's'} · {keyring[c.code] ? 'key in this browser' : 'key not in this browser'}
                        </span>
                        <button type="button" onClick={() => revokeCode(c.code)} aria-label={`Revoke ${c.code}`}
                          style={{ marginLeft: 'auto', background: 'transparent', border: '1px solid rgba(255,138,101,0.5)', color: '#ff8a65', borderRadius: '9999px', padding: '4px 12px', fontSize: '12px', cursor: 'pointer' }}>
                          Revoke
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* RIGHT COL: Submissions */}
              <div style={{ backgroundColor: '#2B2E2E', padding: '30px', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.05)', boxShadow: '0 8px 30px rgba(0,0,0,0.2)' }}>
                <h2 style={{ fontSize: '18px', fontWeight: '700', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <UserCheck size={18} color="#D7FEFA" /> Encrypted Submissions
                </h2>
                
                <button type="button" className="cz-btn-tour" onClick={loadCodes} style={{ borderRadius: '9999px', marginBottom: '16px' }}>
                  Refresh
                </button>
                {candidates.length === 0 ? (
                  <div style={{ color: 'rgba(255, 255, 255, 0.5)', textAlign: 'center', padding: '40px 0' }}>
                    No applications yet. When a candidate applies with one of your codes, their encrypted application appears here.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    {candidates.map(cand => (
                      <div key={cand.id} style={{ backgroundColor: '#2B2E2E', padding: '20px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.05)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '15px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                            <CandidateAvatar 
                              githubUsername={decryptedData[cand.id]?.githubUsername} 
                              manualAvatar={decryptedData[cand.id]?.manualAvatar} 
                            />
                            <div>
                              <div style={{ fontWeight: '600' }}>
                                {decryptedData[cand.id]?.githubUsername ? `@${decryptedData[cand.id].githubUsername}` : 'Candidate application'}
                              </div>
                              <div style={{ fontSize: '12px', color: 'rgba(255, 255, 255, 0.5)' }}>
                                Code {cand.code} · {new Date(cand.submittedAt).toLocaleString()}
                              </div>
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: '8px' }}>
                            {!decryptedData[cand.id] && (
                              <button className="cz-btn-tour" style={{ backgroundColor: '#D7FEFA', borderColor: '#D7FEFA', color: '#1A1D1D', borderRadius: '9999px' }} onClick={() => handleDecrypt(cand)}>
                                Decrypt
                              </button>
                            )}
                            <button type="button" onClick={() => deleteApplication(cand)} aria-label={`Delete application sent ${new Date(cand.submittedAt).toLocaleString()}`}
                              style={{ background: 'transparent', border: '1px solid rgba(255,138,101,0.5)', color: '#ff8a65', borderRadius: '9999px', padding: '6px 14px', fontSize: '13px', cursor: 'pointer' }}>
                              Delete
                            </button>
                          </div>
                        </div>
 
                        {decryptedData[cand.id] ? (
                          <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '15px', color: '#FFFFFF' }}>
                            <div style={{ marginBottom: '8px' }}><strong>Project Idea:</strong> {decryptedData[cand.id].idea}</div>
                            <div style={{ marginBottom: '8px' }}><strong>Working Procedure:</strong> {decryptedData[cand.id].workingProcedure}</div>
                            <div style={{ display: 'flex', gap: '20px', marginTop: '15px' }}>
                              <span style={{ backgroundColor: '#f25530', padding: '4px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: 'bold' }}>
                                Score: {decryptedData[cand.id].score ?? 'Pending evaluation'}
                              </span>
                              <span style={{ backgroundColor: '#D7FEFA', color: '#1A1D1D', padding: '4px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: 'bold' }}>
                                Experience: {decryptedData[cand.id].experience} yrs
                              </span>
                            </div>
                            <GithubAnalysis 
                              githubUsername={decryptedData[cand.id].githubUsername} 
                              projectIdea={decryptedData[cand.id].idea}
                              experience={decryptedData[cand.id].experience}
                            />
                          </div>
                        ) : (
                          <div style={{ color: '#ff5722', fontSize: '12px', fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {keyring[cand.code] ? 'Encrypted. Select Decrypt to read it in this browser.' : 'Encrypted. Import the key backup for this code to read it.'}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* BULK UPLOAD */}
            <div style={{ marginTop: '40px', backgroundColor: '#2B2E2E', padding: '30px', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.05)', boxShadow: '0 8px 30px rgba(0,0,0,0.2)' }}>
              <h2 style={{ fontSize: '18px', fontWeight: '700', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <FileText size={18} color="#FFFFFF" /> Bulk Resume/Data Upload (CSV)
              </h2>
              <input type="file" accept=".csv" aria-label="Upload candidate CSV" onChange={handleFileUpload} style={{ marginBottom: '20px', color: '#fff' }} />
              
              {csvData.length > 0 && (
                <div>
                  <p style={{ color: '#D7FEFA', marginBottom: '10px' }}>Successfully parsed {csvData.length} records!</p>
                  <button className="cz-btn-hero-primary" style={{ borderRadius: '9999px' }} onClick={() => navigate('/analytics', { state: { csvData } })}>
                    Run Analytics Engine <ArrowRight size={16} style={{display: 'inline', marginLeft: '8px', verticalAlign: 'middle'}}/>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

      </div>

      {/* --- PHASE 2: SLIDE-OUT INVITE DRAWER OVERLAY --- */}
      {showInviteDrawer && (
        <div 
          onClick={() => setShowInviteDrawer(false)}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: '100vw',
            height: '100vh',
            backgroundColor: 'rgba(26, 29, 29, 0.8)',
            backdropFilter: 'blur(8px)',
            zIndex: 1000,
            display: 'flex',
            justifyContent: 'flex-end'
          }}
        >
          {/* Drawer Panel */}
          <div 
            onClick={(e) => e.stopPropagation()} // Prevent click-out closing when clicking inside
            style={{
              width: '460px',
              height: '100%',
              backgroundColor: '#2B2E2E',
              borderLeft: '1px solid rgba(255, 255, 255, 0.08)',
              padding: '40px 30px',
              display: 'flex',
              flexDirection: 'column',
              gap: '24px',
              boxShadow: '-10px 0 40px rgba(0, 0, 0, 0.3)',
              overflowY: 'auto'
            }}
          >
            {/* Drawer Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Mail size={20} color="#D7FEFA" />
                <h3 style={{ fontSize: '18px', fontWeight: '700', letterSpacing: '-0.02em', margin: 0 }}>
                  Share Form / Invite Candidates
                </h3>
              </div>
              <button 
                onClick={() => setShowInviteDrawer(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'rgba(255,255,255,0.4)',
                  cursor: 'pointer',
                  padding: '4px',
                  display: 'flex',
                  alignItems: 'center'
                }}
              >
                <X size={20} />
              </button>
            </div>

            <p style={{ color: 'rgba(255, 255, 255, 0.5)', fontSize: '13px', lineHeight: '1.4', margin: 0 }}>
              Send invitations to freshers with cryptographic instructions to submit their projects securely.
            </p>

            {/* Drawer Tab Switcher (Pill style) */}
            <div style={{ display: 'inline-flex', backgroundColor: 'rgba(255,255,255,0.03)', padding: '4px', borderRadius: '9999px', border: '1px solid rgba(255,255,255,0.05)', alignSelf: 'flex-start' }}>
              <button 
                onClick={() => setInviteTab('single')}
                style={{
                  backgroundColor: inviteTab === 'single' ? '#D7FEFA' : 'transparent',
                  color: inviteTab === 'single' ? '#1A1D1D' : 'rgba(255,255,255,0.6)',
                  border: 'none',
                  padding: '6px 18px',
                  borderRadius: '9999px',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: '600',
                  transition: 'all 0.2s ease'
                }}
              >
                Single Invite
              </button>
              <button 
                onClick={() => setInviteTab('bulk')}
                style={{
                  backgroundColor: inviteTab === 'bulk' ? '#D7FEFA' : 'transparent',
                  color: inviteTab === 'bulk' ? '#1A1D1D' : 'rgba(255,255,255,0.6)',
                  border: 'none',
                  padding: '6px 18px',
                  borderRadius: '9999px',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: '600',
                  transition: 'all 0.2s ease'
                }}
              >
                Bulk Invite
              </button>
            </div>

            {/* Tab 1: Single Invite */}
            {inviteTab === 'single' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'rgba(255,255,255,0.6)' }}>
                    Candidate Email Address
                  </label>
                  <input 
                    type="email"
                    value={singleEmail}
                    onChange={(e) => setSingleEmail(e.target.value)}
                    placeholder="e.g. candidate@domain.com"
                    style={{
                      width: '100%',
                      padding: '12px 14px',
                      backgroundColor: '#1A1D1D',
                      border: '1px solid rgba(255,255,255,0.08)',
                      borderRadius: '12px',
                      color: '#fff',
                      fontSize: '13px',
                      outline: 'none'
                    }}
                  />
                </div>

                <button 
                  onClick={handleSendSingleInvite}
                  disabled={!singleEmail}
                  style={{
                    width: '100%',
                    padding: '14px',
                    backgroundColor: '#D7FEFA',
                    color: '#1A1D1D',
                    border: 'none',
                    borderRadius: '9999px',
                    fontWeight: '700',
                    fontSize: '13px',
                    cursor: singleEmail ? 'pointer' : 'default',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    boxShadow: singleEmail ? '0 4px 12px rgba(215, 254, 250, 0.2)' : 'none',
                    opacity: singleEmail ? 1 : 0.6
                  }}
                >
                  Send Invitation
                </button>
                {singleStatus === 'unavailable' && (
                  <p role="status" style={{ marginTop: '10px', fontSize: '12px', color: 'rgba(255,255,255,0.7)' }}>
                    Not sent: email invites aren't available here yet. Share the access code with the candidate yourself.
                  </p>
                )}
              </div>
            )}

            {/* Tab 2: Bulk Invite */}
            {inviteTab === 'bulk' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                
                {/* Drag-and-drop zone */}
                <div 
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={handleBulkDrop}
                  style={{
                    border: '2px dashed ' + (dragOver ? '#D7FEFA' : 'rgba(255,255,255,0.15)'),
                    padding: '30px 20px',
                    borderRadius: '16px',
                    textAlign: 'center',
                    cursor: 'pointer',
                    backgroundColor: dragOver ? 'rgba(215, 254, 250, 0.04)' : 'rgba(255,255,255,0.01)',
                    transition: 'all 0.2s ease',
                    position: 'relative'
                  }}
                >
                  <input 
                    type="file" 
                    accept=".csv"
                    onChange={handleBulkUpload}
                    style={{
                      position: 'absolute',
                      top: 0, left: 0, width: '100%', height: '100%',
                      opacity: 0, cursor: 'pointer'
                    }}
                  />
                  <Upload size={24} color="#D7FEFA" style={{ margin: '0 auto 12px' }} />
                  <div style={{ fontSize: '13px', fontWeight: '600', color: '#fff', marginBottom: '4px' }}>Drag & drop your CSV file here</div>
                  <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.4)' }}>Supports .csv spreadsheets containing Candidate Name & Email</div>
                </div>

                {/* Parsed Layout Preview */}
                {bulkCandidates.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'rgba(255,255,255,0.6)', display: 'flex', justifyContent: 'space-between' }}>
                      <span>Parsed Candidates ({bulkCandidates.length})</span>
                      <span style={{ color: '#D7FEFA' }}>Auto-detected columns</span>
                    </div>
                    
                    {/* Scrollable mini-table preview */}
                    <div style={{ backgroundColor: '#1A1D1D', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.05)', overflow: 'hidden', maxHeight: '180px', overflowY: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                        <thead>
                          <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)', backgroundColor: 'rgba(255,255,255,0.02)' }}>
                            <th style={{ padding: '8px 12px', color: 'rgba(255,255,255,0.5)', fontWeight: '600' }}>Candidate Name</th>
                            <th style={{ padding: '8px 12px', color: 'rgba(255,255,255,0.5)', fontWeight: '600' }}>Email Address</th>
                          </tr>
                        </thead>
                        <tbody>
                          {bulkCandidates.map((cand, idx) => (
                            <tr key={idx} style={{ borderBottom: idx === bulkCandidates.length - 1 ? 'none' : '1px solid rgba(255,255,255,0.02)' }}>
                              <td style={{ padding: '8px 12px', color: '#fff' }}>{cand.name || 'Unknown'}</td>
                              <td style={{ padding: '8px 12px', color: '#D7FEFA', fontFamily: 'monospace' }}>{cand.email || 'N/A'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Campaign Action Button */}
                <button 
                  onClick={handleRunCampaign}
                  disabled={bulkCandidates.length === 0}
                  style={{
                    width: '100%',
                    padding: '14px',
                    backgroundColor: '#D7FEFA',
                    color: '#1A1D1D',
                    border: 'none',
                    borderRadius: '9999px',
                    fontWeight: '700',
                    fontSize: '13px',
                    cursor: bulkCandidates.length > 0 ? 'pointer' : 'default',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    boxShadow: bulkCandidates.length > 0 ? '0 4px 12px rgba(215, 254, 250, 0.2)' : 'none',
                    opacity: bulkCandidates.length > 0 ? 1 : 0.5
                  }}
                >
                  Run Automated Outreach Campaign
                </button>
                {campaignStatus === 'unavailable' && (
                  <p role="status" style={{ marginTop: '10px', fontSize: '12px', color: 'rgba(255,255,255,0.7)' }}>
                    Nothing was sent: outreach campaigns aren't available here yet. Use Bulk Campaign in the dashboard.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
