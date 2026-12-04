/* Shared by the browser and assistant projector. No network or UI dependencies. */
(function (root) {
  const fallback = { id: 'cycle-2026-11-19', ruleVersion: 2, title: '48-Day Commitment Cycle', dayZero: '2026-11-18', dayZeroTime: '07:00', startDate: '2026-11-19', endDate: '2027-01-05', days: 48, timezone: 'America/Chicago' };
  const cycle = {...fallback};
  const shift = (date,days) => new Date(Date.parse(date+'T12:00:00Z')+days*86400000).toISOString().slice(0,10);
  function configure(life) {
    const config = life?.innerCommand?.activeProgram;
    for (const key of Object.keys(cycle)) delete cycle[key];
    Object.assign(cycle,fallback);
    if (!config || !validDate(config.startDate) || !Number.isInteger(config.days) || config.days<1 || config.days>366 ||
        !Number.isInteger(config.commitmentDays) || config.commitmentDays<1 || config.commitmentDays>config.days) return;
    Object.assign(cycle,{id:'program-'+config.startDate,ruleVersion:3,title:'Commitment Program',startDate:config.startDate,
      dayZero:shift(config.startDate,-1),endDate:shift(config.startDate,config.days-1),days:config.days,
      commitmentDays:config.commitmentDays,commitmentEndDate:shift(config.startDate,config.commitmentDays-1),
      phases:Array.isArray(config.phases)?config.phases:[]});
  }
  function isCommitmentDay(date) {
    return date>=cycle.startDate && date<=(cycle.commitmentEndDate||cycle.endDate);
  }
  const items = [
    ['astrology','No astrology','boundary'], ['instagram','No Instagram','boundary'],
    ['snapchat','No Snapchat','boundary'], ['astrology-videos','No astrology videos','boundary'],
    ['validation','No chasing external validation','boundary'], ['desperation','No acting from desperation','boundary'],
    ['self-control','Practise self-restraint and self-control','boundary'], ['clean-food','No junk food; eat clean food','boundary'],
    ['romanticizing','No deliberate romanticizing instead of action','boundary'], ['\u006e\u0061\u006d\u0061\u002d\u006a\u0061\u0070\u0061','Meditative Practice as much as possible','practice'],
    ['battle','Every day is a battle: serve and learn','guidance'], ['promise','Keep promises to yourself','guidance'],
    ['alignment','Align intentions, words, and actions','guidance'], ['learn','Learn Counted Practice A and Counted Practice B','guidance'],
    ['\u0073\u0075\u006e\u0064\u0061\u0072\u0061','Listen to Optional Reading whenever you have free time','guidance'], ['\u0064\u0065\u0076\u0069\u002d\u006d\u0061\u0068\u0061\u0074\u006d\u0079\u0061','Optional Reading','guidance'], ['rewards','Receive instant, guilt-free rewards after action','guidance'],
    ['break','Take a break when Maa gives you one','guidance'], ['return','Get back and resume as soon as you drift','guidance'],
    ['\u0072\u0061\u006d\u0061','Walk in the path of Lord Principled-action','guidance'], ['\u0068\u0061\u006e\u0075\u006d\u0061\u006e','Remember: Mentor helps you','guidance'],
    ['surroundings','Keep your surroundings organized','guidance']
  ].map(([id,label,type]) => ({id,label,type}));
  function validDate(value) { return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value; }
  function today(now = new Date().toISOString()) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:cycle.timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(new Date(now)).map(x=>[x.type,x.value])); const date=`${p.year}-${p.month}-${p.day}`; return Number(p.hour)<7 ? new Date(Date.parse(date+'T12:00:00Z')-86400000).toISOString().slice(0,10) : date; }
  function number(date) { return Math.round((Date.parse(date+'T12:00:00Z')-Date.parse(cycle.startDate+'T12:00:00Z'))/86400000)+1; }
  function dates() { return Array.from({length:cycle.days},(_,i)=>shift(cycle.startDate,i)); }
  function ensure(life) {
    configure(life);
    if(cycle.ruleVersion===3 && life.s\u0061dhana?.cycle?.id!==cycle.id) {
      life.s\u0061dhana={version:1,cycle:{...cycle},days:{},history:[],receipts:{},previousCycles:[]};
    }
    life.actions ||= []; life.innerCommand ||= {}; life.innerCommand.containmentDays ||= [];
    if (!life.s\u0061dhana) {
      life.s\u0061dhana = { version:1, cycle:{...cycle}, days:{}, history:[], receipts:{} };
      life.s\u0061dhana.previousCycles = life.innerCommand.covenant ? [{covenant:structuredClone(life.innerCommand.covenant), records:structuredClone(life.innerCommand.containmentDays)}] : [];
    }
    if (life.s\u0061dhana.cycle?.id !== cycle.id) {
      const s = life.s\u0061dhana;
      s.previousCycles ||= [];
      s.previousCycles.push({covenant:structuredClone(s.cycle || life.innerCommand.covenant || {}), records:structuredClone(Object.values(s.days || {})), history:structuredClone(s.history || [])});
      s.cycle = {...cycle};
    }
    life.innerCommand.covenant = {...cycle};
    return life.s\u0061dhana;
  }
  function day(life,date) {
    configure(life);
    if(!validDate(date)||date<cycle.dayZero||date>cycle.endDate) throw new Error('Choose a date in this Commitment cycle.');
    const s=ensure(life); return s.days[date] ||= {date,revision:0,items:{},tasks:[],breaches:[],planSet:false,reviewedAt:null};
  }
  function taskComplete(task,life,date) {
    const action=life.actions.find(a=>a.id===task.actionId);
    if(task.progress?.occurredDate===date) return task.progress.value>=task.target;
    if(task.kind==='check'&&action?.completionDates?.includes(date))return true;
    if(task.kind==='check' && action?.status==='done') return (action.completedDate || (action.completedAt ? today(action.completedAt) : ''))===date;
    return false;
  }
  function evaluate(life,date) {
    const d=day(life,date);
    if(cycle.commitmentEndDate && date>cycle.commitmentEndDate) return {status:'practice',reasons:[],complete:d.tasks.filter(t=>taskComplete(t,life,date)).length,total:d.tasks.length};
    if(date===cycle.dayZero) return {status:'preparation',reasons:[],complete:0,total:0};
    const missing=items.filter(i=>i.type!=='guidance'&&!d.items[i.id]);
    const breaches=d.breaches.filter(b=>!b.correctedAt);
    const crossed=items.filter(i=>i.type!=='guidance'&&d.items[i.id]==='missed');
    const incomplete=d.tasks.filter(t=>!taskComplete(t,life,date));
    const reasons=[...crossed.map(i=>i.label),...breaches.map(b=>`Boundary crossed: ${b.boundaries.map(id=>items.find(i=>i.id===id)?.label||id).join(', ')}`),...incomplete.map(t=>t.title)];
    const knownMiss=crossed.length||breaches.length||incomplete.some(t=>t.missed===true);
    const unknown=!d.planSet||missing.length||incomplete.some(t=>!t.missed);
    const status=!d.reviewedAt?'open':knownMiss?'not-won':unknown?'open':incomplete.length?'not-won':'won';
    return {status,reasons,unknown:missing.map(i=>i.label),planSet:d.planSet,complete:d.tasks.length-incomplete.length,total:d.tasks.length};
  }
  function apply(life,operation,date,now,key) {
    const s=ensure(life); const fingerprint=JSON.stringify({operation,date});
    if(s.receipts[key]) { if(s.receipts[key].fingerprint!==fingerprint) throw new Error('Idempotency key was reused for different information.'); return s.receipts[key]; }
    const d=day(life,date); const before=structuredClone(d);
    if(operation.expectedRevision!=null && operation.expectedRevision!==d.revision) throw new Error('This day changed. Refresh and retry.');
    const type=operation.type.replace(/^s\u0061dhana\./,'');
    if(!['task.assign','cycle.start'].includes(type) && date>today(now)) throw new Error('Future days can be planned, not completed.');
    if(type==='cycle.start') {
      if(date!==cycle.dayZero) throw new Error('The restart begins on Day 0.');
    } else if(type==='task.assign') {
      if(typeof operation.title!=='string'||!operation.title.trim()||operation.title.length>180) throw new Error('Give the task a title (up to 180 characters).');
      const target=operation.kind==='quantity'?operation.target:1;
      if(!Number.isInteger(target)||target<1||target>100000) throw new Error('Target must be a positive whole number.');
      const actionId=operation.actionId||key+':action';
      let action=life.actions.find(a=>a.id===actionId);
      if(operation.actionId&&!action) throw new Error('The linked Actions task was not found.');
      if(d.tasks.some(t=>t.actionId===actionId)) throw new Error('This action is already assigned to this day.');
      if(!action) { action={id:actionId,externalId:actionId,title:operation.title.trim(),domain:'Personal tasks',priority:'important',deadline:date,status:'open',createdAt:now,updatedAt:now,completedAt:null}; life.actions.push(action); }
      d.tasks.push({id:key+':task',actionId,title:operation.title.trim(),kind:operation.kind==='quantity'?'quantity':'check',target,createdAt:now}); d.planSet=true;
    } else if(type==='plan.empty') {
      if(d.tasks.length) throw new Error('This day already has commitments.'); d.planSet=true;
    } else if(type==='item.set') {
      if(!items.some(i=>i.id===operation.itemId&&i.type!=='guidance')||!['kept','missed','unknown'].includes(operation.value)) throw new Error('Invalid outline update.');
      if(operation.value==='unknown') delete d.items[operation.itemId]; else d.items[operation.itemId]=operation.value;
    } else if(type==='task.progress') {
      const t=d.tasks.find(t=>t.id===operation.taskId); if(!t) throw new Error('Task not found.');
      if(!Number.isInteger(operation.value)||operation.value<0||operation.value>100000) throw new Error('Enter a non-negative whole number.');
      if(t.kind==='check'&&operation.value>1) throw new Error('A check task is either complete or incomplete.');
      t.progress={value:operation.value,occurredDate:date,recordedAt:now}; t.missed=!!d.reviewedAt&&operation.value<t.target;
      const a=life.actions.find(a=>a.id===t.actionId); if(!a) throw new Error('Linked action not found.');
      const completed=new Set(a.completionDates||[]);if(a.completedDate)completed.add(a.completedDate);if(operation.value>=t.target)completed.add(date);else completed.delete(date);a.completionDates=[...completed].sort();
      a.status=operation.value>=t.target?'done':'open'; a.completedAt=a.status==='done'?date+'T12:00:00.000Z':null; a.completedDate=a.status==='done'?date:null; a.updatedAt=now;
    } else if(type==='task.correct') {
      const t=d.tasks.find(t=>t.id===operation.taskId); if(!t) throw new Error('Task not found.');
      if(!String(operation.reason||'').trim()) throw new Error('Explain this correction.');
      if(!Number.isInteger(operation.target)||operation.target<1||operation.target>100000||t.kind==='check'&&operation.target!==1) throw new Error('Invalid corrected target.');
      t.target=operation.target;
      const a=life.actions.find(a=>a.id===t.actionId); if(a){const completed=new Set(a.completionDates||[]);if(a.completedDate)completed.add(a.completedDate);if((t.progress?.value||0)>=t.target)completed.add(date);else completed.delete(date);a.completionDates=[...completed].sort();a.status=(t.progress?.value||0)>=t.target?'done':'open';a.completedDate=a.status==='done'?date:null;a.completedAt=a.status==='done'?date+'T12:00:00.000Z':null;a.updatedAt=now;}
    } else if(type==='breach.record') {
      if(!Array.isArray(operation.boundaries)||!operation.boundaries.length||operation.boundaries.some(id=>!items.some(i=>i.id===id&&i.type==='boundary'))) throw new Error('Select one or more boundaries.');
      d.breaches.push({id:key+':breach',boundaries:[...new Set(operation.boundaries)],note:String(operation.note||'').slice(0,500),recordedAt:now,recovered:operation.recovered===true});
      operation.boundaries.forEach(id=>d.items[id]='missed');
    } else if(type==='day.return') {
      d.returns ||= [];
      d.returns.push({id:key+':return',recordedAt:now});
    } else if(type==='breach.recover') {
      const b=d.breaches.find(b=>b.id===operation.breachId&&!b.correctedAt); if(!b) throw new Error('Incident not found.');
      b.recovered=true; b.recoveredAt=now;
    } else if(type==='breach.correct') {
      const b=d.breaches.find(b=>b.id===operation.breachId); if(!b||!String(operation.reason||'').trim()) throw new Error('Choose an incident and explain the correction.');
      b.correctedAt=now; b.correctionReason=operation.reason;
      b.boundaries.forEach(id=>{if(!d.breaches.some(other=>!other.correctedAt&&other.boundaries.includes(id))) delete d.items[id];});
    } else if(type==='day.review') {
      if(!isCommitmentDay(date)) throw new Error('Day 0 is preparation, not a battle.');
      if(date>=today(now)) throw new Error('Review the battle after the day ends. Your progress is already saved.');
      if(!d.planSet||items.some(i=>i.type!=='guidance'&&!d.items[i.id])) throw new Error('Confirm the plan and each daily item before reviewing.');
      d.tasks.forEach(t=>t.missed=!taskComplete(t,life,date)); d.reviewedAt=now;
    } else throw new Error('Unknown Commitment operation.');
    if (!['day.review','day.return','breach.recover'].includes(type)) d.reviewedAt=null;
    d.revision++; d.updatedAt=now;
    s.history.push({id:key,date,type,at:now,reason:String(operation.reason||''),before,after:structuredClone(d)});
    const result=evaluate(life,date);
    const receipt={accepted:true,date,revision:d.revision,result:result.status,fingerprint}; s.receipts[key]=receipt;
    return receipt;
  }
  function actionChanged(life,action,date,now) {
    const s=ensure(life),completed=new Set(action.completionDates||[]);
    if(action.completedDate)completed.add(action.completedDate);
    if(action.status==='done')completed.add(date);else completed.delete(date);
    action.completionDates=[...completed].sort();action.completedDate=action.status==='done'?date:null;
    for(const d of Object.values(s.days).filter(d=>d.date===date)) for(const t of d.tasks.filter(t=>t.actionId===action.id)) {
      const before=structuredClone(d);
      if(action.status!=='done') {t.progress={value:0,occurredDate:d.date,recordedAt:now};t.missed=!!d.reviewedAt;}
      else if(date===d.date) {t.progress={value:t.target,occurredDate:date,recordedAt:now};t.missed=false;}
      d.reviewedAt=null;
      d.revision++; d.updatedAt=now;
      s.history.push({id:now+':'+t.id,date:d.date,type:'action.status',at:now,before,after:structuredClone(d)});
    }
  }
  function journey(life,asOf=today()) {
    const snapshot=structuredClone(life);ensure(snapshot);
    const days=dates().map((date,index)=>{
      const record=snapshot.s\u0061dhana.days[date],result=evaluate(snapshot,date);
      const state=date>asOf?'upcoming':result.status==='won'?'won':result.status==='not-won'?'not-won':date===asOf?'in-progress':!isCommitmentDay(date)?(record?.revision?'recorded':'unrecorded'):'awaiting-review';
      return {date,number:index+1,state,recovered:!!record?.returns?.length||(record?.breaches||[]).some(b=>!b.correctedAt&&b.recovered)};
    });
    return {cycle:{...cycle},days,won:days.filter(d=>d.state==='won').length,elapsed:days.filter(d=>d.date<asOf).length};
  }
  root.KryosCommitment={cycle,items,today,number,dates,ensure,day,evaluate,apply,actionChanged,taskComplete,journey,configure,isCommitmentDay};
})(globalThis);
