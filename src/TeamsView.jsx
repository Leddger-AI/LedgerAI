import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Pencil, Plus, RefreshCw, Trash2, UserPlus } from 'lucide-react';
import Modal, { CloseButton } from './components/Modal.jsx';
import { api } from './utils/api.js';
import { confirmAction, showError, showSuccess } from './utils/feedback.js';
import { duration, money, spentThisMonth } from './utils/meetings.js';
import './pages/HomePages.css';

const MOST_SUGGESTED = 8;

function MemberForm({ member, departments, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: member.name || '', email: member.email || '', role: member.role || '', dept: member.dept || '', hourlyRate: member.hourly_rate ?? '',
  });
  const [saving, setSaving] = useState(false);
  const field = (name) => ({ value: form[name], onChange: (event) => setForm({ ...form, [name]: event.target.value }) });
  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      await api(member.id ? `/team/${member.id}` : '/team', { method: member.id ? 'PUT' : 'POST', body: form });
      showSuccess(`${form.name} saved.`);
      onSaved();
    } catch (error) {
      showError(error.message);
      setSaving(false);
    }
  };
  return (
    <Modal label={member.id ? `Edit ${member.name}` : 'Add team member'} onClose={onClose}>
      <form className="glass-panel modal-content cost-form" onSubmit={save}>
        <div className="modal-header">
          <h3 className="modal-title">{member.id ? 'Edit team member' : 'Add team member'}</h3>
          <CloseButton className="modal-close-btn" onClick={onClose} />
        </div>
        <label>Name<input className="home-input" required maxLength={200} data-autofocus {...field('name')} /></label>
        <label>Email
          <input className="home-input" type="email" {...field('email')} />
          <span className="cost-hint">The address in calendar invitations. It matches this person to their meetings.</span>
        </label>
        <div className="cost-form-row">
          <label>Role<input className="home-input" maxLength={200} {...field('role')} /></label>
          <label>Department<input className="home-input" maxLength={200} list="team-departments" {...field('dept')} /></label>
          <label>Rate per hour ($)<input className="home-input" type="number" min="0" step="0.01" placeholder="Department rate" {...field('hourlyRate')} /></label>
        </div>
        <datalist id="team-departments">{departments.map((name) => <option key={name} value={name} />)}</datalist>
        <div className="modal-footer">
          <button type="button" className="home-btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="home-btn primary" disabled={saving}>{saving && <Loader2 size={14} className="spin" />} Save</button>
        </div>
      </form>
    </Modal>
  );
}

