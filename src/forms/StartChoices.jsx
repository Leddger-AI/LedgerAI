import { Link } from 'react-router-dom';
import { TEMPLATES } from './formModel.js';
import './forms.css';

/** The starting templates. Nothing is saved until the first change. */
export default function StartChoices() {
  return (
    <div className="fb-starts">
      {TEMPLATES.map((t) => (
        <Link key={t.id} className="fb-start" to={`/dashboard/forms/builder?start=${t.id}`}>
          <strong>{t.name}</strong>
          <span>{t.text}</span>
        </Link>
      ))}
    </div>
  );
}
