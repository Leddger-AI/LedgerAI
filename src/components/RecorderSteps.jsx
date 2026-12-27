import { useRecorder } from '../app/recorder.js';
import { ABOUT } from './recorderText.js';
import '../settings/settings.css';

/** How to record one interview, or how to get the recorder. */
export default function RecorderSteps({ told }) {
  const { here } = useRecorder();
  if (!here) return <><p className="ui-note">{ABOUT}</p><p><a className="ui-link" href="/dashboard/settings/integrations">Set up the recorder in Settings</a>. It needs Chrome or Edge on a computer.</p></>;
  return (
    <ol className="set-steps">
      {!told && <li><strong>Ask first.</strong> The invitation did not say that it may be recorded.</li>}
      <li>Join the call, and tell everybody that you are recording.</li>
      <li>Press the <strong>LedgerAI button</strong> at the top right of the browser, behind the puzzle piece, and choose <strong>Start recording</strong>.</li>
      <li>Leave the call when you are done. The transcript appears here some minutes later.</li>
    </ol>
  );
}
