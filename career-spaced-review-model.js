import { apply, preview } from './spaced-review-scheduler.js';
import { buildPlan, deferReview } from './spaced-review-planner.js?v=7';

export function previewDayOffset(day, offset) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function createReviewWorkspace(day, storage, liveItems) {
  const key = 'career-spaced-review-v1';
  const items = liveItems;
  let saved = storage?.getItem(key);
  let state = saved ? JSON.parse(saved) : {
    items, plan: buildPlan(items, { day }), activeId: null, receipt: null, undo: null,
  };
  state.history ??= [];
  if (liveItems) {
    const previous = new Map(state.items.map(item => [item.id, item]));
    state.items = liveItems.map(item => ({
      ...item, ...previous.get(item.id), title: item.title, roadmap: item.roadmap, original: item.original, status: item.status,
    }));
    const sourceIds = new Set(liveItems.map(item => item.id));
    for (const item of previous.values()) {
      if (!sourceIds.has(item.id)) state.items.push({ ...item, status: 'paused' });
    }
    const eligible = new Set(state.items.filter(item => item.status === 'active').map(item => item.id));
    if (state.plan.day !== day || (!state.plan.entries.length && !state.activeId)) {
      state.plan = buildPlan(state.items, { day });
      state.undo = null;
      state.receipt = null;
    } else {
      state.plan.entries = state.plan.entries.filter(entry => eligible.has(entry.id));
    }
    if (!eligible.has(state.activeId)) state.activeId = null;
    if (state.undo && !eligible.has(state.undo.item.id)) state.undo = null;
  }
  const historyWith = (kind, item, extra = {}) => [
    ...state.history, { kind, day, itemId: item.id, title: item.title, ...extra },
  ];
  function commit(next) {
    if (storage && storage.getItem(key) !== saved) {
      throw new Error('Review activity changed in another tab.');
    }
    const serialized = JSON.stringify(next);
    storage?.setItem(key, serialized);
    saved = serialized;
    state = next;
  }
  const pending = () => state.plan.entries.find(entry => entry.status === 'pending');
  const find = id => state.items.find(item => item.id === id);
  return {
    get snapshot() { return JSON.stringify(state); },
    get next() { return find(pending()?.id); },
    get active() { return find(state.activeId); },
    get plan() { return state.plan; },
    get receipt() { return state.receipt; },
    get canUndo() { return Boolean(state.undo); },
    get returning() {
      return state.items.some(item => item.status === 'active' && item.nextDueOn
        && item.nextDueOn <= previewDayOffset(day, -14)
        && (!item.deferredUntilOn || item.deferredUntilOn <= day));
    },
    chooseOne() {
      const entries = state.plan.entries;
      if (state.plan.capacity === 1 || entries.some(entry => entry.status === 'done' || entry.status === 'revisited')) return;
      const keep = state.activeId || pending()?.id;
      if (!keep) return;
      const plan = { ...state.plan, capacity:1, entries:entries.filter(entry => entry.id === keep) };
      commit({ ...state, plan, undo:null });
    },
    get tracker() {
      const active = state.items.filter(item => item.status === 'active');
      const entries = state.plan.entries;
      const inPlan = new Set(entries.map(entry => entry.id));
      const ready = active.filter(item => (!item.nextDueOn || item.nextDueOn <= day)
        && (!item.deferredUntilOn || item.deferredUntilOn <= day)
        && item.lastRecallOn !== day && item.lastRevisitedOn !== day);
      return {
        tracked: active.length,
        due: ready.length,
        outside: ready.filter(item => !inPlan.has(item.id)).length,
        reviewed: entries.filter(entry => entry.status === 'done' || entry.status === 'revisited').length,
        remaining: entries.filter(entry => entry.status === 'pending').length,
        deferred: entries.filter(entry => entry.status === 'deferred').length,
        planned: entries.length,
      };
    },
    get library() {
      return state.items.filter(item => item.status === 'active').map(item => ({ ...item }));
    },
    get history() {
      return state.history.map(event => ({ ...event })).reverse();
    },
    get schedule() {
      const activeItems = state.items.filter(item => item.status === 'active');
      const dueOn = date => activeItems.filter(item => item.nextDueOn === date).map(item => ({ ...item }));
      return {
        deferred: activeItems.filter(item => item.deferredUntilOn > day)
          .sort((a,b) => a.deferredUntilOn.localeCompare(b.deferredUntilOn)).map(item => ({ ...item })),
        overdue: activeItems.filter(item => item.nextDueOn && item.nextDueOn < day).map(item => ({ ...item })),
        later: activeItems.filter(item => item.nextDueOn && item.nextDueOn >= previewDayOffset(day, 7)).map(item => ({ ...item })),
        days: Array.from({ length: 7 }, (_, index) => {
          const date = previewDayOffset(day, index);
          return { date, items: dueOn(date) };
        }),
      };
    },
    start() {
      const active = this.active ?? this.next;
      if (active) commit({ ...state, activeId: active.id });
      return active;
    },
    defer(untilOn) {
      if (!this.active) throw new Error('Start a review before deferring.');
      const { item, plan } = deferReview(this.active, state.plan, untilOn);
      commit({ ...state, items: state.items.map(current => current.id === item.id ? item : current),
        plan, activeId: null, receipt: null, undo: null,
        history: historyWith('deferred', item, { dueOn: item.nextDueOn, untilOn }) });
    },
    estimate(outcome) {
      return this.active ? preview(this.active, day, outcome).nextDueOn : null;
    },
    save(outcome) {
      const active = this.active;
      if (!active) throw new Error('Start a review before saving.');
      const next = apply(active, day, outcome);
      delete next.deferredUntilOn;
      const plan = { ...state.plan, entries: state.plan.entries.map(entry => entry.id === active.id
        ? { ...entry, status: outcome === 'revisited-only' ? 'revisited' : 'done' } : entry) };
      commit({ ...state, items: state.items.map(item => item.id === active.id ? next : item), plan,
        activeId: null, receipt: { outcome, nextDueOn: next.nextDueOn },
        undo: { item: active, plan: state.plan },
        history: historyWith('review', active, { outcome, dueOn: next.nextDueOn }) });
      return next;
    },
    undo() {
      if (!state.undo || state.activeId) throw new Error('No review can be undone at this point.');
      const { item, plan } = state.undo;
      commit({ ...state, items: state.items.map(current => current.id === item.id ? item : current),
        plan, activeId: item.id, receipt: null, undo: null,
        history: historyWith('undone', item, { dueOn: item.nextDueOn, untilOn:item.deferredUntilOn }) });
      return item;
    },
  };
}
