const HABITS = new Set(['breakfast', 'lunch', 'dinner', 'protein', 'supplements', 'water', 'face-wash', 'moisturizer', 'serum', 'eye-cream', 'sunscreen', 'exercise', 'hair-care', 'groceries', '\u006e\u0061\u006d\u0061\u002d\u006a\u0061\u0070\u0061', '\u0067\u0069\u0074\u0061', '\u0063\u0068\u0061\u006c\u0069\u0073\u0061', '\u0061\u0064\u0069\u0074\u0079\u0061', 'meditation', 'pranayama']);
const DOMAINS = new Set(['Career', 'Personal tasks', 'Job applications', 'Skincare', 'Supplements', 'Food', 'Sleep', 'Mood', 'Movement', 'Spiritual practice', 'Relationships', 'Other']);
const PRIORITIES = new Set(['critical', 'important', 'normal']);
const TYPES = new Set(['journal.capture', 'evidence.record', 'rhythm.measure', 'rhythm.complete', 'rhythm.reopen', 'rhythm.count', 'action.create', 'action.complete', 'action.reopen', 'action.archive', 'career.progress', 'career.check.complete', 'career.check.reopen', 'inner_command.observe', 'money.statement.import', 'marketing.batch.import']);
import './commitment-core.js';
const COMMITMENT_TYPES = ['\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002e\u0063\u0079\u0063\u006c\u0065\u002e\u0073\u0074\u0061\u0072\u0074','\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002e\u0074\u0061\u0073\u006b\u002e\u0061\u0073\u0073\u0069\u0067\u006e','\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002e\u0070\u006c\u0061\u006e\u002e\u0065\u006d\u0070\u0074\u0079','\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002e\u0069\u0074\u0065\u006d\u002e\u0073\u0065\u0074','\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002e\u0074\u0061\u0073\u006b\u002e\u0070\u0072\u006f\u0067\u0072\u0065\u0073\u0073','\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002e\u0074\u0061\u0073\u006b\u002e\u0063\u006f\u0072\u0072\u0065\u0063\u0074','\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002e\u0062\u0072\u0065\u0061\u0063\u0068\u002e\u0072\u0065\u0063\u006f\u0072\u0064','\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002e\u0062\u0072\u0065\u0061\u0063\u0068\u002e\u0063\u006f\u0072\u0072\u0065\u0063\u0074','\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002e\u0062\u0072\u0065\u0061\u0063\u0068\u002e\u0072\u0065\u0063\u006f\u0076\u0065\u0072','\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002e\u0064\u0061\u0079\u002e\u0072\u0065\u0076\u0069\u0065\u0077','\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002eday.return'];
COMMITMENT_TYPES.forEach(type=>TYPES.add(type));
TYPES.add('marketing.stats.import'); TYPES.add('reward.work.record'); TYPES.add('reward.work.correct');
const BOUNDARIES = new Set(['astrology', 'social', 'information', 'validation']);
const MARKETING_STATUSES = new Set(['To review', 'Saved', 'Applied', 'Interview', 'Follow-up', 'Offer', 'Not selected', 'Keep for later', 'Archived', 'Verify details']);

function fail(message) { throw new Error(message); }
function dateIsValid(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}
function present(value, max) { return typeof value === 'string' && value.trim().length > 0 && value.length <= max; }
function sameText(haystack, needle) { return haystack.includes(needle); }
function clone(value) { return structuredClone(value || {}); }
function eventId(requestId, index) { return `${requestId}:${index}`; }
function completionLooksLikeIntentOrNegation(statement, quote) {
  const position = statement.indexOf(quote);
  const clause = statement.slice(Math.max(0, statement.lastIndexOf('.', position) + 1), position + quote.length).toLowerCase();
  return /\b(?:should|need to|have to|plan to|will|want to|hope to|going to|didn['’]t|did not|haven['’]t|have not|never)\b/.test(clause);
}
function actionLooksLikeUnfinishedCommitment(statement, quote) {
  const position = statement.indexOf(quote);
  const clause = statement.slice(Math.max(0, statement.lastIndexOf('.', position) + 1), position + quote.length).toLowerCase();
  const commitment = /\b(?:need to|have to|must|should|plan to|will|going to|remember to|follow up|ask|call|pay|complete|finish|buy)\b/.test(clause);
  const completed = /\b(?:did|finished|completed|paid|bought|called|worked|went|made|recorded|calculated|organized|cleaned|took|drank|ate|read)\b/.test(clause);
  return commitment && !completed;
}
function datedCompletion(localDate) { return `${localDate}T12:00:00.000Z`; }

