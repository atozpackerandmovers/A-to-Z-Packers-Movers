import {readFileSync as read} from 'node:fs';
import assert from 'node:assert/strict';
import {eveningJob,withinMinute} from './evening.mjs';
const now=Date.parse('2026-12-24T13:00:00Z');
const original={id:'ref',agent_id:'a',created_at:'2026-12-24T08:00:00Z'};
for(const scenario of ['late-list','list','later-call','unavailable','normal','duplicate','expired','refused']){
 let sends=0,checks=0,claimed=scenario==='duplicate';
 const agent=Function('provider','followup','validUuid','AGENT_ID','eveningJob','withinMinute','fetch','hash','phoneIN','Date',read('followup/callback.js','utf8')+';return callbackTick')(
 async(_,path)=>path.startsWith('executions/')?original:{data:scenario==='later-call'?[original,{...original,id:'later',user_number:'x'}]:[original]},()=>({called_at:original.created_at,reply:'मैं शाम को भर दूँगा',contact_number:'x',status:'pending'}),()=>true,'a',eveningJob,withinMinute,async()=>{sends++;return {ok:true,status:200}},async()=>1,x=>x,class extends Date{static now(){return now+(scenario==='expired'?121000:0)}});
 const env={AMAN_DRAFT_DB:{prepare:()=>({bind:()=>({first:async()=>scenario==='refused'?{ref:'blocked'}:null,all:async()=>({success:true,results:[{ref:'ref'}]}),run:async()=>{let changes=claimed?0:1;claimed=true;return {meta:{changes}}}})})},CHECK:{fetch:async()=>{checks++;if(scenario==='unavailable')throw Error();return new Response(scenario==='list'||scenario==='late-list'&&checks===2?'hold':'clear')}}};
 for(let i=0;i<2;i++)await agent(env,now,async()=>{});
 assert.equal(sends,scenario==='normal'?1:0,scenario);
}
console.log('8 mock scheduler checks passed')
const due=(reply,called_at='2026-12-24T05:00:00Z')=>eveningJob({reply,status:'pending',called_at})?.due_at.slice(11,16);
assert.equal(due('मैं अभी भर देता हूँ'),'05:30');
assert.equal(due('शाम को भरता हूँ'),'13:00');
assert.equal(due('मैं शाम को पाँच बजे तक लिस्ट भर दूँगा'),'11:45');
assert.equal(due('शाम को 6 बजे कॉल करिए'),'12:30');
assert.equal(due('दोपहर २ बजे तक भेज दूंगा'),'08:45');
assert.equal(due('मैं अभी भर देता हूँ','2026-12-24T13:01:00Z'),undefined);
for(const line of ['अभी नहीं','रात को भर दूंगा','कल सुबह भर दूँगा','मैंने भेज दिया','मत करना','ठीक है','शाम को 7 बजे भेज दूँगा'])assert.equal(due(line),undefined);
console.log('Timing tests passed')
assert.equal(due('शाम को साढ़े पाँच बजे'),'12:15');
assert.equal(due('5 बजे'),'11:45');
assert.equal(due('अभी'),'05:30');
assert.equal(due('शाम को'),'13:00');
assert.equal(due('शाम 5 30 बजे'),'12:15');
