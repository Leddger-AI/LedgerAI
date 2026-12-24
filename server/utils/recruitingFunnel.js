// How far candidates came. Every change of a status is in the audit log, so
// somebody who was rejected after an interview still counts for that step.
const STEPS = ['new', 'screening', 'interview', 'offer', 'hired'];
const CLOSED = ['rejected', 'withdrawn'];
const STATUSES = [...STEPS, ...CLOSED, 'needs_contact_review'];
const DAY = 86_400_000;

/**
 * candidates: [{ id, status, created_at, updated_at }]
 * moves: [{ entityId, meta: { status }, createdAt }], oldest first
 * Per step: reached = here + left + reached of the next step. Skipped steps count as reached.
 */
function recruitingFunnel(candidates, moves) {
  const movesOf = new Map();
  for (const move of moves) movesOf.set(move.entityId, [...(movesOf.get(move.entityId) || []), move]);

  const steps = STEPS.map((id) => ({ id, reached: 0, here: 0, left: 0 }));
  const days = [];
  let withoutHistory = 0;
  for (const candidate of candidates) {
    const own = movesOf.get(String(candidate.id)) || [];
    const closed = CLOSED.includes(candidate.status);
    // Somebody moved back by hand counts where they are now.
    const lastOpen = closed ? own.findLast((m) => STEPS.includes(m.meta?.status))?.meta.status : candidate.status;
    const at = Math.max(0, STEPS.indexOf(lastOpen));
    if (closed && !own.length) withoutHistory += 1;
    for (let i = 0; i <= at; i += 1) steps[i].reached += 1;
    steps[at][closed ? 'left' : 'here'] += 1;
    if (candidate.status === 'hired') {
      // Somebody who was already hired when they were added says nothing about the time it took.
      const hiredAt = own.findLast((m) => m.meta?.status === 'hired')?.createdAt || candidate.updated_at;
      if (own.length || new Date(hiredAt) > new Date(candidate.created_at)) days.push(Math.max(0, new Date(hiredAt) - new Date(candidate.created_at)) / DAY);
    }
  }
  return {
    total: candidates.length,
    steps,
    rejected: candidates.filter((c) => c.status === 'rejected').length,
    withdrawn: candidates.filter((c) => c.status === 'withdrawn').length,
    daysToHire: days.length ? Math.round((days.reduce((a, b) => a + b, 0) / days.length) * 10) / 10 : null,
    withoutHistory,
  };
}

module.exports = { recruitingFunnel, STATUSES };
