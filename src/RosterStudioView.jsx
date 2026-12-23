import LedgerSpreadsheet from './LedgerSpreadsheet.jsx';
import './RosterStudioView.css';
import { PageHeader } from './ui';

export default function RosterStudioView() {
  return (
    <div className="roster-studio-container">
      <PageHeader title="Roster Studio" description="A spreadsheet to build or import your list of people before you email them." />

      <LedgerSpreadsheet />
    </div>
  );
}
