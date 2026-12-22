/**
 * Switches between a form builder's panels when the screen is too narrow to
 * show them side by side. Hidden on wide screens, where all panels show.
 * The container needs `data-pane={active}`, and each panel `pane-<id>`.
 */
export default function BuilderTabs({ tabs, active, onChange }) {
  return (
    <div className="builder-tabs" role="tablist" aria-label="Form builder">
      {tabs.map(({ id, label }) => (
        <button key={id} type="button" role="tab" aria-selected={active === id} onClick={() => onChange(id)}>
          {label}
        </button>
      ))}
    </div>
  );
}
