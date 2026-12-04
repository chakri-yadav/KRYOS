import uiTestRuntime from './ui-test-runtime.cjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import '../supabase/functions/kryos-ingest/commitment-core.js';
import '../daily-presentation.js';
const C=globalThis.KryosCommitment;
function setup(date){
  const life={actions:[]};C.ensure(life);
  const handlers=[],writes=[];
  const context={KryosCommitment:{...C,today:()=> '2026-11-20'},commitmentSelected:()=>date,commitmentLife:()=>life,lifeNotice:'',escapeHtml:value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),actionSyncLabel:()=> 'Saved on device',renderLifeJournal(){},renderContainmentCovenant(){},document:{addEventListener:(type,handler)=>handlers.push({type,handler})},commitmentMutate:operation=>writes.push(operation)};
  context.KryosDailyPresentation=globalThis.KryosDailyPresentation;vm.createContext(context);uiTestRuntime.runInContext(fs.readFileSync(new URL('../commitment-premium.js',import.meta.url),'utf8'),context);
  return {context,life,handlers,writes};
}
test('history outside the configured cycle remains readable without evaluating a cycle day',()=>{const {context}=setup('2026-10-14');const html=context.renderContainmentCovenant();assert.match(html,/No battle in this cycle/);assert.equal((html.match(/data-(?:sadhana|commitment)-day=/g)||[]).length,48);});
test('preparation hides the internal start hour; first day shows the correct Sunday',()=>{
  const zero=setup('2026-11-18'),first=setup('2026-11-19');
  assert.match(zero.context.renderInnerCommandPurpose(),/Preparation/);
  assert.doesNotMatch(zero.context.renderInnerCommandPurpose()+zero.context.renderContainmentCovenant(),/7 a\.m\.|07:00/);
  assert.match(first.context.renderInnerCommandPurpose(),/Day 1 of 48.*Thursday, November 19/);
});
test('live quantity task keeps its Actions identity and escapes user content',()=>{
  const {context,life}=setup('2026-11-19');
  C.apply(life,{type:'task.assign',title:'<unsafe> & task',kind:'quantity',target:55},'2026-11-19','2026-11-18T18:00:00Z','fixture');
  const task=life.s\u0061dhana.days['2026-11-19'].tasks[0];
  const html=context.renderContainmentCovenant();
  assert.match(html,/&lt;unsafe&gt; &amp; task/);assert.doesNotMatch(html,/<unsafe>/);
  assert.ok(html.includes(`data-commitment-task="${task.id}"`));assert.ok(html.includes(`data-commitment-count="${task.id}"`));
  assert.equal(life.actions.length,1);assert.equal((html.match(/data-commitment-day=/g)||[]).length,48);
});
test('quantity step uses an absolute total and never creates another task',()=>{
  const {life,handlers,writes}=setup('2026-11-19');
  C.apply(life,{type:'task.assign',title:'Synthetic task',kind:'quantity',target:55},'2026-11-19','2026-11-18T18:00:00Z','fixture');
  const task=life.s\u0061dhana.days['2026-11-19'].tasks[0];task.progress={value:24};
  const button={dataset:{commandStep:'1',taskId:task.id},hasAttribute:()=>false};
  const event={target:{closest:selector=>selector==='button'?button:null}};
  handlers.filter(h=>h.type==='click').forEach(h=>h.handler(event));
  assert.equal(writes.length,1);assert.equal(writes[0].value,25);assert.equal(writes[0].taskId,task.id);assert.equal(life.actions.length,1);
});
test('focus changes presentation only and completed tasks remain available to reopen',()=>{
 const {context,life,handlers,writes}=setup('2026-11-19');
 C.apply(life,{type:'task.assign',title:'First fixture'},'2026-11-19','2026-11-18T18:00:00Z','focus-a');
 C.apply(life,{type:'task.assign',title:'Second fixture'},'2026-11-19','2026-11-18T18:00:00Z','focus-b');
 const [first,second]=life.s\u0061dhana.days['2026-11-19'].tasks;
 context.document.querySelector=()=>null;
 context.renderLifeJournal=()=>{};
 const button={dataset:{commandFocus:second.id},hasAttribute:()=>false};
 const event={target:{closest:selector=>selector==='[data-command-focus]'?button:null}};
 const before=JSON.stringify(life);
 handlers.filter(h=>h.type==='click').forEach(h=>h.handler(event));
 assert.equal(writes.length,0);assert.equal(JSON.stringify(life),before);
 let html=context.renderContainmentCovenant();
 assert.ok(html.indexOf('Second fixture')<html.indexOf('First fixture'));
 C.apply(life,{type:'task.progress',taskId:second.id,value:1},'2026-11-19','2026-11-19T18:00:00Z','focus-done');
 html=context.renderContainmentCovenant();
 assert.match(html,/command-completed-tasks/);
 assert.ok(html.includes(`data-commitment-task="${second.id}" checked`));
 assert.ok(html.includes(`data-command-focus="${first.id}"`)===false);
});
test('journey separates unknown past days, current day and future without mutating records',()=>{
  const {context,life}=setup('2026-11-19');
  const before=JSON.stringify(life);
  const days=context.commandJourneyModel(life,'2026-11-20');
  assert.equal(days.length,48);
  assert.equal(days[0].state,'awaiting-review');
  assert.equal(days[1].state,'in-progress');
  assert.equal(days[2].state,'upcoming');
  assert.equal(days[47].date,'2027-01-05');
  assert.equal(JSON.stringify(life),before);
  const html=context.renderCommandJourney(life,'2026-11-19','2026-11-20');
  assert.match(html,/0 won · 0 not won/);
  assert.match(html,/1 \/ 48<\/strong><span>Operating days elapsed/);
});
test('recovery does not recolor a real breach as a win; corrections recalculate map',()=>{
  const {context,life}=setup('2026-11-19');
  C.apply(life,{type:'breach.record',boundaries:['instagram'],recovered:true},'2026-11-19','2026-11-19T19:00:00Z','map-breach');
  const d=life.s\u0061dhana.days['2026-11-19'];
  for(const item of C.items.filter(i=>i.type!=='guidance'))d.items[item.id]='kept';
  d.planSet=true;d.reviewedAt='2026-11-20T19:00:00Z';
  assert.equal(context.commandJourneyModel(life,'2026-11-20')[0].state,'not-won');
  assert.equal(context.commandJourneyModel(life,'2026-11-20')[0].recovered,true);
  d.breaches[0].correctedAt='2026-11-20T20:00:00Z';
  assert.equal(context.commandJourneyModel(life,'2026-11-20')[0].state,'won');
});
test('the next step resumes from saved practice on the selected date', () => {
  const {context,life} = setup('2026-11-19');
  const practice = C.items.find(item => item.type === 'practice');
  const resume = () => context.renderContainmentCovenant().match(/<section class="command-paper command-resume"[\s\S]*?<\/section>/)[0];
  assert.ok(resume().includes('data-commitment-item="' + practice.id + '"'));
  C.apply(life, {type:'item.set',itemId:practice.id,value:'kept'}, '2026-11-19', '2026-11-20T18:00:00Z', 'practice-fixture');
  const persisted = JSON.parse(JSON.stringify(life));
  assert.equal(C.day(persisted,'2026-11-19').items[practice.id], 'kept');
  assert.equal(C.day(persisted,'2026-11-20').items[practice.id], undefined);
  context.commitmentLife = () => persisted;
  assert.match(resume(), /Practice recorded/);
});

