import Legal, { Contact } from './Legal.jsx';

const short = (
  <ul>
    <li>What you put into LedgerAI stays yours.</li>
    <li>Use it lawfully, and write only to people who may expect to hear from you.</li>
    <li>Suggestions can be wrong. Decisions about people and projects are yours.</li>
  </ul>
);

const sections = [
  ['about', 'What these terms cover', (
    <p>These are the rules for using LedgerAI, a web app that shows how much time meetings take and helps with hiring. By using it, you accept them. If you do not agree, please do not use it. The <a href="/privacy">privacy policy</a> says what happens to data.</p>
  )],
  ['account', 'Your account', (
    <ul>
      <li>You sign in with an email address and a password, with Google, or with GitHub. Use your own, correct address.</li>
      <li>Keep your password to yourself. You are responsible for what happens in your account.</li>
      <li>If you think that somebody else got in, sign out everywhere under Settings, Security, change your password, and tell us.</li>
      <li>You can delete your account there at any time.</li>
    </ul>
  )],
  ['content', 'What you put in', (
    <>
      <p>It stays yours. You allow us to store it, process it and show it, only as far as LedgerAI needs that to work for you.</p>
      <p>Put in only what you are allowed to. If you collect details about other people, for example with a form, you decide what they are used for. You must tell those people, and follow the law that applies to you.</p>
    </>
  )],
  ['email', 'Emails you send', (
    <p>Emails go out from your own address and in your name. Do not send spam, and do not write to people who unsubscribed or who have no reason to expect your email. Your mail provider has its own limits and rules.</p>
  )],
  ['not', 'What is not allowed', (
    <ul>
      <li>Breaking the law, or hurting or exploiting anyone, above all children.</li>
      <li>Pretending to be another person or organisation.</li>
      <li>Trying to reach the data of others, to get around limits, or to disturb the service.</li>
      <li>Asking in a form for passwords, card numbers or other secrets.</li>
    </ul>
  )],
  ['ai', 'Suggestions can be wrong', (
    <p>LedgerAI suggests projects for meetings and writes answers from your documents, sometimes with an AI. Check them before you rely on them. Do not let a suggestion alone decide about a person.</p>
  )],
  ['service', 'The service', (
    <p>LedgerAI is offered as it is. We try to keep it working and correct, but we do not promise that it is always available or free of mistakes. Keep your own copy of what matters to you; you can download it under Settings, Security.</p>
  )],
  ['liability', 'Liability', (
    <p>As far as the law allows, we are not liable for indirect damage, such as lost profit or lost data, that comes from using LedgerAI or from not being able to use it. Nothing here limits rights that the law does not let you give up.</p>
  )],
  ['ours', 'What is ours', (
    <p>The LedgerAI name, design and software belong to us and to those who license parts of it to us. These terms do not give you rights to them beyond using the service.</p>
  )],
  ['end', 'Ending, and changes', (
    <>
      <p>You can stop at any time. We can close an account that breaks these terms, and we can stop offering LedgerAI. Where we can, we tell you first, so that you can download your data.</p>
      <p>We can change these terms. The date at the top says when that last happened. Before an important change applies, we tell you in LedgerAI or by email.</p>
    </>
  )],
  ['contact', 'Questions', <p key="contact">Write to <Contact />.</p>],
];

export default function TermsOfService() {
  return <Legal title="Terms of service" date="2026-12-24" short={short} sections={sections} other={{ path: '/privacy', title: 'Privacy policy' }} />;
}
