export const schedulerVersion = 'ladder-v1';
export const outcomes = Object.freeze(['not-yet', 'with-effort', 'solid', 'revisited-only']);
const solidIntervals = [7, 14, 30, 60, 90];

function parseDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new RangeError('Expected a calendar date in YYYY-MM-DD form.');
  }
  const date = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new RangeError('Invalid calendar date.');
  }
  return date;
}

function addDays(day, interval) {
  const date = parseDay(day);
  date.setUTCDate(date.getUTCDate() + interval);
  const result = date.toISOString().split('T')[0];
  parseDay(result);
  return result;
}

export function enroll(completedOn = null) {
  return {
    schedulerVersion,
    completedOn,
    nextDueOn: completedOn === null ? null : addDays(completedOn, 3),
    intervalDays: completedOn === null ? null : 3,
    solidStreak: 0,
    lastRecallOn: null,
    lastRecallOutcome: null,
    lastRevisitedOn: null,
  };
}

// The caller supplies the effective operating day. This module reads no clock.
export function apply(state, reviewedOn, outcome) {
  parseDay(reviewedOn);
  if (state.schedulerVersion !== schedulerVersion) throw new RangeError('Unsupported scheduler version.');
  if (!outcomes.includes(outcome)) throw new RangeError('Unsupported review outcome.');
  if ([state.completedOn, state.lastRecallOn, state.lastRevisitedOn].some(day => day && reviewedOn < day)) {
    throw new RangeError('Review day precedes recorded activity.');
  }
  if (outcome === 'revisited-only') return { ...state, lastRevisitedOn: reviewedOn };
  if (state.lastRecallOn === reviewedOn) throw new RangeError('Recall already recorded for this day.');

  const solidStreak = outcome === 'solid' ? Math.min(state.solidStreak + 1, solidIntervals.length) : 0;
  const intervalDays = outcome === 'solid' ? solidIntervals[solidStreak - 1] : outcome === 'not-yet' ? 1 : 3;
  return {
    ...state,
    nextDueOn: addDays(reviewedOn, intervalDays),
    intervalDays,
    solidStreak,
    lastRecallOn: reviewedOn,
    lastRecallOutcome: outcome,
  };
}

export const preview = apply;

export function replay(events, { completedOn = null } = {}) {
  return events.reduce((state, event) => apply(state, event.reviewedOn, event.outcome), enroll(completedOn));
}