export default function TeamsView({ meetings, onChanged }) {
  const [data, setData] = useState(null);
  const [editing, setEditing] = useState(null);
  const [dept, setDept] = useState('');
  const [rate, setRate] = useState('');
  const [recalculating, setRecalculating] = useState(false);

  const load = useCallback(async () => {
    try {
      const [{ members }, { rates, defaultHourlyRate }, saved] = await Promise.all([api('/team'), api('/rates'), api('/user/departments')]);
      setData({ members, rates, defaultHourlyRate, departments: [...new Set([...saved.departments, ...rates.map((item) => item.dept), ...members.map((item) => item.dept)].filter(Boolean))].sort() });
    } catch (error) {
      setData({ failed: error.message });
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  const changed = () => { load(); onChanged(); };

  // Time in meetings this month, and guests who are not in the team yet.
  const { minutes, guests } = useMemo(() => {
    const time = new Map();
    for (const meeting of spentThisMonth(meetings)) for (const { email } of meeting.attendees) if (email) time.set(email, (time.get(email) || 0) + meeting.minutes);
    const seen = new Map();
    for (const meeting of meetings) for (const { email, name } of meeting.attendees) if (email) seen.set(email, { email, name: seen.get(email)?.name || name, count: (seen.get(email)?.count || 0) + 1 });
    return { minutes: time, guests: [...seen.values()].sort((a, b) => b.count - a.count) };
  }, [meetings]);

  const run = async (action, done) => {
    try { await action(); showSuccess(done); changed(); return true; }
    catch (error) { showError(error.message); return false; }
  };
  const remove = async (member) => {
    if (await confirmAction({ title: `Remove ${member.name}?`, message: 'Past meetings keep their cost. Coming ones will use the default rate for this person.', confirmLabel: 'Remove' })) {
      run(() => api(`/team/${member.id}`, { method: 'DELETE' }), `${member.name} removed.`);
    }
  };
  const addRate = async (event) => {
    event.preventDefault();
    if (await run(() => api('/rates', { method: 'POST', body: { dept, hourlyRate: rate } }), 'Department rate saved.')) { setDept(''); setRate(''); }
  };
  const recalculate = async () => {
    if (!await confirmAction({ title: 'Update past meetings?', message: 'The cost of every past meeting is worked out again with today\'s rates. The old costs cannot be restored.', confirmLabel: 'Update costs' })) return;
    setRecalculating(true);
    try {
      const { changed: count } = await api('/meetings/recalculate', { method: 'POST' });
      showSuccess(count ? `${count} ${count === 1 ? 'meeting has' : 'meetings have'} a new cost.` : 'Every meeting already uses today\'s rates.');
      onChanged();
    } catch (error) { showError(error.message); }
    finally { setRecalculating(false); }
  };

  if (!data) return <div className="home-empty" role="status"><Loader2 size={20} className="spin" /> Loading your team…</div>;
  if (data.failed) return <div className="home-page"><div className="home-head"><h2>Team and rates</h2></div><div className="home-card home-empty"><p>{data.failed}</p><button type="button" className="home-btn" onClick={load}>Try again</button></div></div>;

  const { members, rates, defaultHourlyRate, departments } = data;
  const rateOf = (member) => {
    if (member.hourly_rate !== null && member.hourly_rate !== undefined) return `${money(member.hourly_rate)}/h`;
    const own = rates.find((item) => member.dept && item.dept.toLowerCase() === member.dept.toLowerCase() && item.level === 'default' && item.region === 'default');
    return own ? `${money(own.hourlyRate)}/h (department)` : `${money(defaultHourlyRate)}/h (default)`;
  };
  const known = new Set(members.map((member) => member.email).filter(Boolean));
  const missing = guests.filter((guest) => !known.has(guest.email)).slice(0, MOST_SUGGESTED);

  return (
    <div className="home-page">
      <div className="home-head cost-head">
        <div>
          <h2>Team and rates</h2>
          <p>A meeting costs its length times everyone&apos;s hourly rate. Only you can see these rates.</p>
        </div>
        <button type="button" className="home-btn primary" onClick={() => setEditing({})}><UserPlus size={14} /> Add team member</button>
      </div>

      <section className="home-card" aria-label="Team members">
        <h3>Team members</h3>
        {members.length === 0 ? <p className="home-empty">Nobody added yet. Until then everyone costs {money(defaultHourlyRate)} an hour.</p> : members.map((member) => (
          <div key={member.id} className="home-row">
            <div>
              <div className="home-title">{member.name}</div>
              <div className="home-meta">{[member.role, member.dept, member.email].filter(Boolean).join(' · ')}</div>
              {minutes.has(member.email) && <div className="home-meta">{duration(minutes.get(member.email))} in meetings this month</div>}
            </div>
            <div className="home-actions">
              <span className="home-chip teal">{rateOf(member)}</span>
              <button type="button" className="home-btn" aria-label={`Edit ${member.name}`} onClick={() => setEditing(member)}><Pencil size={14} /></button>
              <button type="button" className="home-btn" aria-label={`Remove ${member.name}`} onClick={() => remove(member)}><Trash2 size={14} /></button>
            </div>
          </div>
        ))}
      </section>

      {missing.length > 0 && (
        <section className="home-card" aria-label="People without a rate">
          <h3>In your meetings, but not in your team</h3>
          <p className="home-meta">They cost {money(defaultHourlyRate)} an hour until you add them.</p>
          {missing.map((guest) => (
            <div key={guest.email} className="home-row">
              <div>
                <div className="home-title" style={{ overflowWrap: 'anywhere' }}>{guest.name || guest.email}</div>
                <div className="home-meta">{guest.name && `${guest.email} · `}{guest.count} {guest.count === 1 ? 'meeting' : 'meetings'}</div>
              </div>
              <div className="home-actions"><button type="button" className="home-btn" aria-label={`Add ${guest.name || guest.email}`} onClick={() => setEditing({ name: guest.name || '', email: guest.email })}><Plus size={14} /> Add</button></div>
            </div>
          ))}
        </section>
      )}

      <section className="home-card" aria-label="Department rates">
        <h3>Department rates</h3>
        <p className="home-meta">Used for people without their own rate. Everyone else costs {money(defaultHourlyRate)} an hour; change that in AI &amp; cost settings.</p>
        {rates.map((item) => (
          <div key={item._id} className="home-row">
            <div className="home-title">{[item.dept, item.level, item.region].filter((part) => part !== 'default').join(' / ')}</div>
            <div className="home-actions">
              <span className="home-chip">{money(item.hourlyRate)}/h</span>
              <button type="button" className="home-btn" aria-label={`Delete the rate for ${item.dept}`} onClick={() => run(() => api(`/rates/${item._id}`, { method: 'DELETE' }), 'Department rate deleted.')}><Trash2 size={14} /></button>
            </div>
          </div>
        ))}
        <form className="home-row" onSubmit={addRate}>
          <input aria-label="Department" className="home-input" placeholder="Department" list="rate-departments" required maxLength={200} value={dept} onChange={(event) => setDept(event.target.value)} style={{ flex: '2 1 140px', minWidth: 0 }} />
          <input aria-label="Department rate per hour" className="home-input" type="number" min="0" step="0.01" placeholder="$ per hour" required value={rate} onChange={(event) => setRate(event.target.value)} style={{ flex: '1 1 100px', minWidth: 0 }} />
          <datalist id="rate-departments">{departments.map((name) => <option key={name} value={name} />)}</datalist>
          <button type="submit" className="home-btn"><Plus size={14} /> Save rate</button>
        </form>
      </section>

      <section className="home-card calendar-connection" aria-label="Past meetings">
        <p className="cost-note">New rates apply to coming meetings. Past meetings keep the cost they had, unless you update them.</p>
        <button type="button" className="home-btn" onClick={recalculate} disabled={recalculating}>{recalculating ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />} Update past meetings</button>
      </section>

      {editing && <MemberForm member={editing} departments={departments} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); changed(); }} />}
    </div>
  );
}
