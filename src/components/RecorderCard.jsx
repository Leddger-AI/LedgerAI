import { Download } from 'lucide-react';
import { useRecorder } from '../app/recorder.js';
import { Card, Chrome, Edge } from '../ui';
import { StateBadge } from './Connection.jsx';
import { ABOUT } from './recorderText.js';
import '../settings/settings.css';

const RECORDER_FILE = '/recorder/ledgerai-recorder.zip';

function Install() {
  return (
    <ol className="set-steps">
      <li><strong>Download the file</strong> and unpack it into a folder that stays there.</li>
      <li>Open <strong>chrome://extensions</strong> in <span className="ui-named"><Chrome size={16} />Chrome</span>, or <strong>edge://extensions</strong> in <span className="ui-named"><Edge size={16} />Edge</span>, and switch on <strong>Developer mode</strong>.</li>
      <li>Choose <strong>Load unpacked</strong> and pick the folder. Then load this page again.</li>
    </ol>
  );
}

/** The card in Settings. */
export default function RecorderCard() {
  const { here } = useRecorder();
  return (
    <Card title="Interview recorder" actions={<StateBadge state={here ? 'on' : 'off'} />}>
      <div className="link-state">
        <p className="link-text">{ABOUT} The recording stays on your computer; only the transcript is saved here.</p>
        {!here && <Install />}
        {!here && <span className="ui-row"><a className="ui-btn ui-btn-secondary" href={RECORDER_FILE} download><Download size={16} aria-hidden="true" /><span>Download the recorder</span></a></span>}
      </div>
    </Card>
  );
}
