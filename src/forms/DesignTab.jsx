import { Field, Select } from '../ui';
import { ACCENTS, FONTS, contrast, toHex } from './formLook.js';

const size = (value, usual) => { const n = parseInt(value, 10); return Number.isNaN(n) ? usual : n; };

/** Colours, letters and spacing of a form. Changes show at once in the form beside it. */
export default function DesignTab({ styles, setStyles }) {
  const { colors = {}, fonts = {}, border = {}, spacing = {} } = styles;
  const set = (part, values) => setStyles((s) => ({ ...s, [part]: { ...s[part], ...values } }));
  const accent = toHex(colors.accent) || toHex('var(--ink)');
  const background = toHex(colors.background) || toHex('var(--surface)');
  const text = toHex(colors.text) || toHex('var(--ink)');
  const readable = contrast(text, background);
  const [radius, gap] = [size(border.radius, 8), size(spacing.fieldGap, 24)];
  const setAccent = (color) => set('colors', { accent: color, buttonBackground: color });
  const font = fonts.family || 'Inter';
  // A form can carry a font from before that not every visitor has.
  const letters = FONTS.some((f) => f.value === font) ? FONTS : [...FONTS, { value: font, label: `${font} (only where it is installed)` }];
  return (
    <div className="ui-stack">
      <fieldset className="fb-swatches">
        <legend className="ui-label">Main colour</legend>
        {ACCENTS.map(([name, hex]) => (
          <label key={hex} className="fb-swatch" style={{ background: hex }} title={name}>
            <input type="radio" name="accent" aria-label={name} checked={accent === hex.toLowerCase()} onChange={() => setAccent(hex)} />
          </label>
        ))}
      </fieldset>
      <div className="fb-pair">
        <Field label="Other main colour" type="color" value={accent} onChange={(e) => setAccent(e.target.value)} />
        <Field label="Background" type="color" value={background} onChange={(e) => set('colors', { background: e.target.value })} />
        <Field label="Text" type="color" value={text} onChange={(e) => set('colors', { text: e.target.value })} />
      </div>
      {readable < 4.5 && <p className="ui-note ui-note-bad" role="status">This text is hard to read on this background: contrast {readable.toFixed(1)} to 1. It should be at least 4.5.</p>}
      <Select label="Letters" options={letters} value={font} onChange={(e) => set('fonts', { family: e.target.value })} />
      <Field label={`Round corners: ${radius} px`} type="range" min="0" max="24" value={radius} onChange={(e) => set('border', { radius: `${e.target.value}px` })} />
      <Field label={`Space between questions: ${gap} px`} type="range" min="8" max="48" value={gap} onChange={(e) => set('spacing', { fieldGap: `${e.target.value}px` })} />
      <details open={Boolean(styles.customCSS)}>
        <summary>Your own CSS</summary>
        <Field
          label="CSS" hideLabel multiline className="fb-code" spellCheck={false} placeholder=".form-input { border-width: 2px; }"
          hint="For people who know CSS. It applies to the published form too." value={styles.customCSS || ''} onChange={(e) => setStyles((s) => ({ ...s, customCSS: e.target.value }))}
        />
      </details>
    </div>
  );
}
