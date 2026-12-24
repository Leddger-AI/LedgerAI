import ProfileSection from './settings/ProfileSection.jsx';
import DepartmentsSection from './settings/DepartmentsSection.jsx';
import EmailSection from './settings/EmailSection.jsx';
import AISection from './settings/AISection.jsx';
import IntegrationsSection from './settings/IntegrationsSection.jsx';
import AppearanceSection from './settings/AppearanceSection.jsx';
import SecuritySection from './settings/SecuritySection.jsx';
import { PageHeader } from './ui';
import './settings/settings.css';

const SECTIONS = {
  profile: ['Profile', 'Who you are in LedgerAI.', ProfileSection],
  departments: ['Departments', 'The departments you choose from. Changes save at once.', DepartmentsSection],
  email: ['Email accounts', 'The addresses your emails are sent from.', EmailSection],
  ai: ['AI settings', 'How suggestions are made, and when you are asked.', AISection],
  integrations: ['Integrations', 'What LedgerAI is connected to, and when it last worked.', IntegrationsSection],
  appearance: ['Appearance', 'How LedgerAI looks on this device. Changes show at once.', AppearanceSection],
  security: ['Security', 'How you sign in, and what happens to your data.', SecuritySection],
};

/** One layout for every settings page: a heading, what the page is for, and cards. */
export default function SettingsView({ section, ...props }) {
  const [title, description, Section] = SECTIONS[section];
  return (
    <div className="ui-stack set">
      <PageHeader title={title} description={description} />
      <Section {...props} />
    </div>
  );
}
