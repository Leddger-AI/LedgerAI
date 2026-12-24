// The look of a form: its stored styles as CSS values.
export const ACCENTS = [['Ink', '#141414'], ['Teal', '#0B7468'], ['Red', '#C2410C'], ['Blue', '#2563EB'], ['Violet', '#7C3AED'], ['Pink', '#BE185D']];

// Only letters that every visitor has, or that we send along.
export const FONTS = [
  { value: 'Inter', label: 'Inter' },
  { value: 'Outfit', label: 'Outfit' },
  { value: 'Georgia', label: 'Georgia' },
  { value: 'monospace', label: 'Typewriter' },
];
const STACKS = { Inter: 'var(--font-body)', Outfit: 'var(--font-display)', Georgia: 'Georgia, serif', monospace: 'var(--font-mono)' };
const stackOf = (family) => STACKS[family] || `${family}, var(--font-body)`;

/** Any CSS colour as #rrggbb, also a name from our own tokens. Undefined when it is none. */
export function toHex(color) {
  if (!color) return undefined;
  const token = /^var\((--[\w-]+)\)$/.exec(color.trim());
  const value = token ? getComputedStyle(document.documentElement).getPropertyValue(token[1]).trim() : color.trim();
  if (!CSS.supports('color', value)) return undefined;
  const pen = document.createElement('canvas').getContext('2d');
  pen.fillStyle = value;
  return pen.fillStyle.startsWith('#') ? pen.fillStyle : undefined;
}

const light = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** WCAG contrast of two #rrggbb colours, from 1 to 21. */
export const contrast = (a, b) => {
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

/** Stored styles as custom properties for .form-page. What is not set keeps our own look. */
export function lookOf(styles = {}) {
  const { colors = {}, fonts = {}, spacing = {}, border = {} } = styles;
  const accent = toHex(colors.accent);
  return Object.fromEntries(Object.entries({
    '--form-accent': colors.accent,
    '--form-on-accent': accent && (contrast(accent, toHex('var(--white)')) >= 4.5 ? 'var(--white)' : 'var(--ink)'),
    '--form-bg': colors.background,
    '--form-text': colors.text,
    '--form-error': colors.error,
    '--form-font': fonts.family && stackOf(fonts.family),
    '--form-gap': spacing.fieldGap,
    '--form-radius': border.radius,
  }).filter(([, value]) => value));
}

/** An owner's own CSS, without anything that leaves a <style> tag or loads another sheet. */
export const safeCss = (css) => (typeof css === 'string' ? css.replace(/<[^>]*>/g, '').replace(/@import[^;]+;/gi, '').slice(0, 20000) : '');
