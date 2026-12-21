import { useState, useEffect } from 'react';
import { Lock, FileSignature, UploadCloud, Link2, GitBranch, Globe } from 'lucide-react';
import '../LandingPage.css'; // Inherit styling
import { getCurrentUser, getAuthToken } from '../supabaseAuth';
import { encryptForRecruiter, shrinkImage } from '../utils/portalCrypto';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

// Field template until the recruiter's own settings for the code are loaded.
const DEFAULT_FORM_CONFIG = {
  requestResume: true,
  requestGithub: true,
  requestGithubPrivate: false,
  requestLinkedin: true,
  requestPortfolio: true,
  recruiterNotes: ''
};

// Input with a locked domain prefix chip, e.g. "linkedin.com/in/" + editable handle
function PrefixedLinkInput({ prefix, value, onChange, placeholder, id }) {
  return (
    <div style={{ display: 'flex', width: '100%', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '8px', overflow: 'hidden', backgroundColor: '#1A1D1D' }}>
      <span style={{ padding: '12px 6px 12px 12px', fontSize: '13px', color: 'rgba(255,255,255,0.4)', whiteSpace: 'nowrap', backgroundColor: 'rgba(255,255,255,0.04)', display: 'flex', alignItems: 'center' }}>
        {prefix}
      </span>
      <input
        id={id}
        type="text"
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        style={{ flex: 1, minWidth: 0, padding: '12px 12px 12px 4px', border: 'none', backgroundColor: 'transparent', fontSize: '14px', outline: 'none', color: '#ffffff' }}
      />
    </div>
  );
}

