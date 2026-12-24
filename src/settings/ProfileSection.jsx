import { useEffect, useRef, useState } from 'react';
import { ImagePlus, User } from 'lucide-react';
import { api } from '../utils/api.js';
import { Button, Card, EmptyState, Field, Skeleton, toast } from '../ui';
import { useApi } from '../utils/useApi.js';
import { saveAtOnce } from './saveAtOnce.js';

const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_MB = 5;

// A new photo can take a moment to appear at its address. Showing it earlier
// would leave a broken picture in the menu.
const ready = (src) => new Promise((resolve) => {
  const image = new Image();
  const timer = setTimeout(resolve, 8000);
  image.onload = image.onerror = () => { clearTimeout(timer); resolve(); };
  image.src = src;
});

function Photo({ url, onChange }) {
  const [busy, setBusy] = useState(null);
  const picker = useRef(null);
  const run = async (kind, work) => {
    setBusy(kind);
    try { await work(); } catch (error) { toast(error.message, { tone: 'bad' }); } finally { setBusy(null); }
  };
  const pick = (e) => {
    const [file] = e.target.files;
    e.target.value = '';
    if (!file) return;
    if (!TYPES.includes(file.type)) { toast('Choose a JPEG, PNG, WebP or GIF picture.', { tone: 'bad' }); return; }
    if (file.size > MAX_MB * 1024 * 1024) { toast(`This picture is larger than ${MAX_MB} MB. Choose a smaller one.`, { tone: 'bad' }); return; }
    run('upload', async () => {
      const body = new FormData();
      body.append('file', file);
      const { secure_url: src } = await api('/cloudinary/avatar', { method: 'POST', body });
      await ready(src);
      onChange(src);
      toast('Your photo was changed.');
    });
  };
  const remove = () => run('remove', async () => {
    await api('/cloudinary/avatar', { method: 'DELETE' });
    onChange('');
    toast('Your photo was removed.');
  });
  return (
    <Card title="Photo">
      <div className="set-photo-row">
        {url ? <img className="set-photo" src={url} alt="Your photo" referrerPolicy="no-referrer" /> : <span className="set-photo"><User size={28} aria-hidden="true" /></span>}
        <div>
          <p className="ui-note">Shown beside your name in the menu. JPEG, PNG, WebP or GIF, up to {MAX_MB} MB.</p>
          <span className="ui-row">
            <Button icon={ImagePlus} busy={busy === 'upload'} disabled={busy === 'remove'} onClick={() => picker.current.click()}>{url ? 'Change photo' : 'Add a photo'}</Button>
            {url && <Button kind="quiet" busy={busy === 'remove'} disabled={busy === 'upload'} onClick={remove}>Remove photo</Button>}
          </span>
        </div>
        <input ref={picker} type="file" hidden aria-label="Photo" accept={TYPES.join()} onChange={pick} />
      </div>
    </Card>
  );
}

function Name({ saved, onSaved }) {
  const [name, setName] = useState(saved);
  const last = useRef(saved);
  const show = (value) => { last.current = value; setName(value); onSaved(value); };
  const save = () => {
    const to = name.trim().replace(/\s+/g, ' ');
    if (to === last.current) { setName(to); return; }
    saveAtOnce({
      from: last.current, to, show,
      send: (value) => api('/user/profile', { method: 'PUT', body: { display_name: value } }),
      text: (value) => (value ? `Your name is now ${value}.` : 'Your name was removed.'),
    });
  };
  return (
    <Field
      className="set-field" label="Name" autoComplete="name" maxLength={80} value={name}
      hint="Shown in the menu. Saved when you leave this field."
      onChange={(e) => setName(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }}
    />
  );
}

export default function ProfileSection({ user, onAvatarChange, onNameChange }) {
  const { data, failed, reload } = useApi('/user/profile');
  const [url, setUrl] = useState(null);
  const told = useRef(false);
  useEffect(() => {
    if (!data || told.current) return;
    told.current = true;
    setUrl(data.avatar_url || '');
  }, [data]);
  if (failed && !data) return <EmptyState tone="bad" title="Your profile could not be loaded" action={<Button onClick={reload}>Try again</Button>}>{failed}</EmptyState>;
  if (!data || url === null) return <Skeleton label="Loading your profile" lines={6} />;
  return (
    <>
      <Photo url={url} onChange={(next) => { setUrl(next); onAvatarChange(next); }} />
      <Card title="About you" className="set-card">
        <Name saved={data.display_name || user?.displayName || ''} onSaved={onNameChange} />
        <div className="set-row">
          <div><strong>{data.email}</strong><p className="ui-note">Your sign-in address. Codes for deleting data go here.</p></div>
          <Button to="/dashboard/settings/security">Sign-in and password</Button>
        </div>
      </Card>
    </>
  );
}
