/* Journal records share the existing profile-aware task block and backup path. */
const LIFE_DOMAINS = ['Career', 'Personal tasks', 'Job applications', 'Skincare', 'Supplements', 'Food', 'Sleep', 'Mood', 'Movement', 'Spiritual practice', 'Relationships', 'Other'];
const LIFE_RHYTHM_HABITS = new Set(['breakfast', 'lunch', 'dinner', 'protein', 'supplements', 'water', 'face-wash', 'moisturizer', 'serum', 'eye-cream', 'sunscreen', 'exercise', 'hair-care', 'groceries', '\u006e\u0061\u006d\u0061\u002d\u006a\u0061\u0070\u0061', '\u0067\u0069\u0074\u0061', '\u0063\u0068\u0061\u006c\u0069\u0073\u0061', '\u0061\u0064\u0069\u0074\u0079\u0061', 'meditation', 'pranayama']);
let lifePreview = null;
let lifeNotice = '';
let lifeSelectedDate = '';
let lifeTimelineScope = 'day';
let lifeTimelineQuery = '';
let lifeTimelineDate = '';
const lifeEntryEdits = new Map();
function lifeCorrectEntry(store,id,text,expectedText,expectedUpdatedAt,now=new Date().toISOString()){
  const entry=store.entries.find(e=>e.id===id);
  if(!entry)throw new Error('This entry is no longer available. Refresh the timeline.');
  if(entry.text!==expectedText||(entry.updatedAt||'')!==(expectedUpdatedAt||''))throw new Error('This entry changed since you opened it. Cancel and reopen Edit to use the latest version.');
  if(typeof text!=='string'||!text.trim()||text.length>100000)throw new Error('Include journal text up to 100,000 characters.');
  if(entry.text===text)return false;
  entry.corrections ||= [];
  entry.corrections.push({text:entry.text,recordedAt:now,previousUpdatedAt:entry.updatedAt||entry.createdAt||null});
  entry.text=text;entry.updatedAt=now;entry.revision=(Number(entry.revision)||0)+1;
  return true;
}
function lifeTimelineEntries(entries,date,scope='day',query='') {
  const search=String(query).trim().toLowerCase();
  return [...entries].filter(e=>(scope==='all'||e.date===date)&&`${e.text} ${e.date}`.toLowerCase().includes(search)).sort((a,b)=>b.date.localeCompare(a.date)||String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
}
let assistantImportOpened = false;
let containmentDialogOpen = false;
function lifeStore() {
  taskState.life ||= { version: 1, entries: [], records: [], draft: '', plannedDays: [1, 2, 3, 4, 5], schedules: [] };
  taskState.life.schedules ||= [];
  taskState.life.actions ||= [];
  taskState.life.rewardRedemptions ||= [];
  taskState.life.dailyAssessments ||= [];
  taskState.life.innerCommand ||= {
    covenant: { startDate: '2026-09-26', endDate: '2026-11-12', days: 48, title: '48-Day Commitment Cycle' },
    containmentDays: [],
  };
  taskState.life.innerCommand.containmentDays ||= [];
  taskState.life.innerCommand.covenant ||= { startDate: '2026-09-26', endDate: '2026-11-12', days: 48, title: '48-Day Commitment Cycle' };
  if (!taskState.life.s\u0061dhana && (taskState.life.innerCommand.covenant.startDate !== '2026-09-26' || Number(taskState.life.innerCommand.covenant.days || 0) !== 48)) {
    taskState.life.innerCommand.previousCovenant ||= { ...taskState.life.innerCommand.covenant };
    taskState.life.innerCommand.covenant = { startDate: '2026-09-26', endDate: '2026-11-12', days: 48, title: '48-Day Commitment Cycle' };
  }
  if(typeof KryosCommitment!=='undefined') KryosCommitment.configure(taskState.life);
  return taskState.life;
}
function lifeOptions(items) { return items.map(x => `<option>${escapeHtml(x)}</option>`).join(''); }
function lifeDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}
function validateLifeImport(data) {
  if (!data || data.version !== 1 || typeof data.id !== 'string' || !data.id.trim() || data.id.length > 160) throw new Error('Use version 1 and a unique package id.');
  if (!lifeDate(data.date) || data.date > toDateKey()) throw new Error('Choose a valid date, today or earlier.');
  if (typeof data.text !== 'string' || !data.text.trim() || data.text.length > 100000) throw new Error('Include the journal text (up to 100,000 characters).');
  if (!Array.isArray(data.records) || data.records.length > 100) throw new Error('Include a records array with at most 100 records.');
  const records = data.records.map(r => {
    if (!r || typeof r.title !== 'string' || !r.title.trim() || r.title.length > 300) throw new Error('Every record needs a short title.');
    if (!LIFE_DOMAINS.includes(r.domain)) throw new Error('Unknown domain. Use Other for a new category.');
    if (!['activity', 'observation', 'task'].includes(r.kind)) throw new Error('Record kind must be activity, observation, or task.');
    if (typeof r.evidence !== 'string' || !r.evidence.trim() || !data.text.includes(r.evidence)) throw new Error('Each record needs an exact supporting excerpt from the journal.');
    if (r.minutes != null && (!Number.isFinite(r.minutes) || r.minutes < 0 || r.minutes > 1440)) throw new Error('Minutes must be between 0 and 1440. Leave unknown durations out.');
    const effort = r.kind === 'activity' ? Math.max(1, Math.min(5, Number(r.effort) || 1)) : 0;
    return { title: r.title.trim(), domain: r.domain, kind: r.kind, evidence: r.evidence, minutes: r.minutes ?? null, completed: r.kind === 'activity' && r.completed === true, effort, actionRef: typeof r.actionRef === 'string' ? r.actionRef.trim() : '', sourceRef: typeof r.sourceRef === 'string' ? r.sourceRef.trim().slice(0, 180) : '' };
  });
  const actions = Array.isArray(data.actions) ? data.actions.map(action => normalizeImportedAction(action)) : [];
  const actionUpdates = Array.isArray(data.actionUpdates) ? data.actionUpdates.map(update => normalizeActionUpdate(update)) : [];
  const rhythm = Array.isArray(data.rhythm) ? data.rhythm.map(item => {
    if (!item || !LIFE_RHYTHM_HABITS.has(item.habitId)) throw new Error('Unknown Rhythm habit in assistant import.');
    const value = Number(item.value);
    if (!Number.isFinite(value) || value < 0 || value > 24) throw new Error('Rhythm values must be between 0 and 24.');
    if (typeof item.evidence !== 'string' || !item.evidence.trim() || !data.text.includes(item.evidence)) throw new Error('Every Rhythm update needs an exact journal excerpt.');
    return { habitId: item.habitId, value, evidence: item.evidence };
  }) : [];
  const assessment = data.assessment == null ? null : normalizeDailyAssessment(data.assessment, data.date);
  const containment = data.containment == null ? null : normalizeImportedContainment(data.containment);
  return { id: data.id.trim(), date: data.date, text: data.text, records, actions, actionUpdates, rhythm, assessment, containment };
}
function normalizeImportedContainment(containment) {
  if (!containment || typeof containment !== 'object' || !['kept', 'breach'].includes(containment.status)) throw new Error('Containment status must be kept or breach.');
  const allowed = new Set(['astrology', 'social', 'information', 'validation']);
  const boundaries = Array.isArray(containment.boundaries) ? containment.boundaries.filter(value => allowed.has(value)) : [];
  const boundary = allowed.has(containment.boundary) ? containment.boundary : (boundaries[0] || '');
  if (containment.status === 'breach' && !boundary) throw new Error('A containment breach needs a boundary.');
  if (boundary && !boundaries.includes(boundary)) boundaries.unshift(boundary);
  return { status: containment.status, boundary, boundaries, note: String(containment.note || '').trim().slice(0, 500) };
}
function normalizeDailyAssessment(assessment, date) {
  if (!assessment || typeof assessment !== 'object') throw new Error('The daily assessment must be an object.');
  const limits = { priority: 3, resistance: 2, foundation: 2, spiritual: 1, closure: 1, containment: 1 };
  const scores = {};
  Object.entries(limits).forEach(([key, max]) => {
    const value = Number(assessment.scores?.[key]);
    if (!Number.isInteger(value) || value < 0 || value > max) throw new Error(`${key} score must be a whole number from 0 to ${max}.`);
    scores[key] = value;
  });
  const total = Object.values(scores).reduce((sum, value) => sum + value, 0);
  const qualified = total >= 7 && scores.priority >= 1 && assessment.qualified !== false;
  return { date, scores, total, qualified, astrologySeeking: assessment.astrologySeeking === true, covenantReviewApproved: assessment.covenantReviewApproved === true, note: String(assessment.note || '').trim().slice(0, 600) };
}
function normalizeImportedAction(action) {
  if (!action || typeof action.id !== 'string' || !action.id.trim() || typeof action.title !== 'string' || !action.title.trim()) throw new Error('Every imported action needs an id and title.');
  if (!LIFE_DOMAINS.includes(action.domain)) throw new Error('Every imported action needs a known domain.');
  const priority = ['critical', 'important', 'normal'].includes(action.priority) ? action.priority : 'normal';
  return { externalId: action.id.trim(), title: action.title.trim(), domain: action.domain, priority, nextAction: String(action.nextAction || '').trim(), deadline: lifeDate(action.deadline) ? action.deadline : '', status: 'open' };
}
function normalizeActionUpdate(update) {
  if (!update || typeof update.id !== 'string' || !['open', 'active', 'waiting', 'done', 'archived'].includes(update.status)) throw new Error('Invalid action update.');
  const priority = ['critical', 'important', 'normal'].includes(update.priority) ? update.priority : '';
  return { externalId: update.id.trim(), status: update.status, priority, deadline: lifeDate(update.deadline) ? update.deadline : '' };
}

