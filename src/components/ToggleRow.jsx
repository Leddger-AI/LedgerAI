/** An on/off setting in the form builders. When on, it can show more settings. */
export default function ToggleRow({ label, icon, active, onClick, children }) {
  const open = active && children;
  return (
    <div className={`tb-toggle-row ${active ? 'active' : ''} ${open ? 'open' : ''}`}>
      <button type="button" role="switch" aria-checked={!!active} className="plain-button tb-toggle-button" onClick={onClick}>
        <span className="tb-toggle-label">
          {icon}
          {label}
        </span>
        <span className={`tb-switch ${active ? 'on' : ''}`}>
          <span className="tb-switch-thumb" />
        </span>
      </button>
      {open && <div className="tb-toggle-more">{children}</div>}
    </div>
  );
}