function validateMarketingBatch(batch) {
  if (!batch || batch.format !== 'kryos-marketing-batch' || batch.version !== 1) fail('Marketing import must use KRYOS Marketing batch format version 1.');
  if (!present(batch.id, 120) || !/^[a-zA-Z0-9:_-]+$/.test(batch.id)) fail('Marketing batch needs a stable ID.');
  if (batch.name != null && !present(batch.name, 160)) fail('Marketing batch name must be 1 to 160 characters.');
  if (!Array.isArray(batch.roles) || batch.roles.length < 1 || batch.roles.length > 500) fail('Marketing batch must contain 1 to 500 job postings.');
  const ids = new Set();
  for (const role of batch.roles) {
    if (!role || !present(role.id, 180) || !present(role.company, 240) || !present(role.title, 240)) fail('Every Marketing posting needs a unique ID, company, and job title.');
    if (ids.has(role.id)) fail('Marketing posting IDs must be unique within the batch.');
    ids.add(role.id);
    if (role.source_url != null && role.source_url !== '') {
      if (!present(role.source_url, 2048)) fail('A job source URL is too long.');
      let url;
      try { url = new URL(role.source_url); } catch { fail('Job source URLs must be complete web links.'); }
      if (!['http:', 'https:'].includes(url.protocol)) fail('Job source URLs must use HTTP or HTTPS.');
    }
    if (role.application != null && (!role.application || typeof role.application !== 'object' || Array.isArray(role.application))) fail('Application details must be an object.');
    if (role.application?.status && !MARKETING_STATUSES.has(role.application.status)) fail('Unknown Marketing application status.');
    for (const field of ['responsibilities', 'requirements', 'unknown_information']) {
      if (role[field] != null && (!Array.isArray(role[field]) || role[field].length > 100 || !role[field].every(item => typeof item === 'string' && item.length <= 3000))) fail(`Marketing ${field} must be a list of up to 100 text items.`);
    }
    if (role.raw_description != null && (typeof role.raw_description !== 'string' || role.raw_description.length > 50000)) fail('A captured job description is too large.');
    if (JSON.stringify(role).length > 60000) fail('A single Marketing posting is too large.');
  }
  if (JSON.stringify(batch).length > 105000) fail('Marketing batch is too large to import in one request.');
}