function applyImportedRhythm(data) {
  taskState.rhythm ||= { version: 2, events: [], settings: { foundationThreshold: 70, waterTarget: 3, exerciseTarget: 2, hairTarget: 1 } };
  taskState.rhythm.events ||= [];
  (data.rhythm || []).forEach(item => {
    const existing = taskState.rhythm.events.find(event => event.habitId === item.habitId && event.date === data.date);
    const nextValue = Math.max(Number(existing?.value || 0), item.value);
    const next = { id: existing?.id || createId(), habitId: item.habitId, date: data.date, value: nextValue, unit: item.habitId === 'water' ? 'L' : 'completion', source: `assistant:${data.id}`, updatedAt: new Date().toISOString() };
    if (existing) Object.assign(existing, next);
    else taskState.rhythm.events.push(next);
  });
}
function applyImportedContainment(data) {
  if (!data.containment) return;
  const store = lifeStore();
  const existing = store.innerCommand.containmentDays.find(item => item.date === data.date);
  const next = { date: data.date, ...data.containment, updatedAt: new Date().toISOString(), source: `assistant:${data.id}` };
  if (existing) Object.assign(existing, next);
  else store.innerCommand.containmentDays.push(next);
}
function decodeAssistantImport(value) {
  const normalized=value.replace(/-/g,'+').replace(/_/g,'/');
  const padded=normalized+'='.repeat((4-normalized.length%4)%4);
  const bytes=Uint8Array.from(atob(padded),character=>character.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}
function openAssistantImportFromHash() {
  if (assistantImportOpened || !isSecurityUnlocked || !location.hash.startsWith('#kryos-import=')) return false;
  assistantImportOpened=true;
  try {
    const candidate=validateLifeImport(decodeAssistantImport(location.hash.slice('#kryos-import='.length)));
    if(lifeStore().entries.some(entry=>entry.packageId===candidate.id)) throw new Error('This journal is already in KRYOS.');
    lifePreview=candidate;
    lifeNotice=`Assistant import ready: review ${candidate.records.length} records before saving.`;
  } catch(error) {
    lifeNotice=`Import link could not be opened: ${error.message}`;
  }
  history.replaceState(null,'',`${location.pathname}${location.search}`);
  setPage('journal');
  return true;
}
function lifeCommit(data) {
  const store = lifeStore();
  if (store.entries.some(e => e.packageId === data.id)) throw new Error('This package has already been imported.');
  const entry = { id: createId(), packageId: data.id, date: data.date, text: data.text, createdAt: new Date().toISOString() };
  store.entries.push(entry);
  (data.actions || []).forEach(action => {
    if (!store.actions.some(item => item.externalId === action.externalId)) store.actions.push({ ...action, id: createId(), createdAt: new Date().toISOString(), completedAt: null });
  });
  (data.actionUpdates || []).forEach(update => {
    const action = store.actions.find(item => item.externalId === update.externalId);
    if (action) {
      action.status = update.status;
      action.completedAt = update.status === 'done' ? `${entry.date}T12:00:00.000Z` : null;
      if (update.priority) action.priority = update.priority;
      if (update.deadline) action.deadline = update.deadline;
    }
  });
  data.records.forEach(r => {
    store.records.push({ ...r, id: createId(), entryId: entry.id, date: entry.date });
    if (r.completed && r.actionRef) {
      const action = store.actions.find(item => item.externalId === r.actionRef);
      if (action) { action.status = 'done'; action.completedAt = new Date().toISOString(); }
    }
  });
  applyImportedRhythm(data);
  applyImportedContainment(data);
  if (data.assessment) upsertDailyAssessment(store, data.assessment);
  saveTasks();
}
function upsertDailyAssessment(store, assessment) {
  const index = store.dailyAssessments.findIndex(item => item.date === assessment.date);
  const next = { ...assessment, reviewedAt: new Date().toISOString() };
  if (index >= 0) store.dailyAssessments[index] = next;
  else store.dailyAssessments.push(next);
}
function reconcileLifePackage(data, existingEntry) {
  const store = lifeStore();
  data.records.forEach(incoming => {
    const record = store.records.find(item => item.entryId === existingEntry.id && item.title === incoming.title);
    if (record) { record.effort = incoming.effort; record.actionRef = incoming.actionRef; }
  });
  (data.actions || []).forEach(action => {
    if (!store.actions.some(item => item.externalId === action.externalId)) store.actions.push({ ...action, id: createId(), createdAt: new Date().toISOString(), completedAt: null });
  });
  (data.actionUpdates || []).forEach(update => {
    const action = store.actions.find(item => item.externalId === update.externalId);
    if (action) {
      action.status = update.status;
      action.completedAt = update.status === 'done' ? `${existingEntry.date}T12:00:00.000Z` : null;
      if (update.priority) action.priority = update.priority;
      if (update.deadline) action.deadline = update.deadline;
    }
  });
  applyImportedRhythm(data);
  applyImportedContainment(data);
  if (data.assessment) upsertDailyAssessment(store, data.assessment);
  saveTasks();
}
function lifeBase64Bytes(value) {
  return Uint8Array.from(atob(value), character => character.charCodeAt(0));
}
async function decryptBundledAssistantImports() {
  const bundle = window.KRYOS_ASSISTANT_IMPORTS_ENCRYPTED;
  if (!bundle || !securityState?.passHash || !window.crypto?.subtle || !window.DecompressionStream) return [];
  const material = new TextEncoder().encode(`kryos-assistant-data:${securityState.passHash}`);
  const digest = await crypto.subtle.digest('SHA-256', material);
  const key = await crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['decrypt']);
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: lifeBase64Bytes(bundle.iv) }, key, lifeBase64Bytes(bundle.data));
  const stream = new Blob([decrypted]).stream().pipeThrough(new DecompressionStream(bundle.compression));
  return JSON.parse(await new Response(stream).text());
}
async function consumeBundledAssistantImports() {
  if (isDemoMode()) return 0;
  let packages;
  try {
    packages = await decryptBundledAssistantImports();
  } catch (error) {
    console.warn('KRYOS assistant package could not be decrypted.', error);
    return 0;
  }
  if (!Array.isArray(packages)) return 0;
  let imported = 0;
  packages.forEach(packageData => {
    const candidate = validateLifeImport(packageData);
    const existing = lifeStore().entries.find(entry => entry.packageId === candidate.id);
    if (existing) { reconcileLifePackage(candidate, existing); return; }
    lifeCommit(candidate);
    imported += 1;
  });
  if (imported) {
    lifeNotice = `${imported} reviewed journal ${imported === 1 ? 'entry' : 'entries'} added by your assistant.`;
    render();
  }
  return imported;
}
function innerCommandDayNumber(dateKey = toDateKey()) {
  const covenant = lifeStore().innerCommand.covenant;
  return Math.floor((getDateFromKey(dateKey) - getDateFromKey(covenant.startDate)) / 86400000) + 1;
}
function innerCommandEndDate() {
  const covenant = lifeStore().innerCommand.covenant;
  return toDateKey(addDays(getDateFromKey(covenant.startDate), covenant.days - 1));
}
function innerCommandRecord(dateKey) {
  return lifeStore().innerCommand.containmentDays.find(item => item.date === dateKey) || null;
}
function innerCommandStatus(dateKey) {
  const assessment = lifeStore().dailyAssessments.find(item => item.date === dateKey);
  if (assessment?.astrologySeeking) return 'breach';
  return innerCommandRecord(dateKey)?.status || 'unreviewed';
}
function innerCommandStats() {
  const { startDate, days } = lifeStore().innerCommand.covenant;
  const dates = Array.from({ length: days }, (_, index) => toDateKey(addDays(getDateFromKey(startDate), index)));
  const elapsed = dates.filter(date => date <= toDateKey());
  const kept = elapsed.filter(date => innerCommandStatus(date) === 'kept').length;
  const driftStatuses = new Set(['drift', 'breach']);
  const drifts = elapsed.filter(date => driftStatuses.has(innerCommandStatus(date))).length;
  let current = 0;
  for (let index = elapsed.length - 1; index >= 0; index -= 1) {
    const status = innerCommandStatus(elapsed[index]);
    if (status === 'kept') current += 1;
    else if (driftStatuses.has(status)) break;
  }
  return { dates, elapsed: elapsed.length, kept, drifts, current };
}
function renderInnerCommandPurpose() {
  return `<section class="command-purpose"><div class="command-purpose-copy"><p class="section-kicker">48-DAY COMMITMENT CYCLE</p><h1>Become capable of carrying the blessing.</h1><p>I undertake this Commitment Cycle to transform my inner identity. Through devotion to Personal Commitment, I practise discipline, responsibility, care, courageous work, and conscious return.</p><blockquote>Each truthful action helps me become capable of receiving and sustaining her blessings.</blockquote></div><div class="command-archetypes"><article><span>01</span><div><p>DEVOTION / DIRECTION</p><h2>Remember why this journey began.</h2><small>Let the promise choose the next action when attention drifts.</small></div></article><article><span>02</span><div><p>CARE / CAPACITY</p><h2>Nourish the body that carries the work.</h2><small>Meals, water, care, movement, and spiritual regulation protect the ability to act.</small></div></article><article><span>03</span><div><p>COURAGE / RETURN</p><h2>Do the uncomfortable work and return after drift.</h2><small>Career, Launch, articulation, and responsibility build the new identity through evidence.</small></div></article></div></section>`;
}
function innerCommandNextStep() {
  const today = toDateKey();
  const careerDone = typeof careerState !== 'undefined' && (careerState.activityLog || []).some(item => item.date === today && (item.checkId || item.eventType === 'module-complete'));
  if (!careerDone && typeof getNextCareerItem === 'function' && typeof careerState !== 'undefined') {
    const roadmap = typeof findRoadmap === 'function' ? findRoadmap(selectedRoadmapId) || careerState.roadmaps?.[0] : careerState.roadmaps?.[0];
    const next = getNextCareerItem(roadmap);
    if (next) return { page: 'career', area: 'CAREER', title: next.item.text, detail: `${next.topic.title} · build one piece of evidence`, action: 'Continue Career' };
  }
  const weekday = ![0, 6].includes(new Date(`${today}T12:00:00`).getDay());
  const launchDone = typeof launchEventsOn === 'function' && launchEventsOn(today).length > 0;
  if (weekday && !launchDone) return { page: 'launch', area: 'LAUNCH', title: 'Complete one real market exposure.', detail: 'A thoughtful application, message, follow-up, or professional conversation counts.', action: 'Enter the market' };
  if (typeof rhythmDay === 'function') {
    const rhythm = rhythmDay(today);
    if (!rhythm.qualified) return { page: 'rhythm', area: 'RHYTHM', title: 'Complete the next visible foundation.', detail: `${rhythm.completed} of ${rhythm.total} daily foundations are recorded.`, action: 'Open Rhythm' };
  }
  const openAction = (lifeStore().actions || []).find(item => item.status === 'active') || (lifeStore().actions || []).find(item => item.status === 'open');
  if (openAction) return { page: 'actions', area: 'ACTIONS', title: openAction.nextAction || openAction.title, detail: openAction.nextAction ? openAction.title : 'Move one bounded responsibility forward.', action: 'Continue action' };
  return { page: 'journal', area: 'RETURN', title: 'Close the day with one truthful record.', detail: 'Evidence makes progress visible and gives tomorrow a clean starting point.', action: 'Write today’s record' };
}
function renderInnerCommandNextStep() {
  const next = innerCommandNextStep();
  return `<section class="command-next"><div><p class="section-kicker">THE NEXT RIGHT ACTION</p><span>${escapeHtml(next.area)}</span><h2>${escapeHtml(next.title)}</h2><p>${escapeHtml(next.detail)}</p></div><button class="primary-button" type="button" data-page="${next.page}"${next.page === 'career' ? ' data-page-target="career-current-focus"' : ''}>${escapeHtml(next.action)} <span aria-hidden="true">→</span></button></section>`;
}
function renderContainmentCovenant() { return KryosUI.renders.run('command',renderContainmentCovenantBase); }
function renderContainmentCovenantBase() {
  const store = lifeStore(), covenant = store.innerCommand.covenant, stats = innerCommandStats();
  const day = innerCommandDayNumber(), todayStatus = innerCommandStatus(toDateKey());
  const visibleDay = Math.max(0, Math.min(covenant.days, day));
  const driftRecorded = todayStatus === 'drift' || todayStatus === 'breach';
  return `<section class="containment-command"><header><div><p class="section-kicker">48-DAY COMMITMENT CYCLE</p><h2>${day < 1 ? `Begins ${formatDateKey(covenant.startDate)}` : day > covenant.days ? 'Commitment complete' : `Day ${day} of ${covenant.days}`}</h2><p>${formatDateKey(covenant.startDate)} to ${formatDateKey(innerCommandEndDate())}</p></div><div class="containment-score"><strong>${stats.current}</strong><span>current aligned days</span><small>${stats.kept} aligned · ${stats.drifts} drift days recorded</small></div></header><div class="containment-body"><div class="containment-boundaries"><article><i>${typeof rhythmIcon === 'function' ? rhythmIcon('shield-check') : ''}</i><div><strong>No astrology seeking</strong><span>No readings, predictions, chart checking, or reassurance loops during the Commitment.</span></div></article><article><i>${typeof rhythmIcon === 'function' ? rhythmIcon('smartphone') : ''}</i><div><strong>No unplanned Instagram scrolling</strong><span>Protect attention from feeds that keep meaningful work unfinished.</span></div></article><article><i>${typeof rhythmIcon === 'function' ? rhythmIcon('message-circle-off') : ''}</i><div><strong>Information follows action</strong><span>News, interviews, and analysis become bounded rewards after purposeful work.</span></div></article><article class="return"><i>${typeof rhythmIcon === 'function' ? rhythmIcon('rotate-ccw') : ''}</i><div><strong>Return without punishment</strong><span>Name the drift, complete one bounded recovery action, and resume the promise.</span></div></article></div><div class="containment-calendar" style="--covenant-progress:${Math.round(visibleDay / covenant.days * 100)}%"><div class="containment-track"><i></i></div><div class="containment-days">${stats.dates.map((date,index) => `<button class="${innerCommandStatus(date)} ${date === toDateKey() ? 'today' : ''}" type="button" title="Day ${index + 1} · ${formatDateKey(date)} · ${innerCommandStatus(date)}" ${date > toDateKey() ? 'disabled' : ''}><span>${index + 1}</span></button>`).join('')}</div><div class="containment-legend"><span><i class="kept"></i>Aligned</span><span><i class="drift"></i>Drift recorded</span><span><i></i>Unrecorded</span></div><div class="containment-today"><div><span>TODAY'S TRUTH</span><strong>${todayStatus === 'kept' ? 'Day aligned' : driftRecorded ? 'Drift acknowledged. Return now.' : 'Not recorded yet'}</strong></div><button class="primary-button" data-containment="kept" ${day < 1 || day > covenant.days ? 'disabled' : ''}>Aligned today</button><button class="secondary-button" data-containment="breach" ${day < 1 || day > covenant.days ? 'disabled' : ''}>Record drift</button></div></div></div></section>`;
}
function renderContainmentDialog() {
  if (!containmentDialogOpen) return '';
  return `<dialog id="containment-dialog" class="money-dialog containment-dialog"><form id="life-containment-form"><header><div><p class="section-kicker">TRUTH, THEN RETURN</p><h2>What pulled attention away?</h2></div><button type="button" data-containment="close" aria-label="Close">×</button></header><div class="containment-breach-options"><label><input type="radio" name="boundary" value="astrology" required><span><strong>Astrology seeking</strong><small>Reading, prediction, chart check, or reassurance loop</small></span></label><label><input type="radio" name="boundary" value="social" required><span><strong>Instagram scrolling</strong><small>Unplanned feed or reel use</small></span></label><label><input type="radio" name="boundary" value="information" required><span><strong>Information replaced action</strong><small>News, interviews, or analysis used instead of the needed work</small></span></label><label><input type="radio" name="boundary" value="validation" required><span><strong>Validation-seeking contact</strong><small>Contact used primarily to escape or obtain reassurance</small></span></label><label class="containment-note"><span><strong>What happened?</strong><small>Brief facts, without punishment or justification.</small></span><textarea name="note" maxlength="500"></textarea></label></div><footer><button type="button" class="secondary-button" data-containment="close">Cancel</button><button class="primary-button">Record and return</button></footer></form></dialog>`;
}
function lifeDraftFor(date,store=lifeStore()){
  return store.drafts?.[date]??((store.draftDate||toDateKey())===date?store.draft||'':'');
}
function lifeSaveDraft(date,text,store=lifeStore()){
  if(!lifeDate(date))throw new Error('Choose a valid journal date.');
  store.drafts ||= {};
  const oldDate=store.draftDate||toDateKey();
  if(store.draft&&!Object.prototype.hasOwnProperty.call(store.drafts,oldDate))store.drafts[oldDate]=store.draft;
  store.drafts[date]=text;store.draft=text;store.draftDate=date;
}
function lifeClearDraft(date,store=lifeStore()){
  store.drafts ||= {};store.drafts[date]='';
  if((store.draftDate||toDateKey())===date)store.draft='';
}
function renderLifeJournal() { return KryosUI.renders.run('journal',renderLifeJournalBase); }
function renderLifeJournalBase() {
  const store = lifeStore();
  const today = typeof kryosSelectedDate==='function'?kryosSelectedDate():toDateKey();
  if(lifeTimelineDate!==today){lifeTimelineDate=today;lifeTimelineScope='day';lifeTimelineQuery='';}
  const draft=lifeDraftFor(today,store);
  const todayRecords = store.records.filter(record => record.date === today && record.completed);
  const domains = new Set(todayRecords.map(record => record.domain));
  const streak = typeof journalProgressStreak === 'function' ? journalProgressStreak(today) : { current: 0 };
  journalView.innerHTML = `${renderInnerCommandPurpose()}${renderInnerCommandNextStep()}${renderContainmentCovenant()}${renderContainmentDialog()}<header class="journal-title inner-journal-title"><div><p class="section-kicker">DAILY EVIDENCE</p><h1>Tell the truth about the day.</h1><p>Record what happened. KRYOS and your assistant can organize the signal.</p></div><div class="journal-today"><strong>${todayRecords.length}</strong><span>actions on this day</span><small>${domains.size} domains · ${streak.current} day rhythm</small></div></header>
    <div class="life-status" role="status">${escapeHtml(lifeNotice)}</div>
    <section class="life-compose premium-compose">
      <div class="compose-rail"><span>DAILY CAPTURE</span><strong>${new Date(`${today}T12:00:00`).toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})}</strong><p>Work, body, mood, relationships, and whatever affected the day.</p></div>
      <form id="life-entry-form"><div class="compose-toolbar"><label>Date<input name="date" type="date" value="${today}" max="${toDateKey()}" data-shared-day-input required></label><span class="draft-indicator"><i></i><span id="life-draft-status" aria-live="polite">${draft ? 'Draft preserved' : 'Ready to capture'}</span></span></div>
      <label class="life-wide journal-paper"><span>Journal entry</span><textarea name="text" id="life-draft" placeholder="Write the day as it happened. What moved, what resisted, what mattered?" required maxlength="100000">${escapeHtml(draft)}</textarea></label>
      <div class="compose-footer"><span>One honest record is enough.</span><button class="primary-button">Save to timeline</button></div></form>
    </section>
    <section class="life-section journal-history"><div class="life-heading"><div><p class="section-kicker">EVIDENCE LEDGER</p><h2>${lifeTimelineScope==='all'?'All journal days':'Journal for this day'}</h2><p>${lifeTimelineScope==='all'?store.entries.length:store.entries.filter(e=>e.date===today).length} entries · ${lifeTimelineScope==='all'?'all dates':today} · ${store.entries.length} preserved overall</p></div><input id="life-search" type="search" value="${escapeHtml(lifeTimelineQuery)}" placeholder="Search within this view" aria-label="Search journal"></div><div class="journal-scope-controls" role="group" aria-label="Journal date scope"><button type="button" class="secondary-button" data-life-scope="day" aria-pressed="${lifeTimelineScope==='day'}">Selected day</button><button type="button" class="secondary-button" data-life-scope="all" aria-pressed="${lifeTimelineScope==='all'}">All days</button></div><div id="life-timeline" class="journal-timeline">${lifeTimeline(lifeTimelineQuery)}</div></section>`;
}
function lifeEntryControls(entry){
  const id=escapeHtml(entry.id),edit=lifeEntryEdits.get(entry.id),history=entry.corrections||[];
  const revisions=history.length?`<details class="journal-corrections"><summary>Correction history (${history.length})</summary>${[...history].reverse().map(item=>`<article><small>Replaced ${escapeHtml(item.recordedAt||'')}</small><p class="life-text">${escapeHtml(item.text)}</p></article>`).join('')}</details>`:'';
  return `<div class="journal-entry-controls">${edit?`<form class="journal-edit-form" data-journal-edit-form="${id}"><label>Correct journal text · ${escapeHtml(entry.date)}<textarea data-journal-edit-text="${id}" required maxlength="100000">${escapeHtml(edit.text)}</textarea></label><p>Text only. The original date, linked activities and earned evidence stay unchanged.</p><p role="status">${escapeHtml(edit.error||'')}</p><div><button type="submit" class="primary-button">Save correction</button><button type="button" class="secondary-button" data-life="edit-cancel" data-id="${id}">Cancel</button></div></form>`:`<button type="button" class="secondary-button" data-life="edit" data-id="${id}">Edit entry</button>`}${revisions}</div>`;
}
function lifeTimeline(query = '') {
  const store = lifeStore();
  const selectedDate=typeof kryosSelectedDate==='function'?kryosSelectedDate():toDateKey();
  const entries = lifeTimelineEntries(store.entries,selectedDate,lifeTimelineScope,query);
  return entries.length ? entries.map(e => {
    const records = store.records.filter(r => r.entryId === e.id);
    const completed = records.filter(r => r.completed);
    const domains = [...new Set(records.map(r => r.domain))];
    const date = new Date(`${e.date}T12:00:00`);
    const controls=lifeEntryControls(e);
    return `<article class="life-entry premium-entry"><div class="entry-date"><span>${date.toLocaleDateString(undefined,{month:'short'}).toUpperCase()}</span><strong>${date.getDate()}</strong><small>${date.toLocaleDateString(undefined,{weekday:'short'})}</small></div><div class="entry-body"><div class="entry-head"><div><time>${date.toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'})}</time><div class="entry-chips">${domains.slice(0,4).map(domain => `<span>${escapeHtml(domain)}</span>`).join('')}${domains.length > 4 ? `<span>+${domains.length - 4}</span>` : ''}</div></div><div class="entry-score"><strong>${completed.length}</strong><span>done</span></div></div><p class="life-text">${escapeHtml(e.text)}</p>${records.length ? `<div class="entry-records">${records.map(r => `<div class="life-row"><span><i class="record-dot ${r.completed ? 'done' : ''}"></i><b>${escapeHtml(r.domain)}</b>${escapeHtml(r.title)}${r.minutes == null ? '' : `<small>${r.minutes} min</small>`}</span>${r.kind === 'task' ? `<button class="secondary-button" data-life="task" data-id="${r.id}">${r.completed ? 'Reopen' : 'Complete'}</button>` : ''}</div>`).join('')}</div>` : ''}${controls}<button type="button" class="life-delete" data-life="delete" data-id="${e.id}">Delete entry</button></div></article>`;
  }).join('') : `<div class="journal-empty"><strong>${query.trim()?'No matching entries':lifeTimelineScope==='day'?'No journal entries for this day':'Your evidence begins here.'}</strong><p>${query.trim()?'Try another search or switch the date scope.':lifeTimelineScope==='day'?'Write above to record this day, or choose All days to find another entry.':'A few truthful lines are enough to start the pattern.'}</p></div>`;
}
function lifeDay(date) {
  const b = getBehavior();
  const records = lifeStore().records.filter(r => r.date === date);
  const sessions = b.sessions.filter(s => s.date === date && s.completed && ['BUILD','ANALYZE'].includes(s.mode));
  // Imported minutes are kept separate: a journal may describe an existing timer session.
  const minutes = sessions.reduce((n,s) => n + Number(s.minutes || 0),0);
  const reported = records.filter(r => r.completed).reduce((n,r) => n + Number(r.minutes || 0),0);
  const completed = records.filter(r => r.completed).length;
  const outcome = Boolean(b.dailyPlans[date]?.outcomeCompletedAt);
  const level = outcome ? 3 : minutes >= 25 || completed ? 2 : minutes >= 5 ? 1 : 0;
  return { date, minutes, reported, completed, outcome, level, records };
}
function renderLifeProgress() { return KryosUI.renders.run('progress',renderLifeProgressBase); }
function renderLifeProgressBase() {
  renderProgressDashboard();
}
document.addEventListener('input', e => {
  if(e.target.hasAttribute('data-journal-edit-text')){const edit=lifeEntryEdits.get(e.target.dataset.journalEditText);if(edit)edit.text=e.target.value;}
  if (e.target.id === 'life-draft') { lifeSaveDraft(e.target.form.elements.date.value,e.target.value); saveTasks(); document.querySelector('#life-draft-status').textContent = 'Draft saved on this device'; }
  if (e.target.id === 'life-search') {lifeTimelineQuery=e.target.value;document.querySelector('#life-timeline').innerHTML = lifeTimeline(lifeTimelineQuery);}
});
document.addEventListener('change', e => {
  if (e.target.dataset.lifeSchedule !== undefined) {
    const days=lifeStore().plannedDays; const day=Number(e.target.dataset.lifeSchedule);
    const store=lifeStore();
    store.plannedDays=e.target.checked?[...new Set([...days,day])]:days.filter(x=>x!==day);
    const from=toDateKey(addDays(new Date(),1));
    store.schedules=store.schedules.filter(s=>s.from!==from);
    store.schedules.push({from,days:[...store.plannedDays]});
    saveTasks(); renderLifeProgress();
  }
});
document.addEventListener('submit', e => {
  if(e.target.hasAttribute('data-journal-edit-form')){
    e.preventDefault();const id=e.target.dataset.journalEditForm,edit=lifeEntryEdits.get(id);if(!edit)return;
    try{const changed=lifeCorrectEntry(lifeStore(),id,edit.text,edit.originalText,edit.originalUpdatedAt);if(changed)saveTasks();lifeEntryEdits.delete(id);lifeNotice=changed?'Journal text corrected. Linked activity records were not changed.':'No text changes to save.';}
    catch(error){edit.error=error.message;}
    renderLifeJournal();return;
  }
  if (!e.target.id.startsWith('life-')) return;
  e.preventDefault(); const f=new FormData(e.target);
  try {
    if (e.target.id === 'life-containment-form') {
      const store=lifeStore(),date=toDateKey(),existing=innerCommandRecord(date);
      const next={date,status:'breach',boundary:String(f.get('boundary')),note:String(f.get('note')||'').trim(),updatedAt:new Date().toISOString()};
      if(existing)Object.assign(existing,next);else store.innerCommand.containmentDays.push(next);
      containmentDialogOpen=false;saveTasks();lifeNotice='Breach recorded without excuses. Return through the next right action.';
    }
    if (e.target.id === 'life-entry-form') { lifeCommit(validateLifeImport({version:1,id:createId(),date:f.get('date'),text:f.get('text'),records:[]})); lifeClearDraft(f.get('date')); saveTasks(); lifeNotice='Journal saved.'; }
    if (e.target.id === 'life-record-form') { const title=f.get('title').trim(); const kind=f.get('kind'); lifeCommit(validateLifeImport({version:1,id:createId(),date:f.get('date'),text:title,records:[{title,domain:f.get('domain'),kind,evidence:title,completed:kind==='activity',minutes:f.get('minutes')===''?null:Number(f.get('minutes'))}]})); lifeNotice='Record saved. No automatic VP for health or mood records.'; }
    if (e.target.id === 'life-import-form') { const candidate=validateLifeImport(JSON.parse(f.get('package'))); if(lifeStore().entries.some(x=>x.packageId===candidate.id))throw new Error('This package is already saved.'); lifePreview=candidate; lifeNotice='Review the proposed records below.'; }
  } catch(error) { lifeNotice=error.message; }
  renderLifeJournal();
});
document.addEventListener('click', async e => {
  const scope=e.target.closest('[data-life-scope]');
  if(scope){lifeTimelineScope=scope.dataset.lifeScope==='all'?'all':'day';renderLifeJournal();return;}
  const containment=e.target.closest('[data-containment]');
  if(containment){
    const store=lifeStore(),date=toDateKey(),status=containment.dataset.containment;
    if(status==='breach'){containmentDialogOpen=true;renderLifeJournal();setTimeout(()=>document.querySelector('#containment-dialog')?.showModal(),0);return;}
    if(status==='close'){document.querySelector('#containment-dialog')?.close();containmentDialogOpen=false;renderLifeJournal();return;}
    const existing=store.innerCommand.containmentDays.find(item=>item.date===date);
    const next={date,status,updatedAt:new Date().toISOString()};
    if(existing)Object.assign(existing,next);else store.innerCommand.containmentDays.push(next);
    saveTasks();lifeNotice=status==='kept'?'Containment recorded. Keep moving.':'Breach recorded without excuses. Return through the next right action.';renderLifeJournal();return;
  }
  const button=e.target.closest('[data-life]'); if(!button)return;
  const action=button.dataset.life;
  if(action==='edit'){const entry=lifeStore().entries.find(x=>x.id===button.dataset.id);if(entry&&!lifeEntryEdits.has(entry.id))lifeEntryEdits.set(entry.id,{text:entry.text,originalText:entry.text,originalUpdatedAt:entry.updatedAt||'',error:''});renderLifeJournal();document.querySelector('[data-journal-edit-text]')?.focus();return;}
  if(action==='edit-cancel'){lifeEntryEdits.delete(button.dataset.id);renderLifeJournal();return;}
  try {
    if(action==='approve' && lifePreview) {
      lifeCommit(lifePreview);lifePreview=null;lifeNotice='Import saved on this device. Records now appear in Progress.';
      if(!isDemoMode() && await getSupabaseSession()) {
        await pushToSupabase();
        lifeNotice=syncState.status==='connected'?'Import saved and synced to your personal cloud profile.':`Import saved locally. ${syncNotice}`;
      }
    }
    if(action==='cancel')lifePreview=null;
    if(action==='delete' && confirm('Delete this journal entry and its linked records?')) {const s=lifeStore();s.entries=s.entries.filter(x=>x.id!==button.dataset.id);s.records=s.records.filter(x=>x.entryId!==button.dataset.id);saveTasks();}
    if(action==='task') {const r=lifeStore().records.find(x=>x.id===button.dataset.id);if(r){r.completed=!r.completed;saveTasks();}}
    if(action==='day'){lifeSelectedDate=button.dataset.date;renderLifeProgress();return;}
  }catch(error){lifeNotice=error.message;}
  renderLifeJournal();
});
