import { useState, useEffect, useRef } from 'react';
import './InteractiveTour.css';

// Every step below describes something the product does today. Names, codes
// and numbers inside the pictures are examples and are labelled as such.
function TourSection({ theme, reverse = false, title, highlight, description, children }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setShown(true);
        observer.disconnect();
      }
    }, { threshold: 0.15 });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  return (
    <section className={`tour-page-section ${theme} ${reverse ? 'tour-reverse' : ''}`} ref={ref}>
      <div className={`tour-page-content ${shown ? 'it-enter-active' : ''}`}>
        <div className="tour-text-block">
          <h2 className="tour-section-title">{title} <span className="cz-fw-highlight">{highlight}</span></h2>
          <p className="tour-section-desc">{description}</p>
        </div>
        <div className="tour-visual-block">{children}</div>
      </div>
    </section>
  );
}

function PanelHeader({ title, subtitle, light = false }) {
  return (
    <div className={`it-builder-header ${light ? 'light-header' : ''}`}>
      <div className="it-b-title">{title}</div>
      <div className="it-b-subtitle">{subtitle}</div>
    </div>
  );
}

const SWITCHES = [
  ['Request GitHub username', 'To see public repositories and languages'],
  ['Request LinkedIn profile', 'Candidates type only their handle'],
  ['Request portfolio link', 'Any web address'],
];

export default function InteractiveTour() {
  return (
    <div className="tour-pages-wrapper">
      <TourSection
        theme="tour-dark"
        title="1. Set Up the" highlight="Application"
        description="Write your instructions, choose which profile links to ask for, and create an access code to share with candidates."
      >
        <div className="it-campaign-builder">
          <PanelHeader title="Form settings" subtitle="Example" />
          <div className="it-form-group">
            <span>Instructions for candidates</span>
            <div className="it-textarea-mock">Tell us about a project you built and what you would do differently.</div>
          </div>
          <div className="it-toggles-container">
            {SWITCHES.map(([name, note]) => (
              <div className="it-toggle-row" key={name}>
                <div className="it-toggle-info">
                  <div className="it-toggle-title">{name}</div>
                  <div className="it-toggle-desc">{note}</div>
                </div>
                <div className="it-toggle-switch on" aria-hidden="true"><div className="it-toggle-knob" /></div>
              </div>
            ))}
          </div>
        </div>
      </TourSection>

      <TourSection
        theme="tour-light" reverse
        title="2. Invite From a" highlight="Spreadsheet"
        description="Import an Excel list, fix rows with a missing or wrong address, and send personal emails from your own email account."
      >
        <div className="it-dropzone file-dropped light-dz">
          <div className="it-dz-content success-state">
            <div className="it-dz-text">candidates.xlsx (example)</div>
            <div className="it-queue-visual light-queue">
              <div className="it-queue-item queue-anim-1">✓ alex@example.com</div>
              <div className="it-queue-item queue-anim-2">✓ sam@example.com</div>
              <div className="it-queue-item queue-anim-3">! row 3: email address is missing</div>
            </div>
          </div>
        </div>
      </TourSection>

      <TourSection
        theme="tour-light"
        title="3. Candidates Apply" highlight="Privately"
        description="Candidates sign in, enter your code and answer. Their browser encrypts the answers before sending them, so our server stores only text it cannot read."
      >
        <div className="it-candidate-view light-cv">
          <PanelHeader light title="Candidate application" subtitle="Example" />
          <div className="it-cv-form light-form">
            <div className="it-cv-field"><span>Project idea</span><div className="it-cv-input">A timetable app for my college</div></div>
            <div className="it-cv-field"><span>GitHub username</span><div className="it-cv-input">github.com/your-name</div></div>
            <div className="it-cv-field"><span>What our server stores</span><div className="it-cv-input">8Jq2vX0c…9kZtA== (encrypted)</div></div>
          </div>
        </div>
      </TourSection>

      <TourSection
        theme="tour-dark" reverse
        title="4. Only You Can" highlight="Read Them"
        description="The key stays in your browser. Open an application there, and see the candidate's public GitHub languages and recently updated repositories beside it."
      >
        <div className="it-analytics-panel">
          <PanelHeader title="Public GitHub activity" subtitle="Example" />
          <div className="it-dash-section visible">
            <div className="it-section-title">Languages, by number of repositories</div>
            <div className="it-pills-list">
              <div className="it-pill">TypeScript 60%</div>
              <div className="it-pill">Python 30%</div>
              <div className="it-pill">CSS 10%</div>
            </div>
          </div>
          <div className="it-dash-section visible">
            <div className="it-section-title">Recently updated</div>
            <ul className="it-strengths-list"><li>timetable-app</li><li>notes-cli</li></ul>
          </div>
        </div>
      </TourSection>
    </div>
  );
}
