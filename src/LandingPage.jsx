import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Users,
  Cloud,
  RefreshCw,
  Mail,
  LineChart,
  Target,
  Globe,
  Heart,
  Database,
  Layers,
  Cpu,
  Zap,
  Snowflake,
  GitBranch,
  Bot,
  TrendingUp,
  Clock,
  PieChart,
  Bell,
  User,
  BarChart2
} from 'lucide-react';
import './LandingPage.css';
import InteractiveTour from './InteractiveTour';
import EmailFlowTour from './EmailFlowTour';
import TemplateFlowTour from './TemplateFlowTour';
import CollaboratorNetwork from './CollaboratorNetwork';

export default function LandingPage({ onStartDashboard, loading, apiError, onClearError }) {
  const location = useLocation();
  const [scrollHeaderVisible, setScrollHeaderVisible] = useState(true);

  useEffect(() => {
    if (location.pathname === '/security') {
      const element = document.getElementById('security');
      if (element) {
        element.scrollIntoView({ behavior: 'smooth' });
      }
    } else if (location.pathname === '/') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [location.pathname]);

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 120) {
        setScrollHeaderVisible(false);
      } else {
        setScrollHeaderVisible(true);
      }
    };
    window.addEventListener('scroll', handleScroll);
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);
  
  return (
    <div className="lp-wrapper">
      {/* Home Page Top Header Navbar */}
      <header className={`cz-home-header ${scrollHeaderVisible ? 'visible' : 'hidden'}`}>
        <div className="cz-logo" onClick={onStartDashboard} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <img src="/logo.webp" alt="LedgerAI Logo" style={{ width: '32px', height: '32px', borderRadius: '8px' }} />
          LedgerAI
        </div>
        <div className="cz-nav-right">
          <button className="cz-btn-login" onClick={onStartDashboard} disabled={loading}>Log In</button>
          <button className="cz-btn-tour" onClick={onStartDashboard} disabled={loading}>Sign Up</button>
        </div>
      </header>

      {/* Floating API Authentication Error Banner */}
      {apiError && (
        <div style={{
          backgroundColor: 'rgba(215, 254, 250, 0.12)',
          border: '1px solid rgba(215, 254, 250, 0.25)',
          color: 'var(--mint)',
          padding: '10px 20px',
          fontSize: '12px',
          fontWeight: '600',
          position: 'fixed',
          top: '20px',
          left: '50%',
          transform: 'translateX(-50%)',
          borderRadius: '20px',
          zIndex: 1000,
          display: 'flex',
          gap: '10px',
          alignItems: 'center',
          backdropFilter: 'blur(8px)',
          boxShadow: '0 4px 15px rgba(0,0,0,0.6)'
        }}>
          <span>{apiError}</span>
          <button 
            onClick={onClearError} 
            style={{ background: 'none', border: 'none', color: 'var(--mint)', cursor: 'pointer', fontWeight: '700', fontSize: '12px' }}
          >
            ✕
          </button>
        </div>
      )}

      {/* HERO SECTION */}
      <section id="overview" className="cz-hero">
        <div className="cz-hero-left">
          <h1 className="cz-hero-title">
            Your Single Source<br/>
            Of Truth For Secure<br/>
            <span className="cz-fw-highlight">Recruitment</span>
          </h1>
          <p className="cz-hero-desc">
            See where your team's meeting time goes, in hours. Collect candidates with your own forms, and receive private applications that are encrypted before they leave the candidate's browser.
          </p>
        </div>
        
        <div className="cz-hero-right">
          <div className="cz-visual-lockup">
            {/* Chart Card */}
            <div className="cz-chart-card">
              <div className="cz-chart-grid">
                <div className="cz-grid-line"></div>
                <div className="cz-grid-line"></div>
                <div className="cz-grid-line"></div>
                <div className="cz-grid-line"></div>
              </div>
              <div className="cz-bar" style={{ height: '80%' }}></div>
              <div className="cz-bar" style={{ height: '50%' }}></div>
              <div className="cz-bar" style={{ height: '30%' }}></div>
              <div className="cz-bar" style={{ height: '40%' }}></div>
            </div>

            {/* Boxes */}
            <div className="cz-box cz-box-grey cz-pos-top-left">
              <Users size={24} />
            </div>
            
            <div className="cz-box cz-box-grey cz-pos-bottom-left">
              <LineChart size={24} />
            </div>

            <div className="cz-box cz-box-teal cz-pos-r1">
              <Cloud size={24} />
            </div>
            <div className="cz-box cz-box-beige cz-pos-r2">
              <RefreshCw size={24} />
            </div>
            <div className="cz-box cz-box-grey cz-pos-r3">
              <Mail size={24} />
            </div>
            <div className="cz-box cz-box-grey cz-pos-r4">
              <TrendingUp size={24} />
            </div>
            <div className="cz-box cz-box-grey cz-pos-r5">
              <Users size={24} />
            </div>
            <div className="cz-box cz-box-grey cz-pos-r6">
              <Target size={24} />
            </div>

            <div className="cz-box cz-box-grey cz-pos-bottom-globe">
              <Globe size={24} />
            </div>

            <div className="cz-alert-tag">
              <Heart size={14} /> Free &amp; open source
            </div>
          </div>
        </div>
      </section>

      {/* PHASE 2: HOW IT WORKS SECTION */}
      <section id="how-it-works" className="cz-hiw-section">
        {/* NAVBAR PLACEHOLDER */}
        <div id="navbar-placeholder" style={{ height: '48px', margin: '0 auto 40px auto' }}></div>

        <div className="cz-hiw-header">
          <h2 className="cz-hiw-title">
            How It <span className="cz-fw-highlight">Works</span>?
          </h2>
          <p className="cz-hiw-subtitle">
            Private applications, step by step. The server never sees the answers in readable form.
          </p>
        </div>

        <div className="cz-hiw-grid">
          {/* Col 1 */}
          <div className="cz-hiw-col">
            <div className="cz-hiw-visual-container">
              <div className="cz-3x3-grid">
                <div className="cz-grid-box cz-box-gray"><Database size={24} className="cz-sq-icon" /></div>
                <div className="cz-grid-box cz-box-beige"><Layers size={24} className="cz-sq-icon" /></div>
                <div className="cz-grid-box cz-box-teal"><Cpu size={24} className="cz-sq-icon" /></div>
                <div className="cz-grid-box cz-box-teal"><Zap size={24} className="cz-sq-icon" /></div>
                <div className="cz-grid-box cz-box-beige"><Cloud size={24} className="cz-sq-icon" /></div>
                <div className="cz-grid-box cz-box-orange"><Snowflake size={24} className="cz-sq-icon" /></div>
                <div className="cz-grid-box cz-box-beige"><GitBranch size={24} className="cz-sq-icon" /></div>
                <div className="cz-grid-box cz-box-gray"><Mail size={24} className="cz-sq-icon" /></div>
                <div className="cz-grid-box cz-box-beige"><Bot size={24} className="cz-sq-icon" /></div>
              </div>
            </div>
            <h3 className="cz-hiw-col-title">Make a Private Link</h3>
            <p className="cz-hiw-col-desc">
              A recruiter chooses what to ask and shares a link. The key that opens the answers stays in the recruiter's browser.
            </p>
          </div>

          {/* Col 2 */}
          <div className="cz-hiw-col">
            <div className="cz-hiw-visual-container">
              <div className="cz-wireframe-container cz-wf2">
                <div className="cz-wf-box cz-wf2-r1-left"></div>
                <div className="cz-wf-box cz-wf2-r1-right">
                  <div className="cz-wf-badge"><Bell size={12} /></div>
                </div>
                <div className="cz-wf-box cz-wf2-r2-left">
                  <div className="cz-wf-badge"><Clock size={12} /></div>
                </div>
                <div className="cz-wf-box cz-wf2-r2-right"></div>
                <div className="cz-wf2-r3-all">
                  <div className="cz-wf-box cz-wf2-r3-1"></div>
                  <div className="cz-wf-box cz-wf2-r3-2">
                    <div className="cz-wf-badge"><PieChart size={12} /></div>
                  </div>
                  <div className="cz-wf-box cz-wf2-r3-3"></div>
                </div>
              </div>
            </div>
            <h3 className="cz-hiw-col-title">Private Applications</h3>
            <p className="cz-hiw-col-desc">
              Candidates sign in and answer. Their answers and resume are encrypted in the browser before they are sent.
            </p>
          </div>

          {/* Col 3 */}
          <div className="cz-hiw-col">
            <div className="cz-hiw-visual-container">
              <div className="cz-wireframe-container cz-wf3">
                <div className="cz-wf-box cz-wf3-r1-left">
                  <div className="cz-wf-badge"><User size={12} /></div>
                </div>
                <div className="cz-wf-box cz-wf3-r1-right"></div>
                <div className="cz-wf-box cz-wf3-r2-left"></div>
                <div className="cz-wf-box cz-wf3-r2-right">
                  <div className="cz-wf-badge"><BarChart2 size={12} /></div>
                </div>
                <div className="cz-wf3-r3-all">
                  <div className="cz-wf-box cz-wf3-r3-1"></div>
                  <div className="cz-wf-box cz-wf3-r3-2"></div>
                  <div className="cz-wf-box cz-wf3-r3-3"></div>
                </div>
              </div>
            </div>
            <h3 className="cz-hiw-col-title">Read and Follow Up</h3>
            <p className="cz-hiw-col-desc">
              Only the recruiter's browser can open the applications. Interviews get a video room and a calendar file to send.
            </p>
          </div>
        </div>
      </section>

      {/* INTERACTIVE PRODUCT TOUR SECTION (Original 4-step) */}
      <section style={{ padding: '0 20px', marginBottom: '80px' }}>
        <InteractiveTour />
      </section>

      {/* EMAIL FLOW LIVE SHOWCASE — sidebar pages: Body, Automation, Excel */}
      <section style={{ padding: '80px 20px' }}>
        <EmailFlowTour />
      </section>

      {/* TEMPLATE FLOW LIVE SHOWCASE — sidebar pages: builder, Schedule */}
      <section style={{ padding: '0 20px 80px 20px' }}>
        <TemplateFlowTour />
      </section>

      {/* PHASE 4: COMBINED FEATURES SECTION */}
      <section id="security" className="cz-alt-section cz-alt-dark" style={{ padding: '100px 20px' }}>
        <div className="cz-security-grid">
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <div className="cz-alt-text" style={{ margin: 0, padding: 0, width: '100%' }}>
              <h2 className="cz-alt-title" style={{ fontSize: '2.2rem' }}>
                <span className="cz-fw-highlight">Secure</span> Candidate Data
              </h2>
              <p className="cz-alt-desc">
                Applications sent with a private link are encrypted with AES in the candidate's browser. Answers to ordinary public forms are not: they are stored so that the form's owner can read them.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <div className="cz-alt-text" style={{ margin: 0, padding: 0, width: '100%' }}>
              <h2 className="cz-alt-title" style={{ fontSize: '2.2rem' }}>
                <span className="cz-fw-highlight">Measure</span> Meeting Time
              </h2>
              <p className="cz-alt-desc">
                A one-hour meeting with six people uses six hours. LedgerAI adds that up for each project, suggests which project a meeting belongs to, and warns you when a time budget is nearly used.
              </p>
            </div>
          </div>

        </div>
      </section>


      

      {/* PHASE 5: THE OPEN-SOURCE COLLABORATOR NETWORK */}
      <CollaboratorNetwork />

      <footer style={{ padding: '32px 24px', borderTop: '1px solid rgba(20,20,20,0.08)', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '16px', maxWidth: '1200px', margin: '0 auto', fontSize: '13px', color: 'var(--ink-3)' }}>
        <span>© {new Date().getFullYear()} LedgerAI. All rights reserved.</span>
        <div style={{ display: 'flex', gap: '20px' }}>
          <a href="/privacy" style={{ color: 'var(--ink-2)', textDecoration: 'none' }}>Privacy Policy</a>
          <a href="/terms" style={{ color: 'var(--ink-2)', textDecoration: 'none' }}>Terms of Service</a>
          <a href="/security" style={{ color: 'var(--ink-2)', textDecoration: 'none' }}>Security</a>
          <a href="/login" style={{ color: 'var(--teal-dark)', textDecoration: 'none', fontWeight: 600 }}>Sign In</a>
        </div>
      </footer>

    </div>
  );
}
