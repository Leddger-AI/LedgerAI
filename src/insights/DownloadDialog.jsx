import { useState } from 'react';
import { Button, Dialog, GoogleDrive, Select, toast } from '../ui';
import { api, download } from '../utils/api.js';

const FORMATS = [{ value: 'csv', label: 'CSV' }, { value: 'pdf', label: 'PDF' }, { value: 'json', label: 'JSON' }, { value: 'drive', label: 'Google Drive, as a spreadsheet' }];

/** Form analytics as a file. `form` is one form, or nothing for all of them. */
export default function DownloadDialog({ form, onClose }) {
  const [format, setFormat] = useState('csv');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null);
  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      if (format === 'drive') {
        setSaved(await api(form ? `/analytics/templates/${form.draftId}/export/drive` : '/analytics/export/overview/drive', { method: 'POST', body: { format: 'csv', convertToSheet: true } }));
        setBusy(false);
        return;
      }
      const name = `ledgerai-${form ? 'answers' : 'forms'}-${new Date().toISOString().slice(0, 10)}.${format}`;
      await download(`/analytics/export/${form ? `templates/${form.draftId}` : 'overview'}?format=${format}`, name);
      toast(`Saved as ${name}.`);
      onClose();
    } catch (e) { setError(/not connected/i.test(e.message) ? 'Google Drive is not connected. Connect it under Settings, Integrations.' : e.message); setBusy(false); }
  };
  if (saved) {
    return (
      <Dialog title="Saved to Google Drive" onClose={onClose} actions={<><Button onClick={onClose}>Close</Button>{saved.webViewLink && <Button kind="primary" icon={GoogleDrive} href={saved.webViewLink}>Open in Google Drive</Button>}</>}>
        <p>The file is called <strong>{saved.name}</strong>.</p>
      </Dialog>
    );
  }
  return (
    <Dialog
      title={form ? `Download the answers to “${form.title}”` : 'Download the numbers of all forms'} onClose={onClose} busy={busy} error={error}
      actions={<><Button onClick={onClose} disabled={busy}>Cancel</Button><Button kind="primary" busy={busy} onClick={go}>{format === 'drive' ? 'Save' : 'Download'}</Button></>}
    >
      <Select label="File type" value={format} onChange={(e) => setFormat(e.target.value)} options={FORMATS} data-autofocus />
    </Dialog>
  );
}
