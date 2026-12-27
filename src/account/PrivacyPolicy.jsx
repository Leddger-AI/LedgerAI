import Legal, { Contact } from './Legal.jsx';

// Each sentence was checked against the code; docs/redesign-2027/phases/phase-10.md
// lists where. Change the text and the date when the code changes.
const short = (
  <ul>
    <li>LedgerAI keeps what you put in it, and what you connect to it, so that it can show it to you.</li>
    <li>We do not sell data, show advertising or use tracking cookies.</li>
    <li>You can download everything, or delete it, under Settings, Security.</li>
  </ul>
);

const sections = [
  ['who', 'Who we are', (
    <>
      <p>LedgerAI is a web app that shows how much time meetings take and helps with hiring. &quot;We&quot; means the person who runs it. For anything about your data, write to <Contact />.</p>
      <p>If you answered a form or got an email that somebody made with LedgerAI, that person or organisation decides what happens with your answers. Ask them first. We help if you cannot reach them.</p>
    </>
  )],
  ['what', 'What we keep, and why', (
    <dl>
      <dt>Your account</dt>
      <dd>Your email address, and your name and photo if you add them or sign in with Google or GitHub. We need them to let you in and to show you who is signed in.</dd>
      <dt>Your work</dt>
      <dd>Meetings with their title, time and guests; projects, hours, budgets and people of your team; forms, candidates, notes and interviews; emails you write and a list of the ones sent; files and documents you add. We keep them because showing them to you is what LedgerAI does.</dd>
      <dt>Answers to forms</dt>
      <dd>What a visitor sends with a form goes to the person who made the form. That person may also get it by email, and may have a short confirmation sent to the address you gave. Answers that were not sent yet stay in the visitor&apos;s own browser.</dd>
      <dt>Recorded interviews</dt>
      <dd>A recruiter can record an interview with LedgerAI&apos;s browser extension, and has to confirm that everybody agreed. The recording stays on the recruiter&apos;s computer, which also writes down what was said. We keep only that text, with the interview, until the recruiter deletes it.</dd>
      <dt>Private applications</dt>
      <dd>What you send with a recruiter&apos;s link is encrypted before it leaves your device. The recruiter opens it with their own key. You can change your application or take it back with the same link; a recruiter may have saved a copy before.</dd>
      <dt>What was done in your account</dt>
      <dd>A list of important changes, such as a sender that was connected or a download of your data. It helps to find out what happened when something is wrong. It is part of your download.</dd>
      <dt>Technical records</dt>
      <dd>Our hosting providers record requests to the site, with the internet address they came from, to keep it running and safe.</dd>
    </dl>
  )],
  ['google', 'What we do with Google data', (
    <>
      <p>You decide which of these you connect. Each asks Google for its own permission.</p>
      <dl>
        <dt>Google sign-in</dt>
        <dd>We get your name, email address and photo.</dd>
        <dt>Google Calendar</dt>
        <dd>We read the title, time and guests of meetings that you share with other people, and look for changes every 15 minutes until you disconnect. We cannot change your calendar. To suggest a project, our own server compares words; calendar events are not sent to an AI.</dd>
        <dt>Google Drive</dt>
        <dd>We save form analytics there when you ask for it. We can only see the files that LedgerAI made.</dd>
        <dt>Google Meet</dt>
        <dd>We make the video calls of your interviews in your account, show you who joined them, and end them when you say so. We cannot see any other call.</dd>
        <dt>Gmail</dt>
        <dd>We send the emails that you write, from your address. We cannot read your mailbox.</dd>
      </dl>
      <p>LedgerAI&apos;s use of information received from Google APIs will adhere to the <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">Google API Services User Data Policy</a>, including the Limited Use requirements. We do not use this data for advertising, do not sell it, and do not use it to train AI. A person here reads it only if you ask us to, for security, or if the law requires it.</p>
      <p>When you disconnect one of these, we delete its access key. Meetings that were already imported stay until you delete them. You can also take back every permission at once in <a href="https://myaccount.google.com/connections" target="_blank" rel="noreferrer">your Google account</a>.</p>
    </>
  )],
  ['ai', 'What goes to an AI', (
    <>
      <p>LedgerAI can ask Google Gemini for two things. It does so only if this site has a Gemini key, or you added your own under Settings, AI settings.</p>
      <ul>
        <li>For a meeting that you add by hand without a project: its title, its length, the number of people, and the names and descriptions of your projects.</li>
        <li>For a question in the knowledge base: the question, and the passages of your documents that match it.</li>
      </ul>
      <p>With a free Gemini key, Google may use this to improve its products, and people at Google may read it. <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noreferrer">Google&apos;s terms</a> say more. The AI only suggests; it does not decide about people.</p>
    </>
  )],
  ['others', 'Who else handles the data', (
    <>
      <p>These companies store or carry data for us. They may do that in other countries than yours.</p>
      <dl>
        <dt>Supabase and MongoDB</dt><dd>The databases, and signing in.</dd>
        <dt>Netlify, Cloudflare and Render</dt><dd>The first two deliver the website, the third runs the server.</dd>
        <dt>Cloudinary</dt><dd>A profile photo that you upload.</dd>
        <dt>Google</dt><dd>Only what you connect, Gemini as described above, and the emails that LedgerAI itself sends, such as codes.</dd>
        <dt>GitHub</dt><dd>When you look at candidates who gave a GitHub name, we ask GitHub for the public profile and projects under that name. For a private application, your browser asks, and only when you press the button.</dd>
      </dl>
      <p>We give data to nobody else, unless the law makes us.</p>
    </>
  )],
  ['long', 'How long we keep it', (
    <p>Until you delete it. You can delete single things where they are, all of your data, or your whole account. Deleting works at once in our databases. If a provider keeps backups, the data leaves those when they expire.</p>
  )],
  ['safe', 'How it is protected', (
    <ul>
      <li>Connections use HTTPS.</li>
      <li>Access keys and mail passwords are encrypted before they are stored. We never put them in your download.</li>
      <li>Private applications, the resume included, are encrypted in the applicant&apos;s browser. Only the recruiter who made the link can open them. We can see which account sent one, when, and how large it is.</li>
      <li>Our server checks every request for saved data, so that an account reaches only its own.</li>
      <li>Your own Gemini key stays in your browser. Our server uses it for a request and does not store it.</li>
    </ul>
  )],
  ['browser', 'What stays in your browser', (
    <p>We use the browser&apos;s storage for what LedgerAI needs to work: staying signed in, a running timer, how the pages look, answers to a form that you have not sent yet, your own Gemini key, the keys that open applications you receive, and for one hour the application you were about to fill in when you had to sign in first. We use no cookies for advertising or for following you.</p>
  )],
  ['rights', 'Your choices', (
    <>
      <p>Under Settings you can see and correct your data, download a copy, disconnect services, and delete your data or your account. For anything else, for example if you object to something we do, write to <Contact />.</p>
      <p>Depending on where you live, the law gives you these rights, and the right to complain to your data protection authority.</p>
      <p>Emails sent to many people with LedgerAI have a link to unsubscribe. It works without an account.</p>
    </>
  )],
  ['changes', 'Children, and changes', (
    <p>LedgerAI is made for work and not for children under 16. When this text changes, the date at the top changes with it. Before an important change applies, we tell you in LedgerAI or by email.</p>
  )],
];

export default function PrivacyPolicy() {
  return <Legal title="Privacy policy" date="2026-12-27" short={short} sections={sections} other={{ path: '/terms', title: 'Terms of service' }} />;
}
