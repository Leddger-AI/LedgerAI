import './ui.css';

/** `icon`: the logo of the service the card is about. */
export function Card({ title, icon: Icon, actions, children, className = '' }) {
  return (
    <section className={`ui-card ${className}`.trim()}>
      {(title || actions) && (
        <div className="ui-card-head">
          {title && <h2 className={Icon ? 'ui-card-title ui-named' : 'ui-card-title'}>{Icon && <Icon size={24} />}{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

/** The top of every page: its one h1, a sentence, and the main action. */
export function PageHeader({ title, description, actions, titleRef }) {
  return (
    <header className="ui-page-head">
      <div>
        <h1 className="ui-page-title" ref={titleRef} tabIndex={titleRef ? -1 : undefined}>{title}</h1>
        {description && <div className="ui-page-text">{description}</div>}
      </div>
      {actions && <div className="ui-row">{actions}</div>}
    </header>
  );
}

/** One number with its name. */
export function Stat({ label, value, note }) {
  return (
    <div className="ui-stat">
      <span className="ui-stat-label">{label}</span>
      <strong className="ui-stat-value">{value}</strong>
      {note && <span className="ui-note">{note}</span>}
    </div>
  );
}

/** tone: plain, good, warn, bad. The words carry the meaning, not the colour. */
export function Badge({ tone = 'plain', children }) {
  return <span className={`ui-badge ui-badge-${tone}`}>{children}</span>;
}

/** Says what is going on and offers the next step. level 1 when it is the whole page. */
export function EmptyState({ icon: Icon, title, children, action, tone, level = 2 }) {
  const Title = `h${level}`;
  return (
    <div className="ui-empty" role={tone === 'bad' ? 'alert' : undefined}>
      {Icon && <Icon size={28} aria-hidden="true" className={tone === 'bad' ? 'ui-empty-bad' : undefined} />}
      <Title className="ui-card-title">{title}</Title>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

/** Grey lines in place of content. `label` is what screen readers hear. */
export function Skeleton({ label, lines = 4 }) {
  return (
    <div className="ui-skeleton" role="status">
      <span className="ui-hidden">{label}</span>
      {Array.from({ length: lines }, (_, i) => <span key={i} className="ui-skeleton-line" />)}
    </div>
  );
}
