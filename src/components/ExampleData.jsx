import { useState } from 'react';
import { Sparkles, Trash2 } from 'lucide-react';
import { newConfig, questionsOf } from '../applications/applicationModel.js';
import { api } from '../utils/api.js';
import { encryptForRecruiter, forgetKey, generateRecruiterKeys, saveKey } from '../utils/portalCrypto.js';
import { useApi } from '../utils/useApi.js';
import { Button, Confirm, toast } from '../ui';
import './exampleData.css';

const APPLICANTS = [
  { name: 'Ada Eriksen', email: 'ada.eriksen@example.com', idea: 'A map of quiet places in the city, for people who cannot stand noise.', workingProcedure: 'I would start with a paper map and ten people, then build a small web page.', experience: '2 years, and one internship' },
  { name: 'Bruno Costa', email: 'bruno.costa@example.com', idea: 'A shared shopping list that knows what each shop really has.', workingProcedure: 'First one shop and its price list as a file, then a second one to see what differs.', experience: 'My studies, and a shop system for my family' },
  { name: 'Chioma Eze', email: 'chioma.eze@example.com', idea: 'Reminders for medicine that also work without internet.', workingProcedure: 'An app that keeps everything on the phone. I would test it with my grandparents.', experience: '4 years as a developer' },
];

/** Private applications: only this browser may know their key, so it makes and encrypts them. */
async function addApplications() {
  const formConfig = { ...newConfig(), requestResume: false, recruiterNotes: 'An example. Three people have applied with this link.' };
  const { publicJwk, privateJwk } = await generateRecruiterKeys();
  const { code: { code } } = await api('/recruiter/codes', { method: 'POST', body: { title: 'Developer (example)', publicKey: publicJwk, formConfig } });
  try {
    saveKey(code, privateJwk);
    const asked = questionsOf(formConfig).map((q) => q.id);
    const sealed = await Promise.all(APPLICANTS.map((a) => encryptForRecruiter(publicJwk, Object.fromEntries(asked.map((id) => [id, a[id]])))));
    await api('/examples/applications', { method: 'POST', body: { code, sealed } });
  } catch (error) {
    forgetKey(code);
    await api(`/recruiter/codes/${code}`, { method: 'DELETE' }).catch(() => {});
    throw error;
  }
}

function useExamples(onChanged) {
  const { data, failed, reload } = useApi('/examples');
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    try {
      await api('/examples', { method: 'POST', body: { offset: new Date().getTimezoneOffset() } });
      const all = await addApplications().then(() => true, () => false);
      toast(all ? 'The example data is there. Open any page to see it.' : 'The example data is there, only the private applications could not be made in this browser.');
    } catch (error) { toast(error.message, { tone: 'bad' }); }
    await onChanged();
    reload();
    setBusy(false);
  };
  const remove = async () => {
    const { codes } = await api('/examples', { method: 'DELETE' });
    codes.forEach(forgetKey);
    toast('The example data was removed.');
    await onChanged();
    reload();
  };
  return { there: data?.there, failed, busy, add, remove };
}

function RemoveButton({ remove }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Button icon={Trash2} onClick={() => setAsking(true)}>Remove example data</Button>
      {asking && (
        <Confirm title="Remove the example data?" action="Remove it" run={remove} onClose={() => setAsking(false)}>
          <p>Every example goes, with what you added to one: a note on an example candidate, for instance. What you made yourself stays.</p>
        </Confirm>
      )}
    </>
  );
}

/** Adds examples to every page, or removes them. `onChanged` loads the meetings again. */
export default function ExampleData({ onChanged }) {
  const { there, failed, busy, add, remove } = useExamples(onChanged);
  return (
    <div className="ex-row">
      <p className="ui-note">
        {there
          ? 'This account has example data: meetings, projects, candidates, forms, emails and more. Removing it leaves everything you made yourself.'
          : 'Fill every page with example data: meetings, projects, candidates, forms, emails and more. The people are made up, no email is ever sent, and you can remove all of it at once.'}
      </p>
      {there
        ? <RemoveButton remove={remove} />
        : <Button icon={Sparkles} busy={busy} disabled={there === undefined && !failed} onClick={add}>Add example data</Button>}
    </div>
  );
}

/** One line on Today while there are examples, so nobody takes them for real. */
export function ExampleNote({ onChanged }) {
  const { there, remove } = useExamples(onChanged);
  if (!there) return null;
  return <div className="ex-row ex-note"><p>You are looking at example data, together with anything you added yourself.</p><RemoveButton remove={remove} /></div>;
}
