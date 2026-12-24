// How LedgerAI looks on this device. Kept in the browser: a screen at work and
// one at home can differ. index.html puts it on the page.
import { useEffect, useState } from 'react';

const KEY = 'appearance';
export const DEFAULTS = { density: 'comfortable', motion: 'device' };

export function readAppearance() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return { ...DEFAULTS }; }
}

/** [choices, change(part)]. A change shows at once. */
export function useAppearance() {
  const [choices, setChoices] = useState(readAppearance);
  const change = (part) => {
    const next = { ...choices, ...part };
    setChoices(next);
    localStorage.setItem(KEY, JSON.stringify(next));
    window.applyAppearance(window.location.pathname);
  };
  return [choices, change];
}

/** Keeps the look right while the page or another tab changes. */
export function useAppliedAppearance(pathname) {
  useEffect(() => {
    const apply = () => window.applyAppearance(pathname);
    apply();
    window.addEventListener('storage', apply);
    return () => window.removeEventListener('storage', apply);
  }, [pathname]);
}
