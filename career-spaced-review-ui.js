import { enroll } from './spaced-review-scheduler.js';
import { createReviewWorkspace, previewDayOffset } from './career-spaced-review-model.js?v=9';

export function reviewItems(career, day = toDateKey()) {
  const result = [];
  for (const roadmap of career.roadmaps) {
    const leaves = roadmap.modules.flatMap(module => module.topics.flatMap(topic =>
      (topic.checklist || []).map(check => ({ module, topic, check }))));
    const counts = new Map();
    const textKey = check => check.text.trim().toLowerCase();
    for (const { check } of leaves) counts.set(textKey(check), (counts.get(textKey(check)) || 0) + 1);
    for (const { module, topic, check } of leaves) {
      if (!check.done) continue;
      const positional = roadmap.workflowVersion || roadmap.workflowKind || roadmap.sourceText;
      if (positional && counts.get(textKey(check)) !== 1) continue;
      const id = JSON.stringify(positional ? [roadmap.id, textKey(check)] : [roadmap.id, module.id, topic.id, check.id]);
      const events = career.activityLog.filter(event => !event.voidedAt && event.roadmapId === roadmap.id
        && event.topicId === topic.id && event.checkId === check.id && event.checkText === check.text);
      const days = new Set(events.map(event => event.occurredDate || event.date).filter(Boolean));
      const evidence = check.completedDate || (days.size === 1 ? [...days][0] : null);
      let schedule;
      try { schedule = enroll(evidence); } catch { schedule = enroll(); }
      result.push({ ...schedule, id, status:'active', enrolledOn:schedule.completedOn || day,
        title:topic.title, original:check.text, roadmap:roadmap.title });
    }
  }
  return result;
}

function reviewStorage() {
  const scope = careerFlowContextKey('spaced-review');
  return {
    getItem:key => localStorage.getItem(scope + ':' + key),
    setItem:(key,value) => localStorage.setItem(scope + ':' + key,value),
  };
}

function readReviewWorkspace(storage = reviewStorage()) {
  return createReviewWorkspace(toDateKey(), storage, reviewItems(careerState));
}

const reviewKey = 'career-spaced-review-v1';
async function connectReviewCloud() {
  if (location.hostname !== 'chakri-yadav.github.io' || isDemoMode()) return null;
  const session = await refreshSyncAuthState({ silent:true });
  if (!session) return null;
  const client = getSupabaseClient();
  const profile = await ensureSupabaseProfile(session);
  const cache = reviewStorage();
  let revision;
  let current;
  async function pull() {
    const { data, error } = await client.from('kryos_career_review_state')
      .select('revision,payload').eq('profile_id',profile).maybeSingle();
    if (error) throw error;
    revision = data?.revision ?? 0;
    const cached = cache.getItem(reviewKey);
    const remote = data ? JSON.stringify(data.payload) : null;
    if (cached && remote && cached !== remote && !cache.getItem(reviewKey + ':before-cloud')) {
      cache.setItem(reviewKey + ':before-cloud', cached);
    }
    current = remote ?? cached;
    if (revision === 0) {
      const initial = current ?? readReviewWorkspace(cache).snapshot;
      try { await write(initial); }
      catch (failure) {
        if (!failure.message.includes('KRYOS_REVIEW_CONFLICT')) throw failure;
        await pull();
      }
    } else if (current) {
      cache.setItem(reviewKey,current);
    }
  }
  async function write(serialized) {
    const { data, error } = await client.rpc('kryos_write_career_review', {
      p_profile:profile, p_expected_revision:revision, p_payload:JSON.parse(serialized),
    });
    if (error) throw error;
    revision = data;
    current = serialized;
    try { cache.setItem(reviewKey,serialized); } catch { /* Cloud already accepted the change. */ }
  }
  await pull();
  return { pull, write, get snapshot() { return current; } };
}

