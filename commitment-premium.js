/* Daily command presentation; uses the existing shared battle engine. */
if(typeof KryosUI!=='undefined')KryosUI.claim('inner-command.view','commitment-premium.js',["commitment-premium.css"]);
const commandPreviousNextStep = typeof renderInnerCommandNextStep === 'function' ? renderInnerCommandNextStep : null;
if (commandPreviousNextStep) renderInnerCommandNextStep = () => '';
let commandOpenPanels = new Set(['command-guidance']);
const commandFormDrafts = new Map();
let commandSubmittedForm = '';
const commandFocusedTasks = new Map();
function commandDateLabel(date) {return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US',{timeZone:'UTC',weekday:'long',month:'long',day:'numeric'});}
function renderCommandResume(items, day, next, future, dayNumber) {
  const practice = items.find(item => item.type === 'practice' && day.items[item.id] !== 'kept');
  const action = future || dayNumber === 0
    ? '<a href="#command-add-task" data-command-jump="command-add-task">Plan a commitment</a>'
    : practice
      ? `<label class="command-check"><input type="checkbox" data-commitment-item="${escapeHtml(practice.id)}"><span>${escapeHtml(practice.label)}</span></label>`
      : next
        ? `<a href="#command-must-do" data-command-jump="command-must-do">${escapeHtml(next.title)}</a>`
        : '<p>Practice recorded. You can add another commitment below.</p>';
  return `<section class="command-paper command-resume" aria-label="Next step">
    <div><h2>${future || dayNumber === 0 ? 'Plan this day' : 'Your next step'}</h2>${action}</div>
    <a href="#command-guide" data-command-jump="command-guide">Open the Guide</a>
  </section>`;
}
document.addEventListener('click', event => {
  const link = event.target.closest('[data-command-jump]');
  if (!link) return;
  const target = document.getElementById(link.dataset.commandJump);
  if (!target) return;
  event.preventDefault();
  if (target.tagName === 'DETAILS') target.open = true;
  target.scrollIntoView({block: 'nearest'});
  target.querySelector('.is-next input, input, select, summary, [tabindex="-1"]')?.focus({preventScroll: true});
});
function renderInnerCommandPurpose() {
  const program = commitmentLife().innerCommand?.activeProgram;
  const promise = typeof program?.promise === "string" && program.promise.trim() ? program.promise : "I will take one deliberate step today and record what I completed.";
  const date=commitmentSelected(),n=KryosCommitment.number(date);
  return `<header class="command-premium-title"><div><p class="section-kicker">INNER COMMAND / COMMITMENT CYCLE</p><h1>${date<KryosCommitment.today()?"Review that day's promise.":date>KryosCommitment.today()?"Prepare your commitments.":"Keep today's promise."}</h1><p>${date===KryosCommitment.cycle.dayZero?'Preparation':date<KryosCommitment.cycle.startDate||date>KryosCommitment.cycle.endDate?'Outside current cycle':`Day ${n} of ${KryosCommitment.cycle.days}`} · ${escapeHtml(commandDateLabel(date))}</p></div><button type="button" class="secondary-button command-date-picker" data-command-date-focus>Change day ↑</button></header><section class="command-premium-purpose"><p class="section-kicker">MY PROMISE</p><p>${escapeHtml(promise)}</p></section>`;
}
function commandJourneyModel(life, today) { return KryosCommitment.journey(life, today).days; }
let commandJourneyScope = 'full';
function renderCommandJourney(life, selected, today) {
  const engine = KryosCommitment;
  const checkpoint = engine.cycle.commitmentDays || engine.cycle.days;
  const phases = engine.cycle.phases?.length ? engine.cycle.phases : [{first:1,last:engine.cycle.days}];
  const days = commandJourneyModel(life, today).map(day => ({
    ...day,
    displayState: KryosDailyPresentation.journeyState(day,
      typeof KryosDayReview !== 'undefined' && day.date < today && day.number <= checkpoint
        ? KryosDayReview.model(life,day.date) : null)
  }));
  const labels = {won:'Won','not-won':'Not won','awaiting-review':'Awaiting review','in-progress':'In progress',upcoming:'Upcoming',unrecorded:'Not recorded',revised:'Edited · review again',recorded:'Practice recorded'};
  const symbols = {won:'✓','not-won':'×','awaiting-review':'?','in-progress':'●',upcoming:'—',unrecorded:'○',revised:'↻',recorded:'✓'};
  const closed = days.filter(day => day.date < today);
  const firstWindow = closed.filter(day => day.number <= checkpoint);
  const wins = firstWindow.filter(day => day.displayState === 'won').length;
  const losses = firstWindow.filter(day => day.displayState === 'not-won').length;
  const recorded = closed.filter(day => life.s\u0061dhana?.days?.[day.date]?.revision > 0).length;
  const report = `<section class="command-program-report" aria-label="Checkpoint report">
    <div><strong>${closed.length} / ${days.length}</strong><span>Operating days elapsed</span></div>
    <div><strong>${wins} won · ${losses} not won</strong><span>${firstWindow.length-wins-losses} without a confirmed result</span></div>
    <div><strong>${recorded}</strong><span>Past days with recorded evidence</span></div>
  </section>`;
  const firstOnly = commandJourneyScope === 'checkpoint';
  return `<section class="command-paper command-journey-map" aria-label="Program journey">
    <header><div><h2>Journey</h2><p>${commandDateLabel(engine.cycle.startDate)} – ${commandDateLabel(engine.cycle.endDate)}</p></div>
    ${checkpoint < days.length ? `<div class="command-journey-filters" aria-label="Journey range"><button type="button" class="secondary-button" data-journey-range="full" aria-pressed="${!firstOnly}">All ${days.length} days</button><button type="button" class="secondary-button" data-journey-range="checkpoint" aria-pressed="${firstOnly}">First ${checkpoint} days</button></div>` : ''}</header>
    ${report}
    ${phases.map(phase => `<section data-journey-phase="${phase.first}" ${firstOnly&&phase.first>checkpoint?'hidden':''}><h3>${escapeHtml(phase.name||'Program')} · Days ${phase.first}–${phase.last}</h3>
      <div class="commitment-calendar">${days.filter(day => day.number>=phase.first && day.number<=phase.last).map(day => {
        const milestone = day.number===checkpoint ? 'Commitment checkpoint' : day.number===days.length ? 'Final day' : day.number===phase.last ? 'Phase review' : '';
        const label = `Day ${day.number}, ${commandDateLabel(day.date)}, ${labels[day.displayState]||'Not recorded'}${milestone?', '+milestone:''}`;
        return `<button type="button" class="${day.state} display-${day.displayState} ${selected===day.date?'is-selected':''}" data-commitment-day="${day.date}" data-journey-number="${day.number}" ${firstOnly&&day.number>checkpoint?'hidden':''} aria-current="${day.date===today?'date':'false'}" aria-pressed="${selected===day.date}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}"><span>${day.number}${milestone?' ★':''}</span><small class="command-journey-date" aria-hidden="true">${day.date.slice(5).replace('-','/')}</small><small aria-hidden="true">${symbols[day.displayState]||'○'}${day.recovered?' ↗':''}</small></button>`;
      }).join('')}</div></section>`).join('')}
    <div class="command-legend"><span>★ Milestone</span><span>✓ Won or practice recorded</span><span>× Not won</span><span>○ Not recorded</span><span>? Awaiting review</span><span>↻ Edited</span><span>● In progress</span><span>— Upcoming</span><span>↗ Return recorded</span></div>
  </section>`;
}
document.addEventListener('click', event => {
  const filter = event.target.closest('[data-journey-range]');
  if (!filter) return;
  commandJourneyScope = filter.dataset.journeyRange;
  const firstOnly = commandJourneyScope === 'checkpoint';
  const limit = KryosCommitment.cycle.commitmentDays || KryosCommitment.cycle.days;
  const journey = filter.closest('.command-journey-map');
  journey.querySelectorAll('[data-journey-range]').forEach(button =>
    button.setAttribute('aria-pressed', String(button === filter)));
  journey.querySelectorAll('[data-journey-phase], [data-journey-number]').forEach(element => {
    element.hidden = firstOnly && Number(element.dataset.journeyPhase || element.dataset.journeyNumber) > limit;
  });
});
function renderCommandGuide() {
  const guide = commitmentLife().innerCommand?.activeProgram?.guide;
  const labels = ["Intention", "Knowledge", "Action", "Practice"].map((label,index) =>
    escapeHtml(typeof guide?.triangle?.[index] === "string" ? guide.triangle[index] : label));
  const path = [["▤","Learn","Acquire meaningful knowledge."],["◇","Organize","Organize and apply that knowledge."],["↗","Build","Build and execute."],["↻","Refine","Repeat, test and refine."],["✦","Deliver","Deliver something valuable to others."],["☉","Own the result","Accept responsibility for the result."]];
  const notes = [["Mental strength","Where did you spend less time in repetitive thinking?"],["Emotional strength","When did you handle uncertainty without seeking reassurance?"],["Discipline","Which commitments did you complete on time?"],["Physical strength","Where did you see better fitness or more controlled responses?"],["Professional strength","What did you build, submit, or finish?"],["Relationship maturity","When did you communicate with more attention, warmth, or respect?"]];
  return `<section id="command-guide" class="command-guide command-visual-guide" aria-label="Practice Guide">
    <figure class="command-visual-panel command-visual-triangle" tabindex="-1">
      <h2>Intention, knowledge, and action</h2>
      <div class="command-triangle-stage">
        <svg viewBox="0 0 600 380" preserveAspectRatio="none" aria-hidden="true">
          <path class="command-triangle-fill" d="M300 15 72 341h456Z"/>
          <path class="command-triangle-outline" d="M300 15 72 341h456Z"/>
          <g class="command-triangle-halos"><circle cx="300" cy="15" r="14"/><circle cx="72" cy="341" r="14"/><circle cx="528" cy="341" r="14"/></g>
          <g class="command-triangle-nodes"><circle cx="300" cy="15" r="8"/><circle cx="72" cy="341" r="8"/><circle cx="528" cy="341" r="8"/></g>
        </svg>
        <div class="command-triangle-label command-triangle-top"><strong>${labels[0]}</strong><span>Right intention</span></div>
        <div class="command-triangle-medallion"><strong>${labels[3]}</strong><span>${guide?.triangle?.[3] ? 'Integrated ' + escapeHtml(guide?.triangle?.[0]?.split(' ').at(-1) || 'practice') : "Integrated practice"}</span></div>
        <div class="command-triangle-label command-triangle-left"><strong>${labels[1]}</strong><span>Right knowledge</span></div>
        <div class="command-triangle-label command-triangle-right"><strong>${labels[2]}</strong><span>Right action</span></div>
      </div>
    </figure>
    <section class="command-visual-panel command-visual-sequence">
      <h2>From learning to delivery</h2>
      <ol>${path.map(([icon,title,detail],index)=>`<li><span class="command-sequence-icon" aria-hidden="true">${icon}</span><strong>${typeof guide?.path?.[index] === 'string' ? escapeHtml(guide.path[index]) : title}</strong><p>${detail}</p>${index<path.length-1?'<span class="command-sequence-arrow" aria-hidden="true">↓</span>':''}</li>`).join('')}</ol>
    </section>
    <details class="command-paper"><summary>Phase review prompts</summary>
      <div class="command-guide-notes">${notes.map(([title,detail])=>`<article><h4>${title}</h4><p>${detail}</p></article>`).join('')}</div>
      <p>On the final day, review what changed and choose what to carry forward.</p>
    </details>
  </section>`;
}
function commandTaskCard(task,life,date,future,nextId) {
  const done=KryosCommitment.taskComplete(task,life,date),value=task.progress?.value||0;
  return `<article class="command-task ${task.id===nextId?'is-next ':''}${done?'is-complete':''}">${task.id===nextId?'<span class="command-task-kicker">ONE NEXT ACTION</span>':''}<label class="command-check"><input type="checkbox" data-commitment-task="${escapeHtml(task.id)}" ${done?'checked':''} ${future?'disabled':''}><span>${escapeHtml(task.title)}</span></label>${task.kind==='quantity'?`<div class="command-quantity"><label><span>Completed total</span><span class="command-stepper"><button type="button" data-command-step="-1" data-task-id="${escapeHtml(task.id)}" ${future||value===0?'disabled':''} aria-label="Decrease ${escapeHtml(task.title)} total">−</button><input type="number" min="0" max="100000" value="${value}" data-commitment-count="${escapeHtml(task.id)}" ${future?'disabled':''} aria-label="Completed total for ${escapeHtml(task.title)}"><button type="button" data-command-step="1" data-task-id="${escapeHtml(task.id)}" ${future||value>=100000?'disabled':''} aria-label="Increase ${escapeHtml(task.title)} total">＋</button></span></label><span class="command-quantity-target">of ${task.target}</span></div><progress max="${task.target}" value="${Math.min(value,task.target)}" aria-label="${escapeHtml(task.title)} progress"></progress><div class="command-task-meta"><span>${Math.max(0,task.target-value)} remaining</span><span>Shared with Actions</span></div>`:'<p class="command-task-meta">One completion check · shared with Actions</p>'}${!done&&task.id!==nextId?`<button type="button" class="command-focus-button" data-command-focus="${escapeHtml(task.id)}">Focus on this</button>`:''}<details id="command-task-${escapeHtml(task.id)}" class="command-task-options"><summary>Task options</summary><button type="button" data-commitment-correct="${escapeHtml(task.id)}">Correct target</button><button type="button" data-page="actions">Open Actions</button></details></article>`;
}
KryosUI.renders.setBase('command','command.reading',renderCommandReading);
function commandDraftKey(date){return JSON.stringify([typeof accountMode==='string'?accountMode:'personal',typeof syncState==='object'?syncState.userId||'':'',date]);}
function renderCommandRelatedActivity(life, date, today) {
  if (typeof collectProgressEvidence !== 'function' ||
      typeof taskState === 'undefined' || typeof careerState === 'undefined') return '';
  const evidence = collectProgressEvidence(life, taskState, careerState, today)
    .filter(row => row.date === date);
  const rhythm = evidence.filter(row => row.source === 'Rhythm');
  const career = evidence.filter(row => row.source === 'Career');
  const marketing = (life.marketingSummaries || []).find(row =>
    row.date === date && row.workspaceId === 'marketing-onedrive');
  const list = rows => rows.length
    ? `<ul>${rows.map(row => `<li>${escapeHtml(row.title)}</li>`).join('')}</ul>`
    : '<p>No activity recorded</p>';
  return `<details class="command-paper" id="command-related-activity">
    <summary>Related activity for this day</summary>
    <h3>Rhythm</h3>${list(rhythm)}
    <h3>Career</h3>${list(career)}
    <h3>Marketing</h3><p>${marketing ? `${Number(marketing.submittedCount)} submitted · approved summary` : 'No approved summary'}</p>
    <p>These records are shown for context. Your verdict uses the commitments and requirements for this day.</p>
  </details>`;
}
function renderCommandReading() {
  commitmentLife();
  const selected=commitmentSelected();if(selected<KryosCommitment.cycle.dayZero||selected>KryosCommitment.cycle.endDate){
    return '<section class="command-paper"><h2>No battle in this cycle for the selected day</h2><p>Choose a day within the program to review its battle. Other dated records remain available.</p></section>' + renderCommandGuide() + renderCommandJourney(commitmentLife(), selected, KryosCommitment.today());
  };
  const life=commitmentLife(),date=commitmentSelected(),today=KryosCommitment.today(),d=KryosCommitment.day(life,date),result=KryosCommitment.evaluate(life,date),n=KryosCommitment.number(date),future=date>today;
  const items=KryosCommitment.items.filter(i=>i.type!=='guidance'),confirmed=items.filter(i=>!!d.items[i.id]).length,next=d.tasks.find(t=>t.id===commandFocusedTasks.get(date)&&!KryosCommitment.taskComplete(t,life,date))||d.tasks.find(t=>!KryosCommitment.taskComplete(t,life,date));
  const pending=d.tasks.filter(t=>!KryosCommitment.taskComplete(t,life,date)),completed=d.tasks.filter(t=>KryosCommitment.taskComplete(t,life,date));
  const actions=life.actions.filter(a=>a.status!=='archived'&&!d.tasks.some(t=>t.actionId===a.id)),incidents=d.breaches.filter(b=>!b.correctedAt);
  const states={preparation:'Preparation',open:future?'Planned day':date<today?'Awaiting review':'Battle open',won:'Battle won','not-won':'Battle not won'};
  return `<section class="command-premium-workspace" data-command-date="${date}" data-command-scope="${escapeHtml(commandDraftKey(date))}"><div class="command-feedback" role="status">${escapeHtml(lifeNotice||'')}</div>
    ${n===0?`<div class="command-preparation"><div><strong>Read the promise. Prepare the first day.</strong><p>${escapeHtml(commandDateLabel(KryosCommitment.cycle.startDate))} begins the program.</p></div><button type="button" class="primary-button" data-command-plan-first>Plan Day 1</button></div>`:''}
    ${renderCommandResume(items,d,next,future,n)}
    <div class="command-premium-grid"><section id="command-must-do" class="command-paper command-must-do"><header><div><p class="section-kicker">${future?'PLAN YOUR COMMITMENTS':date<today?'YOUR RECORDED COMMITMENTS':'TURN THE PROMISE INTO ACTION'}</p><h2>${date<today?"That day's must-do":future?'Plan your must-do':"Today's must-do"}</h2></div><span>${result.complete} / ${result.total} complete</span></header><p class="command-must-do-explainer">Your chosen commitments for ${escapeHtml(commandDateLabel(date))}. Each is shared with Actions.</p>${d.tasks.length?`<div class="command-commitment-progress"><progress max="${d.tasks.length}" value="${completed.length}" aria-label="Completed must-do commitments"></progress><span>${pending.length?`${pending.length} left to finish`:'All commitments complete · daily outline still applies'}</span></div>`:''}
    ${d.tasks.length?`<div class="command-task-list">${[...pending.filter(t=>t.id===next?.id),...pending.filter(t=>t.id!==next?.id)].map(t=>commandTaskCard(t,life,date,future,next?.id)).join('')}${completed.length?`<details id="command-completed-tasks" class="command-completed-tasks"><summary>✓ Completed · ${completed.length}</summary>${completed.map(t=>commandTaskCard(t,life,date,future,null)).join('')}</details>`:''}</div>`:`<div class="command-empty"><span aria-hidden="true">＋</span><h3>${n===0?'Prepare your commitments':'What will you finish on this day?'}</h3><p>Your own commitments belong here. Add a task or link one from Actions.</p></div>`}
    <details id="command-add-task" class="command-add"><summary>＋ Add a commitment</summary><form id="commitment-task-form"><label>Use an existing Actions task<select name="actionId"><option value="">Create a new shared task</option>${actions.map(a=>`<option value="${escapeHtml(a.id)}">${escapeHtml(a.title)}</option>`).join('')}</select></label><label>My commitment<input name="title" maxlength="180" placeholder="What must be finished on this date?"></label><div class="command-form-pair"><label>Completion type<select name="kind" data-command-kind><option value="check">One completion check</option><option value="quantity">A quantity target</option></select></label><label class="command-target-field" hidden>Quantity target<input name="target" type="number" min="1" max="100000" value="1"></label></div><button class="primary-button">Assign to this day</button></form></details>
    ${!d.planSet&&n!==0?'<button type="button" class="command-text-button" data-commitment-empty>No additional must-do tasks for this day</button>':''}
    ${!next&&date===today&&commandPreviousNextStep?`<div class="command-other-work">${commandPreviousNextStep()}</div>`:''}</section>
    <section class="command-paper command-outline-panel"><header><h2>My daily outline</h2><span>${confirmed}/${items.length} confirmed</span></header><p class="command-outline-help">Tick what you kept or practised. An empty check stays unknown.</p><div class="command-premium-outline">${items.map(item=>`<article class="${d.items[item.id]||'unknown'}"><label class="command-check"><input type="checkbox" data-commitment-item="${item.id}" ${d.items[item.id]==='kept'?'checked':''} ${future?'disabled':''}><span>${escapeHtml(item.label)}</span></label><span class="command-outline-state">${d.items[item.id]==='kept'?'✓ Kept':d.items[item.id]==='missed'?'× Not kept':'Not recorded'}</span></article>`).join('')}</div>
    <details id="command-guidance" class="command-guidance" open><summary>The rest of my promise</summary><ul>${KryosCommitment.items.filter(i=>i.type==='guidance').map(item=>`<li>${escapeHtml(item.label)}</li>`).join('')}</ul></details>
    <details id="command-missed-items" class="command-secondary-details"><summary>Record an item not kept or not done</summary><div class="command-missed-options">${items.map(item=>`<button type="button" data-commitment-missed="${item.id}" ${future?'disabled':''}>${escapeHtml(item.label)}</button>`).join('')}</div></details>
    <details id="command-breach" class="command-secondary-details"><summary>Record a boundary breach</summary><form id="commitment-breach-form"><p>Select every boundary crossed in this incident.</p><div class="commitment-breach-options">${items.filter(i=>i.type==='boundary').map(item=>`<label class="command-check"><input type="checkbox" name="boundary" value="${item.id}" ${future?'disabled':''}><span>${escapeHtml(item.label)}</span></label>`).join('')}</div><label>What happened? <textarea name="note" maxlength="500" placeholder="Brief facts, if useful"></textarea></label><label class="command-check"><input type="checkbox" name="recovered"><span>I returned to the intended action</span></label><button class="secondary-button" ${future?'disabled':''}>Record incident</button></form></details>
    ${n>0?`<div class="command-return"><button type="button" class="secondary-button" data-commitment-return ${future?'disabled':''}>Record a return to action</button>${d.returns?.length?` <span>${d.returns.length} recorded</span>`:''}</div>`:''}
    ${incidents.map(b=>`<article class="command-incident"><strong>${b.boundaries.map(id=>escapeHtml(KryosCommitment.items.find(i=>i.id===id)?.label||id)).join(' · ')}</strong>${b.note?`<p>${escapeHtml(b.note)}</p>`:''}<small>${b.recovered?'Return recorded':'Return not yet recorded'}</small><div>${!b.recovered?`<button type="button" data-commitment-recover="${escapeHtml(b.id)}">I returned to action</button>`:''}<button type="button" data-commitment-breach-correct="${escapeHtml(b.id)}">Correct mistaken incident</button></div></article>`).join('')}</section></div>
    <section class="command-battle ${result.status}" aria-label="Daily battle"><div><p class="section-kicker">TODAY'S BATTLE</p><h2 role="status">${result.status==='practice'?'Practice day':states[result.status]}</h2><p>${n===0?'Preparation has no win/loss score.':`${result.complete}/${result.total} must-do tasks complete · ${confirmed}/${items.length} daily items confirmed${incidents.length?` · ${incidents.length} incident${incidents.length===1?'':'s'} recorded`:''}`}</p>${d.reviewedAt&&result.reasons.length?`<p class="command-battle-reasons">${result.reasons.map(escapeHtml).join(' · ')}</p>`:''}<small id="commitment-sync" role="status">${escapeHtml(typeof actionSyncLabel==='function'?actionSyncLabel():'Saved on this device')}</small></div><div class="command-review-action"><button type="button" class="primary-button" data-commitment-review ${future||n===0||!KryosCommitment.isCommitmentDay(date)||date>=today?'disabled':''}>${d.reviewedAt?'Review updated evidence':'Review this day'}</button><small>${n===0?`Your first battle is ${escapeHtml(commandDateLabel(KryosCommitment.cycle.startDate))}.`:date>=today?'Review after the day ends.':'Report when free; record when it happened.'}</small></div></section>

    ${renderCommandGuide()}
    ${renderCommandRelatedActivity(life,date,today)}
    ${renderCommandJourney(life,date,today)}
    <details id="command-history" class="command-history"><summary>Previous Commitment history and corrections</summary>${(life.s\u0061dhana.previousCycles||[]).map(c=>`<p>${escapeHtml(c.covenant.startDate)} – ${escapeHtml(c.covenant.endDate)} · ${c.records.length} preserved records</p>`).join('')}<p>${life.s\u0061dhana.history.length} changes recorded for this cycle.</p></details></section>`;
}
KryosUI.renders.register('journal','command.workspace',{order:10,capture(){
  const previous=document.querySelector('.command-premium-workspace');
  if(previous)commandOpenPanels=new Set([...previous.querySelectorAll('details[open][id]')].map(el=>el.id));
  const previousDate=previous?.dataset.commandDate,previousScope=previous?.dataset.commandScope;
  const drafts=commandFormDrafts.get(previousScope)||{};
  previous?.querySelectorAll('form[id]').forEach(form=>{if(form.id===commandSubmittedForm&&lifeNotice.startsWith('Saved on this device.'))delete drafts[form.id];else drafts[form.id]=[...new FormData(form).entries()];});
  if(previousScope)commandFormDrafts.set(previousScope,drafts);
  commandSubmittedForm='';
  const active=document.activeElement;let selector=null;
  if(active?.id==='commitment-date')selector='#commitment-date';
  else if(active?.dataset)for(const attr of ['commitmentItem','commitmentTask','commitmentCount','commandStep'])if(active.dataset[attr]){const dashed=attr.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());selector=`[data-${dashed}="${CSS.escape(active.dataset[attr])}"]${active.dataset.taskId?`[data-task-id="${CSS.escape(active.dataset.taskId)}"]`:''}`;break;}
  const y=window.scrollY,main=document.querySelector('#app'),scrollTop=main?.scrollTop||0;

return {previous,previousScope,selector,y,main,scrollTop};
},after({previous,previousScope,selector,y,main,scrollTop}){
  document.querySelector('.command-premium-workspace')?.querySelectorAll('details[id]').forEach(el=>el.open=commandOpenPanels.has(el.id));
  const restored=commandFormDrafts.get(commandDraftKey(commitmentSelected()))||{};
  for(const [id,entries] of Object.entries(restored)){const form=document.getElementById(id);if(!form)continue;for(const element of form.elements){if(!element.name)continue;const values=entries.filter(([name])=>name===element.name).map(([,value])=>value);if(element.type==='checkbox')element.checked=values.includes(element.value);else if(values.length)element.value=values[0];}const target=form.querySelector('.command-target-field');if(target)target.hidden=form.elements.kind.value!=='quantity';}
  if(previous&&previousScope===commandDraftKey(commitmentSelected()))KryosUI.renders.schedule('journal',()=>{window.scrollTo({top:y,behavior:'instant'});if(main)main.scrollTop=scrollTop;if(selector)document.querySelector(selector)?.focus({preventScroll:true});});
}});
document.addEventListener('change',event=>{if(event.target.matches('[data-command-kind]'))event.target.closest('form').querySelector('.command-target-field').hidden=event.target.value!=='quantity';});
document.addEventListener('submit',event=>{if(event.target.closest('.command-premium-workspace'))commandSubmittedForm=event.target.id;},true);
if(typeof KryosDailyCorrections!=='undefined')KryosDailyCorrections.install({prefix:'commitment',getDate:commitmentSelected,getDay:date=>KryosCommitment.day(commitmentLife(),date),mutate:commitmentMutate,items:KryosCommitment.items,label:commandDateLabel});