test('linked evidence, distinct returns and corrected reviews stay date-scoped', () => {
  const {context,life} = setup('2026-11-19');
  const date='2026-11-19', now='2026-11-20T18:00:00Z';
  const apply = (operation,key) => C.apply(life,operation,date,now,key);
  life.actions.push({id:'fixture-action',title:'Fixture action',status:'open'});
  apply({type:'task.assign',actionId:'fixture-action',title:'Fixture action'},'assign');
  life.actions[0].status='done';
  C.actionChanged(life,life.actions[0],date,now);
  assert.deepEqual(life.actions[0].completionDates,[date]);
  assert.equal(C.evaluate(life,date).complete,1);
  vm.runInContext(fs.readFileSync(new URL('../progress-evidence.js',import.meta.url),'utf8'),context);
  assert.equal(context.collectProgressEvidence(life,{},{},date).filter(row=>row.source==='Actions').length,1);
  for (const item of C.items.filter(item=>item.type!=='guidance')) {
    apply({type:'item.set',itemId:item.id,value:'kept'},item.id);
  }
  const boundaries=C.items.filter(item=>item.type==='boundary').slice(0,2).map(item=>item.id);
  apply({type:'breach.record',boundaries},'incident');
  assert.equal(apply({type:'day.review'},'review').result,'not-won');
  apply({type:'day.return'},'return');
  const day=C.day(life,date);
  assert.equal(day.returns.length,1);
  assert.equal(day.breaches[0].recovered,false);
  assert.deepEqual(day.breaches[0].boundaries,boundaries);
  assert.equal(C.evaluate(life,date).status,'not-won');
  apply({type:'breach.correct',breachId:day.breaches[0].id,reason:'Incorrect entry'},'correction');
  assert.equal(C.evaluate(life,date).status,'open');
  assert.equal(day.reviewedAt,null);
  assert.equal(C.day(life,'2026-11-20').returns,undefined);
});

test('configured journey retains all tiles in history and filters to the checkpoint', () => {
  const {context,life,handlers} = setup('2026-08-09');
  life.innerCommand.activeProgram={startDate:'2026-08-10',days:108,commitmentDays:48,
    phases:[{name:'Start',first:1,last:21},{name:'Build',first:22,last:42},{name:'Apply',first:43,last:63},{name:'Refine',first:64,last:84},{name:'Finish',first:85,last:108}]};
  C.ensure(life);
  const initial=context.renderContainmentCovenant();
  assert.equal((initial.match(/data-journey-number=/g)||[]).length,108);
  assert.match(initial,/Day 48[^"]*Commitment checkpoint/);
  assert.match(initial,/Day 108[^"]*Final day/);
  assert.match(initial,/Apply · Days 43–63/);
  const tile={hidden:false,dataset:{journeyNumber:'49'}};
  const selected={dataset:{journeyRange:'checkpoint'},setAttribute(){},closest:()=>({querySelectorAll:selector=>selector==='[data-journey-range]'?[selected]:[tile]})};
  handlers.filter(h=>h.type==='click').forEach(h=>h.handler({target:{closest:selector=>selector==='[data-journey-range]'?selected:null}}));
  assert.equal(tile.hidden,true);
  const filtered=context.renderContainmentCovenant();
  assert.equal((filtered.match(/data-journey-number="\d+" hidden/g)||[]).length,60);
  assert.match(context.renderCommandGuide(), /Phase review prompts/);
});
