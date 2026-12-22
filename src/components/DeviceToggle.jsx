import { Monitor, Smartphone, Tablet } from 'lucide-react';

const DEVICES = [
  { id: 'desktop', label: 'Laptop preview', icon: Monitor },
  { id: 'tablet', label: 'Tablet preview', icon: Tablet },
  { id: 'mobile', label: 'Phone preview', icon: Smartphone },
];

/** Picks the screen size a form is previewed at. */
export default function DeviceToggle({ value, onChange }) {
  return (
    <div className="device-toggle-container">
      {DEVICES.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          className={`plain-button device-toggle-btn ${value === id ? 'active' : ''}`}
          aria-label={label}
          aria-pressed={value === id}
          title={label}
          onClick={() => onChange(id)}
        >
          <Icon size={16} />
        </button>
      ))}
    </div>
  );
}
