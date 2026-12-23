import ExcelCampaignGrid from './ExcelCampaignGrid.jsx';
import { PageHeader } from './ui';

export default function BulkCampaignView() {
  return (
    <div className="bulk-campaign-container">
      <PageHeader title="Bulk campaign" description="Import a spreadsheet of people, or build one here, and send them an email campaign." />

      <div className="glass-panel" style={{ padding: '24px' }}>
        <ExcelCampaignGrid />
      </div>
    </div>
  );
}
