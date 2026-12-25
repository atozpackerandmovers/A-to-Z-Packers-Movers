import assert from 'node:assert/strict';
import {ownerCall} from './owner-call.mjs';
const cases = {disabled:'disabled',unauthorized:'unauthorized',invalid:'invalid',expired:'held',night:'held',duplicate:'duplicate',historyClear:'held',inventoryClear:'held',quotationClear:'held',contactAllowed:'held',executionsClear:'held',orderActive:'held',missing:'held',late:'held',timeout:'review',error:'review',unknown:'review',normal:'submitted'};
for(const [c,expected] of Object.entries(cases)){
  let calls=0,checks=0,saved=0;
  const now=Date.parse('2026-12-26T'+(c==='night'?'18':'06')+':00:00Z');
  const id='sample_123', phone='+919000000001';
  const state=await ownerCall(id,{AMAN_OWNER_CALLS:c==='disabled'?'off':'enabled',BOLNA_API_KEY:'mock'},{
    now:()=>now,
    loadOrder:async()=>({id,phone:c==='invalid'?'123':phone,ownerVerified:c!=='unauthorized',action:'call-once',issuedAt:now-(c==='expired'?120000:0)}),
    check:async()=>{checks++;return c==='missing'?null:{phone,historyClear:true,inventoryClear:!(c==='late'&&checks===2),quotationClear:true,contactAllowed:true,executionsClear:true,orderActive:true,[c]:false}},
    reserve:async()=>c!=='duplicate',
    fetch:async(url,opts)=>{calls++;assert.equal(url,'https://api.bolna.ai/call');assert.deepEqual(JSON.parse(opts.body),{agent_id:'3e54d8ab-8cc4-4be8-a5ee-132a97a0c89d',recipient_phone_number:phone,from_phone_number:'+917965864343'});if(c==='timeout')throw Error();return {ok:c!=='error',json:async()=>c==='unknown'?{}:{execution_id:'00000000-0000-4000-8000-000000000001'}}},
    recordSubmission:async()=>{saved++}
  });
  assert.equal(state,expected,c);assert.equal(calls,Number(['submitted','review'].includes(expected)),c);assert.equal(saved,Number(c==='normal'),c);
}
console.log(Object.keys(cases).length+' simulated cases passed');
