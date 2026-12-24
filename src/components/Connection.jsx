import { Badge } from '../ui';

const STATES = {
  checking: ['plain', 'Checking'], unknown: ['warn', 'Not checked'], off: ['plain', 'Not connected'],
  unavailable: ['plain', 'Not set up'], problem: ['bad', 'Needs attention'], on: ['good', 'Connected'],
};
/** The one word for a connection. The sentence beside it says the rest. */
export function StateBadge({ state }) {
  const [tone, text] = STATES[state];
  return <Badge tone={tone}>{text}</Badge>;
}