export function validateRequest(request) {
  if (!request || request.schema_version !== 1) fail('Unsupported request schema.');
  if (!present(request.idempotency_key, 160) || !/^[a-zA-Z0-9:_-]+$/.test(request.idempotency_key)) fail('A stable idempotency key is required.');
  if (!dateIsValid(request.local_date)) fail('An explicit local date is required.');
  if (!present(request.timezone, 80)) fail('An IANA timezone is required.');
  try { new Intl.DateTimeFormat('en', { timeZone: request.timezone }); } catch { fail('Unknown timezone.'); }
  if (!present(request.raw_text, 100000)) fail('The original statement is required.');
  if (!Array.isArray(request.operations) || !request.operations.length || request.operations.length > 20) fail('Submit one to twenty operations.');
  const marketingOperations = request.operations.filter(operation => operation?.type === 'marketing.batch.import');
  if (marketingOperations.length && (request.operations.length !== 1 || marketingOperations.length !== 1)) fail('Import a Marketing batch as its own request.');
  for (const operation of request.operations) {
    if (!operation || !TYPES.has(operation.type)) fail('Unsupported operation.');
    if(operation.type==='marketing.stats.import'){
      const s=operation.summary,allowed=new Set(['date','workspaceId','revision','submittedCount']);
      if(!s||Object.keys(s).some(k=>!allowed.has(k))||s.date!==request.local_date||s.workspaceId!=='marketing-onedrive'||!Number.isSafeInteger(s.revision)||s.revision<0||!Number.isInteger(s.submittedCount)||s.submittedCount<0||s.submittedCount>10000)fail('Use a dated, stats-only Marketing snapshot. No job fields or attachments allowed.');
    }
    if(operation.type==='reward.work.record'&&(!['application-start','career-start','concept','practice','mock','articulation-small','articulation-medium','shift'].includes(operation.kind)||!present(operation.title,300)||!present(operation.source_id,180)||completionLooksLikeIntentOrNegation(request.raw_text,operation.evidence_quote)))fail('A reward work record needs explicit action evidence, a supported kind and stable source ID.');
    if(operation.type==='reward.work.correct'&&(!present(operation.source_id,180)||!present(operation.reason,300)))fail('Use the exact work source ID and correction reason.');
    if (operation.type === '\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002e\u0074\u0061\u0073\u006b\u002e\u0070\u0072\u006f\u0067\u0072\u0065\u0073\u0073' && operation.value > 0 && completionLooksLikeIntentOrNegation(request.raw_text, operation.evidence_quote)) fail('Task progress needs evidence of completed work, not an intention.');
    if (!present(operation.evidence_quote, 1000) || !sameText(request.raw_text, operation.evidence_quote)) fail('Each operation needs an exact excerpt from the original statement.');
    if ((operation.type === '\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002eday.return' || (COMMITMENT_TYPES.includes(operation.type) && operation.type.endsWith('\u0073\u0065\u0074') && operation.value === 'kept')) && completionLooksLikeIntentOrNegation(request.raw_text, operation.evidence_quote)) fail('This update needs evidence of a completed action.');
    if (['evidence.record', 'rhythm.complete', 'rhythm.count', 'action.complete', 'career.progress', 'career.check.complete'].includes(operation.type) && completionLooksLikeIntentOrNegation(request.raw_text, operation.evidence_quote)) fail('This sounds like an intention or negation. Review before recording completion.');
    if (operation.type === 'journal.capture' && !present(operation.text, 100000)) fail('Journal text is required.');
    if (operation.type === 'marketing.batch.import') validateMarketingBatch(operation.batch);
    if (operation.recovery_note && (operation.type !== 'inner_command.observe' || !present(operation.recovery_note, 400) || !sameText(request.raw_text, operation.recovery_note) || completionLooksLikeIntentOrNegation(request.raw_text, operation.recovery_note))) fail('Return evidence needs an exact completed-action excerpt.');
    if (operation.type === 'evidence.record') {
      if (!present(operation.title, 300) || !DOMAINS.has(operation.domain)) fail('Dated activity evidence needs a title and known domain.');
      if (operation.importance && !PRIORITIES.has(operation.importance)) fail('Unknown evidence importance.');
    }
    if (operation.type.startsWith('rhythm.')) {
      if (!HABITS.has(operation.habit_key)) fail('Unknown Rhythm habit.');
      if (operation.type === 'rhythm.measure' && operation.habit_key !== 'water') fail('Only water is measurable in this release.');
      if (operation.type !== 'rhythm.measure' && operation.habit_key === 'water') fail('Water needs a litre value.');
      if (operation.type === 'rhythm.measure' && (typeof operation.value !== 'number' || !Number.isFinite(operation.value) || operation.value < 0 || operation.value > 24 || operation.unit !== 'L')) fail('Water must be 0 to 24 L.');
      if (operation.type === 'rhythm.count' && (!Number.isInteger(operation.value) || operation.value < 0 || operation.value > 12)) fail('Rhythm count must be a whole number from 0 to 12.');
    }
    if (operation.type === 'action.create') {
      if (!present(operation.title, 180) || !DOMAINS.has(operation.domain)) fail('An action needs a title and known domain.');
      if (operation.priority && !PRIORITIES.has(operation.priority)) fail('Unknown action priority.');
      if (operation.deadline && !dateIsValid(operation.deadline)) fail('Invalid action deadline.');
      if (!actionLooksLikeUnfinishedCommitment(request.raw_text, operation.evidence_quote)) fail('Action creation needs explicit unfinished commitment evidence. Record past activity as journal evidence instead.');
    }
    if (operation.type === 'action.complete' || operation.type === 'action.reopen' || operation.type === 'action.archive') {
      if (!present(operation.action_id, 180)) fail('Use the exact action ID.');
    }
    if (operation.type === 'career.progress' && (!present(operation.title, 300) || !Number.isInteger(operation.count) || operation.count < 1 || operation.count > 100)) fail('Career progress needs a title and count from 1 to 100.');
    if (['career.check.complete', 'career.check.reopen'].includes(operation.type) && !present(operation.check_id, 180)) fail('Use the exact career checklist ID.');
    if (operation.type === 'inner_command.observe') {
      if (!present(operation.note, 500)) fail('An observation note is required.');
      if (operation.boundary && !BOUNDARIES.has(operation.boundary)) fail('Unknown Inner Command boundary.');
      if (operation.severity && !['notice', 'drift', 'breach'].includes(operation.severity)) fail('Inner Command severity must be notice, drift, or breach.');
      if (operation.duration_minutes != null && (!Number.isInteger(operation.duration_minutes) || operation.duration_minutes < 0 || operation.duration_minutes > 1440)) fail('Drift duration must be a whole number from 0 to 1440 minutes.');
    }
    if (operation.type === 'money.statement.import') {
      if (!dateIsValid(operation.cycle_start) || !dateIsValid(operation.cycle_close)) fail('Statement cycle dates are required.');
      if (operation.payment_due_date && !dateIsValid(operation.payment_due_date)) fail('Invalid payment due date.');
      const span = Math.round((Date.parse(operation.cycle_close) - Date.parse(operation.cycle_start)) / 86400000) + 1;
      if (span < 1 || span > 45) fail('Statement cycle must be 1 to 45 days.');
      for (const key of ['closing_balance_cents', 'minimum_due_cents', 'purchase_interest_cents', 'promo_interest_cents', 'purchase_apr_basis_points', 'promo_apr_basis_points', 'balance_subject_to_interest_cents']) {
        if (!Number.isInteger(operation[key]) || operation[key] < 0) fail('Statement amounts and rates must be non-negative integers.');
      }
      if (!present(operation.source_statement_hash, 128) || !/^[a-f0-9]{64}$/i.test(operation.source_statement_hash)) fail('A SHA-256 statement fingerprint is required.');
    }
  }
  return request;
}

