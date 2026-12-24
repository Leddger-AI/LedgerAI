const FULL = 125; // the bar ends at 125%, so going over is visible

/** How much of a time budget is used, with marks at 80% and 100%. Say the number beside it. */
export default function BudgetBar({ pct, tone }) {
  return <div className={`time-limit time-limit-${tone}`} aria-hidden="true"><span style={{ width: `${(Math.min(FULL, pct) / FULL) * 100}%` }} /></div>;
}