document.addEventListener('click',event=>{
  const el=event.target.closest('button');if(!el)return;
  if(el.hasAttribute('data-command-plan-first')){if(typeof KryosDayContext!=='undefined')KryosDayContext.set(KryosCommitment.cycle.startDate);else{commitmentDate=KryosCommitment.cycle.startDate;renderLifeJournal();}const panel=document.querySelector('#command-add-task');if(panel){panel.open=true;panel.querySelector('input[name="title"]')?.focus();}}
  if(el.dataset.commandStep){const task=KryosCommitment.day(commitmentLife(),commitmentSelected()).tasks.find(t=>t.id===el.dataset.taskId);if(!task)return;try{commitmentMutate({type:'task.progress',taskId:task.id,value:Math.max(0,Math.min(100000,(task.progress?.value||0)+Number(el.dataset.commandStep)))});}catch(error){lifeNotice=error.message;renderLifeJournal();}}
});
document.addEventListener('click',event=>{const el=event.target.closest('[data-command-focus]');if(!el)return;commandFocusedTasks.set(commitmentSelected(),el.dataset.commandFocus);renderLifeJournal();document.querySelector('.command-task.is-next input')?.focus({preventScroll:true});});

document.addEventListener('click',event=>{if(!event.target.closest('[data-command-date-focus]'))return;const input=document.querySelector('[data-shared-day-input]');input?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});input?.focus({preventScroll:true});});
