// The logos of the services LedgerAI works with, in their own colours (public/brands). The name
// always stands beside them, so screen readers skip the picture. They fit wherever
// a lucide icon fits: <Button icon={GoogleMeet}>, <Card icon={GoogleDrive}>.
const brand = (name) => function Brand({ size = 18, className = '' }) {
  return <img src={`/brands/${name}.svg`} alt="" width={size} height={size} className={`ui-brand ${className}`.trim()} />;
};

export const Chrome = brand('chrome');
export const Edge = brand('edge');
export const Gemini = brand('gemini');
export const GitHub = brand('github');
export const Gmail = brand('gmail');
export const Google = brand('google');
export const GoogleCalendar = brand('google-calendar');
export const GoogleDrive = brand('google-drive');
export const GoogleMeet = brand('google-meet');