export default function StudentPortal() {
  const [code, setCode] = useState('');
  const [isCodeValid, setIsCodeValid] = useState(false);
  const [formConfig, setFormConfig] = useState(DEFAULT_FORM_CONFIG);
  const [formData, setFormData] = useState({ idea: '', procedure: '', experience: '', githubUsername: '', linkedinUsername: '', portfolioUrl: '', manualAvatar: '' });
  
  useEffect(() => {
    // Ensure user is signed in (Supabase handles session persistence)
    getCurrentUser().then((user) => {
      if (!user) {
        // No anonymous auth in Supabase by default — user can still browse
      }
    });

    const params = new URLSearchParams(window.location.search);
    const username = params.get('githubUsername');
    const token = params.get('githubToken');
    const status = params.get('status');

    if (status === 'connected' && username) {
      setFormData(prev => ({
        ...prev,
        githubUsername: username
      }));
      localStorage.setItem('github_access_token', token);
      alert(`Successfully connected GitHub account: ${username}!`);
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  const handleConnectGitHub = async () => {
    const clientId = 'Iv23liDJmyW1k1Xc3aA6';
    const redirectUri = encodeURIComponent('http://localhost:8000/api/github/callback');
    
    // Extract candidate user ID (Supabase)
    const currentUser = await getCurrentUser();
    const userId = currentUser?.id || 'anonymous';
    // Unguessable OAuth state (CSRF protection) from the crypto RNG
    const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    const state = `${nonce}:${userId}`;
    
    localStorage.setItem('github_oauth_state', state);
    const authUrl = `https://github.com/login/oauth/authorize?client_id=${clientId}&redirect_uri=${redirectUri}&state=${state}&scope=user:email`;
    window.location.href = authUrl;
  };
  const [submitted, setSubmitted] = useState(false);
  const [submittedAt, setSubmittedAt] = useState(null);
  const [recruiterKey, setRecruiterKey] = useState(null);
  const [codeError, setCodeError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleVerifyCode = async () => {
    const normalized = code.trim().toUpperCase();
    setCodeError('');
    if (!/^REC-[A-Z2-9]{10}$/.test(normalized)) {
      setCodeError('Codes look like REC- followed by 10 letters or digits.');
      return;
    }
    setBusy(true);
    try {
      const token = await getAuthToken();
      if (!token) { setCodeError('Please sign in to apply.'); return; }
      const res = await fetch(`${API_BASE_URL}/api/recruiter/codes/${normalized}`, { headers: { Authorization: `Bearer ${token}` } });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) { setCodeError(body.error || 'Could not check this code.'); return; }
      setCode(body.code);
      setFormConfig({ ...DEFAULT_FORM_CONFIG, ...body.formConfig });
      setRecruiterKey(body.publicKey);
      setIsCodeValid(true);
    } catch {
      setCodeError('Could not reach the server. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      // A small thumbnail keeps the encrypted application light.
      const manualAvatar = await shrinkImage(file);
      setFormData(prev => ({ ...prev, manualAvatar }));
    } catch {
      setSubmitError('That file is not an image we can read.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    // Encrypted in this browser with the recruiter's public key: the server
    // stores and delivers it but cannot read it.
    const application = {
      idea: formData.idea,
      workingProcedure: formData.procedure,
      experience: parseInt(formData.experience) || 0,
      // Placeholder score until server-side evaluation lands — flagged so
      // reviewers never mistake it for a real assessment.
      score: null,
      scoreNote: 'pending-evaluation',
      githubUsername: formConfig.requestGithub ? formData.githubUsername || '' : '',
      githubPrivateAccessGranted: formConfig.requestGithubPrivate,
      linkedinUsername: formConfig.requestLinkedin ? formData.linkedinUsername || '' : '',
      portfolioUrl: formConfig.requestPortfolio ? formData.portfolioUrl || '' : '',
      manualAvatar: formData.manualAvatar || ''
    };

    setBusy(true);
    try {
      const encrypted = await encryptForRecruiter(recruiterKey, application);
      const token = await getAuthToken();
      if (!token) { setSubmitError('Please sign in to send your application.'); return; }
      const res = await fetch(`${API_BASE_URL}/api/recruiter/codes/${code}/submissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(encrypted),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) { setSubmitError(body.error || 'Your application could not be sent. Please try again.'); return; }
      setSubmittedAt(body.submittedAt ? new Date(body.submittedAt) : new Date());
      setSubmitted(true);
    } catch {
      setSubmitError('Your application could not be encrypted or sent. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="lp-wrapper" style={{ minHeight: '100vh', background: '#1A1D1D', color: '#ffffff' }}>
      <div style={{ maxWidth: '800px', margin: '0 auto', padding: '120px clamp(16px, 4vw, 40px) 40px' }}>
        <div style={{ textAlign: 'center', marginBottom: '50px' }}>
          <h1 style={{ fontSize: '42px', fontWeight: '700', letterSpacing: '-0.02em', marginBottom: '16px', color: '#ffffff' }}>
            Student Candidate Portal
          </h1>
          <p style={{ color: 'rgba(255, 255, 255, 0.7)', fontSize: '18px' }}>
            Write your project proposal. It is encrypted in your browser so only the recruiter can read it.
          </p>
        </div>

        {!isCodeValid ? (
          <div style={{ backgroundColor: '#2B2E2E', padding: 'clamp(20px, 5vw, 40px)', borderRadius: '16px', boxShadow: '0 10px 40px rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.08)', textAlign: 'center', color: '#ffffff' }}>
            <Lock size={48} color="#D7FEFA" style={{ margin: '0 auto 20px' }} />
            <h2 style={{ fontSize: '24px', marginBottom: '20px', color: '#ffffff' }}>Enter Recruiter Code</h2>
            <input 
              type="text" 
              aria-label="Recruiter code" placeholder="e.g. REC-7K2M9QXA4B" 
              value={code}
              onChange={(e) => { setCode(e.target.value); setCodeError(''); }}
              onKeyDown={(e) => { if (e.key === 'Enter') handleVerifyCode(); }}
              aria-invalid={Boolean(codeError)} aria-describedby={codeError ? 'sp-code-error' : undefined}
              style={{ width: '100%', maxWidth: '300px', padding: '12px 16px', fontSize: '16px', backgroundColor: '#1A1D1D', color: '#ffffff', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '8px', marginBottom: '20px', textAlign: 'center', outline: 'none' }}
            />
            {codeError && (
              <div id="sp-code-error" role="alert" style={{ color: '#ff8a65', fontSize: '14px', marginBottom: '16px' }}>{codeError}</div>
            )}
            <button className="cz-btn-hero-primary" onClick={handleVerifyCode} disabled={busy} style={{ background: '#D7FEFA', color: '#1A1D1D', border: 'none', padding: '12px 28px', borderRadius: '9999px', fontWeight: '700', cursor: 'pointer' }}>
              {busy ? 'Checking…' : 'Verify & Proceed'}
            </button>
          </div>
        ) : !submitted ? (
          <div style={{ backgroundColor: '#2B2E2E', padding: 'clamp(20px, 5vw, 40px)', borderRadius: '16px', boxShadow: '0 10px 40px rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.08)', color: '#ffffff' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '30px', color: '#ffffff', fontWeight: '600' }}>
              <FileSignature size={24} /> Secure Application Form
            </div>
            
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div>
                <label htmlFor="sp-idea" style={{ display: 'block', fontWeight: '600', marginBottom: '8px', color: 'rgba(255,255,255,0.8)' }}>Project Idea</label>
                <textarea id="sp-idea" 
                  required
                  rows={4}
                  style={{ width: '100%', padding: '12px', backgroundColor: '#1A1D1D', color: '#ffffff', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '8px', resize: 'vertical', outline: 'none' }}
                  value={formData.idea}
                  onChange={(e) => setFormData({...formData, idea: e.target.value})}
                  placeholder="Describe your core concept..."
                />
              </div>

              <div>
                <label htmlFor="sp-procedure" style={{ display: 'block', fontWeight: '600', marginBottom: '8px', color: 'rgba(255,255,255,0.8)' }}>Working Procedure</label>
                <textarea id="sp-procedure" 
                  required
                  rows={4}
                  style={{ width: '100%', padding: '12px', backgroundColor: '#1A1D1D', color: '#ffffff', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '8px', resize: 'vertical', outline: 'none' }}
                  value={formData.procedure}
                  onChange={(e) => setFormData({...formData, procedure: e.target.value})}
                  placeholder="How will you implement this?"
                />
              </div>

              <div>
                <label htmlFor="sp-experience" style={{ display: 'block', fontWeight: '600', marginBottom: '8px', color: 'rgba(255,255,255,0.8)' }}>Years of Experience (Tech)</label>
                <input id="sp-experience" 
                  type="number"
                  required
                  style={{ width: '100%', padding: '12px', backgroundColor: '#1A1D1D', color: '#ffffff', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '8px', outline: 'none' }}
                  value={formData.experience}
                  onChange={(e) => setFormData({...formData, experience: e.target.value})}
                  placeholder="e.g. 2"
                />
              </div>

              {formConfig.requestGithub && (
                <div>
                  <label htmlFor="sp-github" style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '600', marginBottom: '8px', color: 'rgba(255,255,255,0.8)' }}>
                    <GitBranch size={14} /> GitHub Username
                  </label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                    <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                      <PrefixedLinkInput id="sp-github"
                        prefix="github.com/"
                        value={formData.githubUsername}
                        onChange={(e) => setFormData({...formData, githubUsername: e.target.value})}
                        placeholder="torvalds"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleConnectGitHub}
                      style={{
                        backgroundColor: '#2B2E2E',
                        color: '#ffffff',
                        border: '1px solid rgba(255, 255, 255, 0.08)',
                        borderRadius: '8px',
                        padding: '10px 16px',
                        fontWeight: '600',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        transition: 'background-color 0.2s',
                        flexShrink: 0
                      }}
                    >
                      Connect GitHub
                    </button>
                  </div>
                  {formConfig.requestGithubPrivate && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px', fontSize: '12px', color: 'rgba(255,255,255,0.5)' }}>
                      <Lock size={12} />
                      This recruiter also requests access to your private repositories.
                    </div>
                  )}
                </div>
              )}

              {formConfig.requestLinkedin && (
                <div>
                  <label htmlFor="sp-linkedin" style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '600', marginBottom: '8px', color: 'rgba(255,255,255,0.8)' }}>
                    <Link2 size={14} /> LinkedIn Profile
                  </label>
                  <PrefixedLinkInput id="sp-linkedin"
                    prefix="linkedin.com/in/"
                    value={formData.linkedinUsername}
                    onChange={(e) => setFormData({...formData, linkedinUsername: e.target.value})}
                    placeholder="janedoe"
                  />
                </div>
              )}

              {formConfig.requestPortfolio && (
                <div>
                  <label htmlFor="sp-portfolio" style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '600', marginBottom: '8px', color: 'rgba(255,255,255,0.8)' }}>
                    <Globe size={14} /> Portfolio URL
                  </label>
                  <input id="sp-portfolio"
                    type="text"
                    style={{ width: '100%', padding: '12px', backgroundColor: '#1A1D1D', color: '#ffffff', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '8px', outline: 'none' }}
                    value={formData.portfolioUrl}
                    onChange={(e) => setFormData({...formData, portfolioUrl: e.target.value})}
                    placeholder="https://myportfolio.dev"
                  />
                </div>
              )}

              <div>
                <label htmlFor="sp-photo" style={{ display: 'block', fontWeight: '600', marginBottom: '8px', color: 'rgba(255,255,255,0.8)' }}>Profile Picture (Manual Upload)</label>
                <input id="sp-photo" 
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  style={{ width: '100%', padding: '12px', backgroundColor: '#1A1D1D', color: '#ffffff', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '8px', outline: 'none' }}
                />
                {formData.manualAvatar && (
                  <div style={{ marginTop: '10px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <img 
                      src={formData.manualAvatar} 
                      alt="Preview" 
                      style={{ width: '50px', height: '50px', borderRadius: '50%', objectFit: 'cover', border: '2px solid #D7FEFA' }} 
                    />
                    <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.6)' }}>Manual image selected</span>
                  </div>
                )}
              </div>

              <div style={{ backgroundColor: 'rgba(215, 254, 250, 0.1)', padding: '15px', borderRadius: '8px', border: '1px solid rgba(215, 254, 250, 0.2)', fontSize: '13px', color: '#ffffff' }}>
                <Lock size={14} style={{ display: 'inline', marginRight: '6px', verticalAlign: 'middle' }} />
                Your answers are encrypted in your browser with this recruiter's public key (RSA-OAEP + AES-256-GCM). LedgerAI stores and delivers them but cannot read them.
              </div>

              {submitError && (
                <div role="alert" style={{ color: '#ff8a65', fontSize: '14px' }}>{submitError}</div>
              )}

              <button type="submit" disabled={busy || !recruiterKey} className="cz-btn-hero-primary" style={{ marginTop: '10px', background: '#D7FEFA', color: '#1A1D1D', border: 'none', padding: '12px 28px', borderRadius: '9999px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                <UploadCloud size={16} />
                {busy ? 'Encrypting and sending…' : 'Encrypt & Send Application'}
              </button>
            </form>
          </div>
        ) : (
          <div style={{ backgroundColor: '#2B2E2E', padding: 'clamp(20px, 5vw, 50px)', borderRadius: '16px', boxShadow: '0 10px 40px rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.08)', textAlign: 'center', color: '#ffffff' }}>
            <div style={{ width: '60px', height: '60px', backgroundColor: 'rgba(215, 254, 250, 0.15)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
              <Lock size={30} color="#D7FEFA" />
            </div>
            <h2 style={{ fontSize: '24px', marginBottom: '16px', color: '#ffffff' }}>Application sent</h2>
            <p style={{ color: 'rgba(255, 255, 255, 0.7)', marginBottom: '20px' }}>
              Your application was encrypted in your browser and delivered to the recruiter for code <strong style={{ color: '#D7FEFA', fontFamily: 'monospace' }}>{code}</strong>
              {submittedAt ? ` on ${submittedAt.toLocaleString()}` : ''}. Only they can decrypt it.
            </p>
            <button type="button" onClick={() => setSubmitted(false)} style={{ background: 'transparent', color: '#D7FEFA', border: '1px solid rgba(215,254,250,0.4)', padding: '10px 20px', borderRadius: '9999px', fontWeight: '600', cursor: 'pointer' }}>
              Edit and resend
            </button>
            <p style={{ color: 'rgba(255, 255, 255, 0.5)', fontSize: '13px', marginTop: '12px' }}>Resending replaces your earlier application.</p>
          </div>
        )}
      </div>
    </div>
  );
}