function updateCareerReviewTracker() {
  const card = document.querySelector('#career-view .career-review-card');
  if (!card) return;
  const summary = card.querySelector('[data-career-review-summary]');
  try {
    const flow = readReviewWorkspace();
    const tracker = flow.tracker;
    const message = flow.active ? 'Your paused review is ready to resume.'
      : tracker.remaining ? 'Next in your plan: ' + flow.next.title
      : tracker.due ? 'More reviews are available in Schedule.'
      : tracker.tracked ? 'Nothing due right now.' : 'Complete a roadmap step to start tracking reviews.';
    if (summary.textContent !== message) summary.textContent = message;
    card.querySelector('[data-open-career-review]').textContent = flow.active ? 'Resume review' : 'Open Spaced Review';
    const metrics = card.querySelector('[data-career-review-metrics]');
    const markup = [['Due now',tracker.due],['Reviewed',tracker.reviewed],['Left in plan',tracker.remaining],['Ready outside plan',tracker.outside]]
      .map(([label,value]) => '<div><strong>' + value + '</strong><span>' + label + '</span></div>').join('');
    if (metrics.innerHTML !== markup) metrics.innerHTML = markup;
  } catch {
    summary.textContent = 'Review progress is temporarily unavailable.';
  }
}

async function openReview(trigger) {
  if (document.querySelector('#career-review-dialog')) return;
  const dialog = document.createElement('dialog');
  dialog.id = 'career-review-dialog';
  dialog.setAttribute('aria-label','Career Spaced Review');
  dialog.innerHTML = '<header class="review-toolbar"><span>Career <span aria-hidden="true">/</span> <strong>Spaced Review</strong></span><button type="button" data-close-review>Close</button></header><div data-review-view></div>';
  const view = dialog.querySelector('[data-review-view]');
  dialog.querySelector('[data-close-review]').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    dialog.remove();
    updateCareerReviewTracker();
    (trigger.isConnected ? trigger : document.querySelector('[data-open-career-review]'))?.focus();
  }, {once:true});
  document.body.append(dialog);
  dialog.showModal();
  view.textContent = 'Loading review progress…';
  let cloud;
  let flow;
  let pending;
  function cloudWorkspace() {
    pending = cloud.snapshot;
    return readReviewWorkspace({
      getItem:() => pending,
      setItem:(_,value) => { pending = value; },
    });
  }
  try {
    cloud = await connectReviewCloud();
    flow = cloud ? cloudWorkspace() : readReviewWorkspace();
  } catch {
    view.textContent = 'Couldn’t load synced review progress. Close and reopen Spaced Review to retry.';
    return;
  }
  if (!dialog.open) return;
  const titles = { 'not-yet':'Not yet', 'with-effort':'With effort', solid:'Solid', 'revisited-only':'Revisited only' };
  const descriptions = {
    'not-yet': 'I couldn’t recall it on my own.',
    'with-effort': 'I remembered after thinking it through.',
    solid: 'I remembered on my own.',
    'revisited-only': 'I looked over the material.',
  };
  const escapeText = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const format = day => new Intl.DateTimeFormat('en-US', {dateStyle:'long', timeZone:'UTC'}).format(new Date(day + 'T00:00:00Z'));
  let error = '';
  let page = 'today';
  let revealed = false;
  let selectedDay = flow.schedule.days[0].date;
  const button = (action, label, primary = false) => '<button data-action="' + action + '"' + (primary ? ' class="primary"' : '') + '>' + label + '</button>';
  const tabs = () => '<nav aria-label="Spaced Review">' + ['today', 'schedule', 'library', 'history'].map(tab =>
    '<button data-action="' + tab + '"' + (tab === page ? ' aria-current="page"' : '') + '>' +
    tab[0].toUpperCase() + tab.slice(1) + '</button>').join('') + '</nav>';
  const dueLabel = day => day ? format(day) : 'Unscheduled';
  const dateDetails = (dueOn, returnOn, label = 'Original due date') =>
    '<p class="muted">' + label + ' · ' + dueLabel(dueOn) + '</p>' +
    (returnOn ? '<p class="muted">Deferred return · ' + format(returnOn) + '</p>' : '');
  const itemRows = items => items.length ? items.map(item =>
    '<div class="entry"><strong>' + escapeText(item.title) + '</strong><p class="muted">' + escapeText(item.roadmap) +
    '</p>' + dateDetails(item.nextDueOn,item.deferredUntilOn) + '</div>').join('') : '<p class="muted">No reviews scheduled.</p>';
  function render(focus = true) {
    const active = flow.active;
    const receipt = flow.receipt;
    const tracker = flow.tracker;
    const library = new Map(flow.library.map(item => [item.id,item]));
    const remaining = flow.plan.entries.filter(entry => entry.status === 'pending').length;
    const reviewed = flow.plan.entries.filter(entry => entry.status === 'done' || entry.status === 'revisited').length;
    if (page === 'today') {
      const next = active ?? flow.next;
      view.innerHTML = '<h1>Spaced Review</h1>' + tabs() +
        (receipt ? '<section class="review-saved"><div role="status"><h2>Review saved</h2><p>' + titles[receipt.outcome] + ' · ' +
          (receipt.outcome === 'revisited-only' ? 'Recall schedule kept.' : 'Next review ' + format(receipt.nextDueOn)) +
          '</p></div>' + (flow.canUndo && !active ? button('undo', 'Undo last review') : '') + '</section>' : '') +
        '<section><div class="row"><h2>Today’s reviews</h2><span class="review-count">' + remaining + ' left</span></div>' +
        '<p class="muted">' + tracker.outside + ' ready outside today’s plan.' + '</p>' +
        (flow.returning && next ? '<p class="muted">Some reviews have been waiting. Start with what fits today.</p>' : '') +
        (next && flow.plan.capacity > 1 && !reviewed ? button('choose-one', 'Just one today') : '') +
        (flow.plan.entries.length ? '<p class="muted">' + reviewed + ' of ' + flow.plan.entries.length +
          ' reviewed</p><progress aria-label="Today’s reviews completed" value="' + reviewed + '" max="' + flow.plan.entries.length + '"></progress>' : '') +
        (next ? '<article class="review-next"><div><small>' + (active ? 'Paused review' : 'Review today') + ' · ' + escapeText(next.roadmap) + '</small><h3>' + escapeText(next.title) + '</h3>' +
          '<details><summary>Review details</summary>' + dateDetails(next.nextDueOn,next.deferredUntilOn) +
          (!next.completedOn ? '<p class="muted">Completion date unknown</p>' : '') + '</details></div>' +
          button('start', active ? 'Resume review' : 'Start review', true) + '</article>' :
          '<p class="review-empty">' + (flow.plan.entries.length ? (reviewed === flow.plan.entries.length ? 'Today’s plan is complete.' : 'You’re done for now. Deferred items are in Schedule.') : 'Nothing due today. Completed roadmap items will appear here when they’re ready.') + '</p>') +
        (flow.plan.entries.length ? '<details class="review-plan"><summary>View today’s plan</summary>' + flow.plan.entries.map(entry => {
          const item = library.get(entry.id);
          return '<div class="entry"><div class="row"><strong>' + escapeText(item.title) + '</strong><small>' +
            ({pending:'Pending',done:'Reviewed',revisited:'Revisited',deferred:'Deferred'})[entry.status] +
            '</small></div>' + dateDetails(item.nextDueOn,item.deferredUntilOn,entry.status === 'done' ? 'Next due date' : 'Original due date') + '</div>';
        }).join('') + '</details>' : '') +
        button('career', 'Finish for now') + '</section>';
    } else if (page === 'schedule') {
      const { days, overdue, deferred } = flow.schedule;
      const scale = Math.max(1, ...days.map(entry => entry.items.length));
      view.innerHTML = '<h1>Review schedule</h1>' + tabs() + '<section><h2>Next seven days</h2><nav class="review-forecast" aria-label="Select a review day">' +
        days.map(({ date, items }) => '<button data-action="day:' + date + '" aria-pressed="' +
          (date === selectedDay) + '"><span>' + format(date).replace(/, \d{4}$/, '') +
          '</span><strong>' + items.length + '</strong><span class="review-bar" aria-hidden="true"><i style="width:' +
          (items.length / scale * 100) + '%"></i></span></button>').join('') +
        '</nav><article><h3>' + format(selectedDay) + '</h3>' + itemRows(days.find(entry => entry.date === selectedDay).items) +
        '</article></section><section><h2>Previously due · ' + overdue.length + '</h2>' + itemRows(overdue) +
        '</section><section><h2>After the next seven days</h2>' + itemRows(flow.schedule.later) + '</section>' +
        (deferred.length ? '<section><h2>Deferred returns</h2>' + itemRows(deferred) + '</section>' : '');
    } else if (page === 'library') {
      const groups = Map.groupBy(flow.library, item => item.roadmap);
      view.innerHTML = '<h1>Knowledge library</h1>' + tabs() +
        '<section><label>Search completed topics <input id="library-search" type="search"></label></section>' +
        [...groups].map(([roadmap, items]) => '<section data-library-group><div class="row"><h2>' + escapeText(roadmap) +
          '</h2><span class="review-count">' + items.filter(item => item.lastRecallOn || item.lastRevisitedOn).length +
          ' of ' + items.length + ' reviewed</span></div>' +
          items.map(item => '<details class="entry" data-library-item><summary>' + escapeText(item.title) + ' · ' +
            (titles[item.lastRecallOutcome] ?? 'Unreviewed') + '</summary><p>' + escapeText(item.original) +
            '</p>' + dateDetails(item.nextDueOn,item.deferredUntilOn) + '</details>').join('') + '</section>').join('') + '<p id="library-empty" role="status" hidden>No matching topics.</p>';
    } else if (page === 'history') {
      view.innerHTML = '<h1>Review history</h1>' + tabs() + '<section>' +
        (flow.history.map(event => '<div class="entry"><strong>' + escapeText(event.title) + ' · ' +
          ({ review: titles[event.outcome], deferred: 'Deferred', undone: 'Review undone' })[event.kind] +
          '</strong><p class="muted">' + format(event.day) + '</p>' +
          dateDetails(event.dueOn,event.untilOn,event.kind === 'review' && event.outcome !== 'revisited-only' ? 'Next due date' : 'Original due date') +
          '</div>').join('') || '<p>No review activity yet.</p>') + '</section>';
    } else {
      view.innerHTML = '<h1>' + escapeText(active.title) + '</h1>' +
        '<section><p class="muted">' + escapeText(active.roadmap) + ' · Completed ' + (active.completedOn ? format(active.completedOn) : 'date unavailable') +
        '</p><details><summary>Review dates</summary>' + dateDetails(active.nextDueOn,active.deferredUntilOn) +
        '</details>' + (revealed ? '<article><h2>Your original roadmap item</h2><p>' + escapeText(active.original) +
        '</p></article><h2>How well did you remember this?</h2>' +
        Object.entries(titles).map(([value, title]) => '<button class="choice" data-action="' + value +
          '"><span><strong>' + title + '</strong><small class="choice-description">' + descriptions[value] + '</small></span><small>' + (value === 'revisited-only' ? 'Keep recall schedule' : format(flow.estimate(value))) +
        '</small></button>').join('') :
        '<article><h2>Try to recall</h2><p>Take a moment to explain the topic in your own words. Reveal the original when you’re ready.</p>' +
        button('reveal', 'Reveal original item', true) + '</article>') + '</section><div class="row review-actions">' +
        button('later', 'Review later · tomorrow') + button('today', 'Pause and exit') +
        button('career', 'Finish for now') + '</div>';
    }
    if (error) {
      const alert = document.createElement('p');
      alert.setAttribute('role', 'alert');
      alert.textContent = error;
      view.prepend(alert);
    }
    if (focus) {
      const heading = view.querySelector('h1');
      heading.tabIndex = -1;
      heading.focus();
    }
  }
  let saving = false;
  view.addEventListener('click', async event => {
    const action = event.target.closest('button')?.dataset.action;
    if (!action || saving) return;
    error = '';
    const nextActionWrites = ['start','later','undo','choose-one'].includes(action) || Object.hasOwn(titles,action);
    const previousPage = page;
    try {
      if (action === 'start') { flow.start(); revealed = false; page = 'review'; }
      else if (action === 'reveal') {
        revealed = true;
        render(false);
        const source = view.querySelector('article h2');
        source.tabIndex = -1;
        source.focus();
        return;
      }
      else if (action === 'choose-one') { flow.chooseOne(); }
      else if (Object.hasOwn(titles, action)) { flow.save(action); page = 'today'; }
      else if (action === 'later') { flow.defer(previewDayOffset(flow.plan.day, 1)); page = 'today'; }
      else if (action === 'undo') { flow.undo(); revealed = false; page = 'review'; }
      else if (action.startsWith('day:')) { selectedDay = action.slice(4); render(false); view.querySelector('[aria-pressed="true"]').focus(); return; }
      else if (action === 'career') { dialog.close(); return; }
      else page = action;
      if (cloud && nextActionWrites && pending !== cloud.snapshot) {
        saving = true;
        view.setAttribute('aria-busy','true');
        await cloud.write(pending);
      }
    } catch (failure) {
      if (cloud) {
        page = previousPage;
        if (failure.message.includes('KRYOS_REVIEW_CONFLICT')) {
          try { await cloud.pull(); } catch { /* Show the save failure below. */ }
          page = 'today';
        }
        flow = cloudWorkspace();
      }
      if (failure.message === 'Review activity changed in another tab.') {
        flow = readReviewWorkspace();
        page = 'today';
        error = 'Review activity changed in another tab. Today now shows the latest saved plan.';
      } else {
        error = 'Couldn’t save this change. Your place is preserved. Try again.';
      }
    } finally {
      saving = false;
      view.removeAttribute('aria-busy');
    }
    updateCareerReviewTracker();
    render();
  });
  view.addEventListener('input', event => {
    if (event.target.id !== 'library-search') return;
    const search = event.target.value.trim().toLowerCase();
    for (const group of view.querySelectorAll('[data-library-group]')) {
      const items = [...group.querySelectorAll('[data-library-item]')];
      for (const item of items) item.hidden = !item.textContent.toLowerCase().includes(search)
        && !group.querySelector('h2').textContent.toLowerCase().includes(search);
      group.hidden = items.every(item => item.hidden);
    }
    view.querySelector('#library-empty').hidden = Boolean(view.querySelector('[data-library-group]:not([hidden])'));
  });
  render();
}

document.addEventListener('click', event => {
  const entry = event.target.closest('[data-open-career-review]');
  if (entry) openReview(entry);
});
KryosUI.renders.register('career','career.spaced-review-tracker',{order:30,after:updateCareerReviewTracker});
async function refreshCareerReviewTracker() {
  if (!document.querySelector('#career-view .career-review-card') || document.querySelector('#career-review-dialog')) return;
  try { await connectReviewCloud(); } catch { /* Keep the last confirmed tracker visible. */ }
  updateCareerReviewTracker();
}
window.addEventListener('focus', refreshCareerReviewTracker);
window.addEventListener('storage', event => {
  if (event.key?.endsWith(':career-spaced-review-v1')) updateCareerReviewTracker();
});
refreshCareerReviewTracker();
