import assert from 'node:assert/strict';
import {decide,runDue} from './preflight.mjs';
const job={reply:'मैं शाम को भर दूँगा',contact_number:'+919000000001',called_at:'2026-12-23T08:00:00Z',due_at:'2026-12-23T13:00:00Z',status:'pending',callback_allowed:true,suppressed:false};
const now=Date.parse(job.due_at), id='a'.repeat(36);
const check=(lists=[],patch={},events=[job],at=now)=>decide({...job,...patch},events,lists,at);
assert.equal(check(),'eligible');
for(const field of ['contact_number','alt_contact']){
 const l={[field]:'09000000001',saved:now-1};
 assert.equal(check([l]),'list_received');
 assert.equal(check([{...l,saved:0}]),'eligible');
 assert.equal(check([{...l,saved:NaN}]),'review');
}
assert.equal(check([],{callback_allowed:false}),'blocked');
assert.equal(check([],{},[job,{...job,status:'not_interested'}]),'blocked');
assert.equal(check([],{},[job],now-1),'waiting');
assert.equal(check([],{},[job],now+300000),'review');
assert.equal(check([],{due_at:'2026-12-23T13:30:00Z'},[job],now+3600000),'review');
let sent=0,claimed=false,fail=true,docs=[];
let late=[];
const ref=key=>({key,get:async()=>key==='aman_followups'?{exists:true,data:()=>job}:{docs:key==='item_historyQuery'?late:[{data:()=>job}]}});
const db={collection:name=>({doc:()=>ref(name),select:()=>ref(name+'Query')}),runTransaction:fn=>fn({
get:async ({key})=>{
 if(fail)throw Error('offline');
 if(key==='aman_followups')return {exists:true,data:()=>job};
 if(key==='aman_callback_claims')return {exists:claimed};
 return {docs:key==='item_historyQuery'?docs:[{data:()=>job}]};
},create:()=>{claimed=true}})};
const run=()=>runDue({db,id,dispatch:async()=>{sent++},providerLimitSeconds:300,enabled:true,clock:()=>now});
assert.equal(await run(),'review');fail=false;
docs=[{data:()=>job,createTime:{toMillis:()=>now-500}}];
assert.equal(await run(),'list_received');assert.equal(sent,0);
late=docs;docs=[];assert.equal(await run(),'already_claimed');
claimed=false;assert.equal(await run(),'list_received');assert.equal(sent,0);
claimed=false;late=[];assert.equal(await run(),'submitted');assert.equal(await run(),'already_claimed');assert.equal(sent,1);
console.log('Preflight passed, mock calls only');
import {eveningJob,withinMinute} from './evening.mjs';
assert.equal(eveningJob(job).due_at,'2026-12-23T13:00:00.000Z');
assert.equal(withinMinute(job,now-1),false);
assert.equal(withinMinute(job,now+59999),true);
assert.equal(withinMinute(job,now+60000),false);
for(const reply of ['कल शाम को लिस्ट भेज दूंगा','अभी नहीं','शाम को 7 बजे कॉल करना','मत करना','बाद में'])assert.equal(eveningJob({...job,reply}),null);
assert.equal(eveningJob({...job,called_at:job.due_at}),null);
assert.equal(await runDue({db,id,enabled:true,providerLimitSeconds:301,dispatch:async()=>{sent++}}),'disabled');
assert.equal(sent,1);
assert.equal(eveningJob({...job,suppressed:true}),null);
