import { Compass } from 'lucide-react';
import { Button, EmptyState } from '../ui';
import { CODE } from './pageCode.js';

/** The content of one dashboard page. `page` is an entry of pageList.js, or undefined. */
export default function DashboardPage({ page, session, data }) {
  const code = CODE[page?.id];
  if (!code) {
    return (
      <EmptyState
        icon={Compass}
        level={1}
        title="Page not found"
        action={<Button kind="primary" to="/dashboard">Return to Today</Button>}
      >
        This page doesn&apos;t exist. Use the menu or search to find what you need.
      </EmptyState>
    );
  }
  const { key, ...props } = code.props({ session, data });
  return <code.Part key={key} {...props} />;
}
