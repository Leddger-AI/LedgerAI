import { useAppearance } from '../utils/appearance.js';
import { Card } from '../ui';

const PARTS = [
  { name: 'density', title: 'Density', options: [
    { value: 'comfortable', label: 'Comfortable', note: 'More room around everything.' },
    { value: 'compact', label: 'Compact', note: 'More rows on one screen. Text keeps its size.' },
  ] },
  { name: 'motion', title: 'Motion', options: [
    { value: 'device', label: 'Same as device', note: 'Less motion if your device asks for it.' },
    { value: 'less', label: 'Less motion', note: 'Nothing slides or fades.' },
  ] },
];

export default function AppearanceSection() {
  const [choices, change] = useAppearance();
  return (
    <>
      {PARTS.map(({ name, title, options }) => (
        <Card key={name}>
          <fieldset className="set-choices">
            <legend>{title}</legend>
            <div>
              {options.map(({ value, label, note }) => (
                <label key={value} className="set-choice">
                  <input type="radio" name={name} value={value} checked={choices[name] === value} onChange={() => change({ [name]: value })} aria-label={label} aria-describedby={`${name}-${value}`} />
                  <strong>{label}</strong><span id={`${name}-${value}`} className="ui-note">{note}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </Card>
      ))}
      <p className="ui-note">Kept in this browser, so each of your devices can look different. Forms and emails keep their own look, as other people see them.</p>
    </>
  );
}