export function projectRequest(request, taskPayload, careerPayload, now = new Date().toISOString(), marketingPayload = {}) {
  validateRequest(request);
  const tasks = clone(taskPayload);
  const career = clone(careerPayload);
  const marketing = clone(marketingPayload);
  marketing.batches ||= [];
  const life = tasks.life ||= { version: 1, entries: [], records: [], actions: [] };
  life.entries ||= []; life.records ||= []; life.actions ||= [];
  const rhythm = tasks.rhythm ||= { version: 1, events: [], settings: {} };
  rhythm.events ||= [];
  const money = tasks.money ||= { version: 1 };
  money.statementCycles ||= [];
  career.activityLog ||= [];
  const effects = [];
  const events = [];
  let tasksChanged = false;
  let careerChanged = false;
  let marketingChanged = false;
  request.operations.forEach((operation, index) => {
    const id = eventId(request.idempotency_key, index);
    const date = request.local_date;
    const evidence = operation.evidence_quote;
    if(['marketing.stats.import','reward.work.record'].includes(operation.type)&&date>globalThis.KryosCommitment.today(now))fail('Future work cannot earn rewards.');
    switch (operation.type) {
      case 'marketing.stats.import': {
        life.marketingSummaries ||= []; const summary=operation.summary;
        const old=life.marketingSummaries.find(s=>s.date===date&&s.workspaceId===summary.workspaceId);
        if(old&&(summary.revision<old.revision||summary.revision===old.revision&&summary.submittedCount!==old.submittedCount))fail('This Marketing summary is stale or conflicts with the same source revision.');
        if(old)Object.assign(old,summary,{receivedAt:now});else life.marketingSummaries.push({...summary,receivedAt:now});
        effects.push({area:'Rewards',result:summary.submittedCount+' submitted applications recorded as stats only'});tasksChanged=true;break;
      }
      case 'reward.work.record': {
        life.rewardEvents ||= [];const old=life.rewardEvents.find(e=>e.sourceId===operation.source_id);
        if(old&&(old.date!==date||old.kind!==operation.kind||old.title!==operation.title))fail('Work source ID was reused for different evidence.');
        if(!old)life.rewardEvents.push({id,sourceId:operation.source_id,date,kind:operation.kind,title:operation.title,completed:true,recordedAt:now});
        effects.push({area:'Rewards',result:'Specific work evidence recorded'});tasksChanged=true;break;
      }
      case 'reward.work.correct': {
        const old=(life.rewardEvents||[]).find(e=>e.sourceId===operation.source_id);if(!old)fail('Work evidence not found.');
        old.voidedAt=now;old.correctionReason=operation.reason;
        effects.push({area:'Rewards',result:'Mistaken work evidence excluded; history retained'});tasksChanged=true;break;
      }
      case '\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002e\u0063\u0079\u0063\u006c\u0065\u002e\u0073\u0074\u0061\u0072\u0074':
      case '\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002e\u0074\u0061\u0073\u006b\u002e\u0061\u0073\u0073\u0069\u0067\u006e':
      case '\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002e\u0070\u006c\u0061\u006e\u002e\u0065\u006d\u0070\u0074\u0079':
      case '\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002e\u0069\u0074\u0065\u006d\u002e\u0073\u0065\u0074':
      case '\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002e\u0074\u0061\u0073\u006b\u002e\u0070\u0072\u006f\u0067\u0072\u0065\u0073\u0073':
      case '\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002e\u0074\u0061\u0073\u006b\u002e\u0063\u006f\u0072\u0072\u0065\u0063\u0074':
      case '\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002e\u0062\u0072\u0065\u0061\u0063\u0068\u002e\u0072\u0065\u0063\u006f\u0072\u0064':
      case '\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002e\u0062\u0072\u0065\u0061\u0063\u0068\u002e\u0063\u006f\u0072\u0072\u0065\u0063\u0074':
      case '\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002e\u0062\u0072\u0065\u0061\u0063\u0068\u002e\u0072\u0065\u0063\u006f\u0076\u0065\u0072':
      case '\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002eday.return':
      case '\u0073\u0061\u0064\u0068\u0061\u006e\u0061\u002e\u0064\u0061\u0079\u002e\u0072\u0065\u0076\u0069\u0065\u0077': {
        const receipt=globalThis.KryosCommitment.apply(life,operation,date,now,id);
        effects.push({area:'Inner Command',result:`${date}: ${receipt.result}`,revision:receipt.revision});
        tasksChanged=true;break;
      }
      case 'journal.capture':
        life.entries.push({ id, packageId: id, date, text: operation.text.trim(), createdAt: now, source: 'assistant' });
        effects.push({ area: 'Journal', result: 'Entry saved' }); tasksChanged = true; break;
      case 'evidence.record':
        life.records.push({ id, entryId: null, date, title: operation.title.trim(), domain: operation.domain, kind: 'activity', evidence, minutes: Number.isFinite(operation.minutes) ? Math.max(0, Math.min(1440, operation.minutes)) : null, completed: true, effort: operation.importance === 'critical' ? 3 : operation.importance === 'important' ? 2 : 1, importance: operation.importance || 'normal', sourceRef: `evidence:${id}`, source: 'assistant' });
        effects.push({ area: 'Evidence', result: 'Dated activity recorded without creating a commitment' }); tasksChanged = true; break;
      case 'rhythm.measure':
      case 'rhythm.complete':
      case 'rhythm.count':
      case 'rhythm.reopen': {
        const value = operation.type === 'rhythm.complete' ? 1 : operation.type === 'rhythm.reopen' ? 0 : operation.value;
        const existing = rhythm.events.find(item => item.date === date && item.habitId === operation.habit_key);
        const next = { id: existing?.id || id, date, habitId: operation.habit_key, value, unit: operation.habit_key === 'water' ? 'L' : 'completion', source: `assistant:${id}`, updatedAt: now };
        if (existing) Object.assign(existing, next); else rhythm.events.push(next);
        effects.push({ area: 'Rhythm', result: operation.habit_key === 'water' ? `${value} L recorded` : `${operation.habit_key} ${value ? 'recorded' : 'reopened'}` }); tasksChanged = true; break;
      }
      case 'action.create':
        life.actions.push({ id, externalId: id, title: operation.title.trim(), nextAction: String(operation.next_action || '').slice(0, 240), domain: operation.domain, priority: operation.priority || 'normal', deadline: operation.deadline || '', status: 'open', createdAt: now, updatedAt: now, completedAt: null });
        effects.push({ area: 'Actions', result: 'Action created' }); tasksChanged = true; break;
      case 'action.complete':
      case 'action.reopen':
      case 'action.archive': {
        const matching = life.actions.filter(item => item.id === operation.action_id || item.externalId === operation.action_id);
        if (matching.length !== 1) fail('Action ID is missing or ambiguous.');
        const action = matching[0];
        const nextStatus = operation.type === 'action.complete' ? 'done' : operation.type === 'action.archive' ? 'archived' : 'open';
        if (action.status !== nextStatus) {
          action.status = nextStatus;
          action.completedAt = nextStatus === 'done' ? datedCompletion(date) : null;
          action.updatedAt = now;
          if (life.s\u0061dhana) globalThis.KryosCommitment.actionChanged(life,action,date,now);
          tasksChanged = true;
        }
        effects.push({ area: 'Actions', result: action.status === 'done' ? 'Action completed' : action.status === 'archived' ? 'Action removed from vault' : 'Action reopened' }); break;
      }
      case 'career.progress':
        life.records.push({ id, entryId: null, date, title: `${operation.title.trim()} (${operation.count})`, domain: 'Career', kind: 'activity', evidence, minutes: null, completed: true, effort: Math.min(5, operation.count), sourceRef: `journal:${id}` });
        effects.push({ area: 'Career', result: `${operation.count} recorded` }); tasksChanged = true; break;
      case 'career.check.complete':
      case 'career.check.reopen': {
        const matches = [];
        for (const roadmap of career.roadmaps || []) for (const module of roadmap.modules || []) for (const topic of module.topics || []) for (const check of topic.checklist || []) if (check.id === operation.check_id) matches.push({ roadmap, module, topic, check });
        if (matches.length !== 1) fail('Career checklist ID is missing or ambiguous.');
        const { roadmap, module, topic, check } = matches[0];
        const completed = operation.type === 'career.check.complete';
        if (completed && !check.done) {
          check.done = true;
          check.completedAt = now;
          career.activityLog.push({ id, date, checkId: check.id, checkText: check.text, topicId: topic.id, topicTitle: topic.title, moduleId: module.id, moduleTitle: module.title, roadmapId: roadmap.id, roadmapTitle: roadmap.title, createdAt: now, source: 'assistant' });
          careerChanged = true;
        }
        if (!completed && check.done) {
          check.done = false;
          check.completedAt = null;
          career.activityLog = career.activityLog.filter(item => item.checkId !== check.id);
          careerChanged = true;
        }
        effects.push({ area: 'Career', result: completed ? 'Checklist item complete' : 'Checklist item reopened' }); break;
      }
      case 'inner_command.observe':
        life.records.push({ id, entryId: null, date, title: operation.note.trim(), domain: 'Mood', kind: 'observation', evidence, minutes: null, completed: false, effort: 0, sourceRef: '' });
        if (operation.boundary) {
          const records = life.innerCommand ||= { covenant: { startDate: '2026-09-26', endDate: '2026-11-12', days: 48, title: '48-Day Commitment Cycle' }, containmentDays: [] };
          records.containmentDays ||= [];
          const existing = records.containmentDays.find(item => item.date === date);
          const next = {
            date,
            status: operation.severity === 'breach' ? 'breach' : 'drift',
            boundary: operation.boundary,
            boundaries: [...new Set([...(existing?.boundaries || []), operation.boundary])],
            note: operation.note.trim(),
            returned: operation.returned === true,
            ...(operation.recovery_note ? { recoveryNote: operation.recovery_note.trim() } : {}),
            durationMinutes: operation.duration_minutes ?? null,
            updatedAt: now,
            source: `assistant:${id}`,
          };
          if (existing) Object.assign(existing, next); else records.containmentDays.push(next);
        }
        effects.push({ area: 'Inner Command', result: 'Observation recorded' }); tasksChanged = true; break;
      case 'money.statement.import': {
        const next = {
          id, cycleStart: operation.cycle_start, cycleClose: operation.cycle_close,
          paymentDueDate: operation.payment_due_date || '', closingBalanceCents: operation.closing_balance_cents,
          minimumDueCents: operation.minimum_due_cents, purchaseInterestCents: operation.purchase_interest_cents,
          promoInterestCents: operation.promo_interest_cents, purchaseAprBasisPoints: operation.purchase_apr_basis_points,
          promoAprBasisPoints: operation.promo_apr_basis_points, balanceSubjectToInterestCents: operation.balance_subject_to_interest_cents,
          sourceStatementHash: operation.source_statement_hash.toLowerCase(), source: 'assistant-statement', importedAt: now,
        };
        const existing = money.statementCycles.find(item => item.sourceStatementHash === next.sourceStatementHash);
        if (existing) Object.assign(existing, next, { id: existing.id }); else money.statementCycles.push(next);
        effects.push({ area: 'Money', result: `Statement cycle ${operation.cycle_close} imported` }); tasksChanged = true; break;
      }
      case 'marketing.batch.import': {
        const batch = operation.batch;
        if (marketing.batches.some(item => item.id === batch.id)) fail('That Marketing batch ID already exists. Retry the original request or use a new batch ID.');
        const knownIds = new Set(marketing.batches.flatMap(item => (item.roles || []).map(role => role.id)));
        const importedRoles = batch.roles.map(role => {
          let roleId = role.id;
          if (knownIds.has(roleId)) roleId = `${batch.id}-${role.id}`;
          let suffix = 2;
          while (knownIds.has(roleId)) roleId = `${batch.id}-${role.id}-${suffix++}`;
          knownIds.add(roleId);
          return {
            ...role,
            id: roleId,
            application: {
              status: 'To review', applied_date: '', resume_version: '', contact_email: '',
              contact_phone: '', linkedin_url: '', notes: '', ...(role.application || {}),
            },
          };
        });
        marketing.batches.unshift({
          id: batch.id,
          name: batch.name || 'Imported job batch',
          importedAt: now,
          demo: Boolean(batch.demo),
          roles: importedRoles,
        });
        marketing.meta = { ...(marketing.meta || {}), updatedAt: now };
        effects.push({ area: 'Marketing', result: `${importedRoles.length} job postings imported` });
        marketingChanged = true;
        break;
      }
    }
    events.push({ id, type: operation.type, date, evidence_quote: evidence, payload: operation });
  });
  if (tasksChanged) tasks.meta = { ...(tasks.meta || {}), updatedAt: now };
  if (careerChanged) career.meta = { ...(career.meta || {}), updatedAt: now };
  return { tasks, career, marketing, events, effects, tasksChanged, careerChanged, marketingChanged };
}
