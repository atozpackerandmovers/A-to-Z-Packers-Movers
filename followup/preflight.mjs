import {eveningJob,withinMinute} from './evening.mjs';
// Server only. Run on the due tick, never enqueue the returned decision.
// db is an authorized Firestore server client. Never give the browser admin credentials.
const phone = v => {
  const n=String(v??'').replace(/[ ()+-]/g,'').replace(/^(91|0)(?=[6-9]\d{9}$)/,'');
  return /^[6-9]\d{9}$/.test(n)? n : null;
};
const time=v=>typeof v==='string' && /(?:Z|[+-]\d\d:\d\d)$/.test(v)?Date.parse(v):NaN;
const open=ms=>{const h=new Date(ms+19800000).getUTCHours();return h>=10 && h<19};

export function decide(job,events,lists,now){
  const n=phone(job.contact_number), start=time(job.called_at), due=time(job.due_at);
  if(!n || !events.some(e=>phone(e.contact_number)===n && time(e.called_at)===start && e.status==='pending') || !Number.isFinite(start) || !Number.isFinite(due) || due<=start ||
     job.status!=='pending' || !events.length) return 'review';
  if(job.callback_allowed!==true || job.suppressed!==false)return 'blocked';
  for(const e of events){
    if(phone(e.contact_number)!==n)continue;
    if(e.status==='not_interested')return 'blocked';
    if(!Number.isFinite(time(e.called_at)) || time(e.called_at)>start)return 'review';
  }
  for(const l of lists){
    if(![l.contact_number,l.alt_contact].some(p=>phone(p)===n))continue;
    if(!Number.isFinite(l.saved))return 'review';
    if(l.saved>=start)return 'list_received';
  }
  if(now<due)return 'waiting';
  if(!open(now)||!open(due)||now-due>=300000)return 'review';
  return 'eligible';
}

// A trusted scheduler supplies only an execution ID. Each promise is single-use.
// Provider errors and ambiguous outcomes stay reserved for manual reconciliation.
export async function runDue({db,id,dispatch,providerLimitSeconds,enabled=false,clock=Date.now}){
  if(!Number.isInteger(providerLimitSeconds)||providerLimitSeconds<1||providerLimitSeconds>300)return 'disabled';
  if(enabled!==true || typeof dispatch!=='function')return 'disabled';
  if(!/^[a-f0-9-]{36}$/.test(id))return 'review';
  let result;
  try{
    result=await db.runTransaction(async tx=>{
      const pending=db.collection('aman_followups');
      const doc=await tx.get(pending.doc(id));
      if(!doc.exists)return 'review';
      const job=eveningJob(doc.data());
      if(!job)return 'review';
      const n=phone(job.contact_number);
      if(!n||job.status!=='pending'||job.callback_allowed!==true||job.suppressed!==false)return 'blocked';
      const due=time(job.due_at);
      if(!Number.isFinite(due))return 'review';
      if(clock()<due)return 'waiting';
      if(!open(due)||!withinMinute(job,clock()))return 'review';
      const lock=db.collection('aman_callback_claims').doc(n);
      if((await tx.get(lock)).exists)return 'already_claimed';
      const history=await tx.get(pending.select('contact_number','called_at','status'));
      const lists=await tx.get(db.collection('item_history').select('contact_number','alt_contact'));
      const state=decide(job,history.docs.map(d=>d.data()),lists.docs.map(d=>({
        ...d.data(),saved:d.createTime?.toMillis()
      })),clock());
      if(state!=='eligible'){
        if(state==='list_received'||state==='blocked')tx.create(lock,{state,execution:id});
        return state;
      }
      tx.create(lock,{state:'reserved',execution:id,claimed_at:new Date(clock()).toISOString()});
      return {due,n,job};
    });
  }catch{return 'review'}
  if(typeof result==='string')return result;
  // Re-read after the claim commits. Never dispatch from a cached decision.
  try{
    const pending=db.collection('aman_followups');
    const [fresh,events,lists]=await Promise.all([
      pending.doc(id).get(),
      pending.select('contact_number','called_at','status').get(),
      db.collection('item_history').select('contact_number','alt_contact').get()
    ]);
    if(!fresh.exists)return 'review';
    const current=eveningJob(fresh.data());
    if(!current)return 'review';
    if(phone(current.contact_number)!==result.n||time(current.due_at)!==result.due||current.called_at!==result.job.called_at)return 'review';
    const state=decide(current,events.docs.map(d=>d.data()),lists.docs.map(d=>({...d.data(),saved:d.createTime?.toMillis()})),clock());
    if(state!=='eligible')return state;
  }catch{return 'review'}
  const now=clock();
  if(!open(now)||!withinMinute(result.job,now))return 'review';
  try{await dispatch({number:'+91'+result.n,idempotencyKey:id});return 'submitted'}
  catch{return 'review'}
}
