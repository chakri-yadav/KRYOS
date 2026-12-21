const lanes = ['urgent', 'waiting', 'first'];
const dayNumber = day => Date.parse(day + 'T00:00:00Z') / 86400000;
const compareId = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
const oldest = (a, b) => a.waitingSince.localeCompare(b.waitingSince) || compareId(a, b);

function checkDay(day) {
  const value = new Date(day + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(+value) || value.toISOString().slice(0, 10) !== day) {
    throw new RangeError('Expected a valid operating day.');
  }
}

// Each active item has a stable id and enrolledOn, plus its scheduler state.
export function buildPlan(items, { day, capacity = 3, savedPlan = null }) {
  checkDay(day);
  if (![1, 3, 5].includes(capacity)) throw new RangeError('Capacity must be 1, 3, or 5.');
  if (savedPlan?.day === day) return savedPlan;

  const eligible = new Map();
  for (const item of items) {
    if (item.status !== 'active' || item.deferredUntilOn > day) continue;
    if (item.lastRecallOn === day || item.lastRevisitedOn === day) continue;
    if (item.nextDueOn && item.nextDueOn > day) continue;
    const waitingSince = item.nextDueOn ?? item.enrolledOn;
    checkDay(waitingSince);
    if (waitingSince > day) continue;
    eligible.set(item.id, {
      id: item.id,
      waitingSince,
      dueToday: item.nextDueOn === day,
      first: !item.lastRecallOn,
      unscheduled: !item.nextDueOn,
      urgency: item.nextDueOn ? (dayNumber(day) - dayNumber(item.nextDueOn)) / Math.max(item.intervalDays ?? 1, 1) : 0,
    });
  }

  const waiting = [...eligible.values()].sort(oldest);
  const urgent = [...waiting].sort((a, b) => b.urgency - a.urgency || oldest(a, b));
  const queues = {
    urgent: urgent.filter(item => !item.first),
    waiting: waiting.filter(item => !item.first),
    first: waiting.filter(item => item.first).sort((a, b) => Number(b.unscheduled) - Number(a.unscheduled) || oldest(a,b)),
  };
  const rotation = ((dayNumber(day) % lanes.length) + lanes.length) % lanes.length;
  const returning = waiting.some(item => dayNumber(day) - dayNumber(item.waitingSince) >= 14);
  const order = capacity === 1 ? [lanes[rotation]] : returning ? ['urgent','first','waiting'] : lanes;
  const selected = new Set();
  const entries = [];
  function pick(queue, reason) {
    const item = queue.find(candidate => !selected.has(candidate.id));
    if (!item) return;
    selected.add(item.id);
    entries.push({ id: item.id, reason, status: 'pending' });
  }
  if (returning && capacity >= 3) pick(waiting.filter(item => item.dueToday), 'due-today');
  for (const lane of order) {
    if (entries.length >= capacity) break;
    pick(queues[lane], lane);
  }
  while (entries.length < Math.min(capacity, eligible.size)) pick(urgent, 'available');
  return { version: 1, day, capacity, entries };
}

export function deferReview(item, plan, untilOn) {
  checkDay(untilOn);
  if (untilOn <= plan.day) throw new RangeError('Deferral must be after the plan day.');
  return {
    item: { ...item, deferredUntilOn: untilOn },
    plan: {
      ...plan,
      entries: plan.entries.map(entry => entry.id === item.id && entry.status === 'pending'
        ? { ...entry, status: 'deferred' }
        : entry),
    },
  };
}
