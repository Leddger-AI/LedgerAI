// Totals for the dashboard pages. LedgerAI tracks meeting time in person-hours,
// never money. Every number comes from the person's own meetings; with no
// meetings the values are zero or empty, so pages show their empty state.
const round1 = (n) => Math.round(n * 10) / 10;

export function summarize(meetings) {
  const totalHours = round1(meetings.reduce((acc, m) => acc + (Number(m.hours) || 0), 0));
  const accuracy = meetings.length > 0
    ? Math.round(meetings.reduce((acc, m) => acc + m.confidence, 0) / meetings.length)
    : null;
  const anomalies = meetings.filter(m => m.status === 'needs_review' || m.confidence < 60).length;

  const unattributedHours = round1(meetings
    .filter(m => m.project === 'Unattributed' || m.project === 'Unassigned')
    .reduce((acc, m) => acc + (Number(m.hours) || 0), 0));

  // Person-hours grouped by project
  const projectHoursMap = {};
  meetings.forEach(m => {
    const proj = m.project || 'Unattributed';
    projectHoursMap[proj] = (projectHoursMap[proj] || 0) + (Number(m.hours) || 0);
  });
  const hoursByProject = Object.keys(projectHoursMap).map(name => ({
    name,
    hours: round1(projectHoursMap[name]),
    // Unrounded, so shares aren't skewed by small meetings rounding up
    exactHours: projectHoursMap[name]
  }));

  // Real trend: bucket person-hours by start_time. Meetings without a
  // parseable date are skipped; no data yields an empty array.
  const dated = meetings
    .map(m => ({ hours: Number(m.hours) || 0, t: m.start_time ? new Date(m.start_time).getTime() : NaN }))
    .filter(d => !Number.isNaN(d.t));
  const sumHours = (list) => round1(list.reduce((a, d) => a + d.hours, 0));
  let hoursOverTime = [];
  if (dated.length > 0) {
    const nowD = new Date();
    const monthStart = new Date(nowD.getFullYear(), nowD.getMonth(), 1).getTime();
    const monthEnd = new Date(nowD.getFullYear(), nowD.getMonth() + 1, 0, 23, 59, 59).getTime();
    const inMonth = dated.filter(d => d.t >= monthStart && d.t <= monthEnd);
    hoursOverTime = [0, 1, 2, 3, 4].map(w => {
      const from = monthStart + w * 7 * 86400000;
      const to = Math.min(from + 7 * 86400000 - 1, monthEnd);
      if (from > monthEnd) return null;
      return { date: `Wk ${w + 1}`, hours: sumHours(inMonth.filter(d => d.t >= from && d.t <= to)) };
    }).filter(Boolean);
  }

  return {
    totalHours,
    accuracy,
    anomalies,
    unattributedHours,
    hoursOverTime,
    hoursByProject
  };
}

/** Each project's share of all meeting time, largest first. */
export function shareByProject(hoursByProject) {
  const total = hoursByProject.reduce((acc, curr) => acc + curr.exactHours, 0);
  return hoursByProject.map((item, idx) => ({
    ...item,
    percentage: Math.round((item.exactHours / (total || 1)) * 100),
    colorClass: idx % 2 === 0 ? 'cyan' : 'purple'
  })).sort((a, b) => b.hours - a.hours);
}
