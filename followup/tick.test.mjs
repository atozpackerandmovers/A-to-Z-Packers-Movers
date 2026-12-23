import {readFileSync as read} from 'node:fs';
import assert from 'node:assert/strict';
import {eveningJob,withinMinute} from './evening.mjs';
const now=Date.parse('2026-12-24T13:00:00Z');
const original={id:'ref',agent_id:'a',created_at:'2026-12-24T08:00:00Z'};
for(const scenario of ['late-list','list','later-call','unavailable','normal','duplicate','expired','refused']){
 let sends=0,checks=0,claimed=scenario==='duplicate';
 const agent=Function('provider','followup','validUuid','AGENT_ID','eveningJob','withinMinute','fetch','hash','phoneIN','Date',read('followup/callback.js','utf8')+';return callbackTick')(
 async(_,path)=>path.startsWith('executions/')?original:{data:scenario==='later-call'?[original,{...original,id:'later',user_number:'x'}]:[original]},()=>({called_at:original.created_at,reply:'मैं शाम को भर दूँगा',contact_number:'x',status:'pending'}),()=>true,'a',eveningJob,withinMinute,async()=>{sends++;return {ok:true,status:200}},async()=>1,x=>x,class extends Date{static now(){return now+(scenario==='expired'?61000:0)}});
 const env={AMAN_DRAFT_DB:{prepare:()=>({bind:()=>({first:async()=>scenario==='refused'?{ref:'blocked'}:null,all:async()=>({success:true,results:[{ref:'ref'}]}),run:async()=>{let changes=claimed?0:1;claimed=true;return {meta:{changes}}}})})},CHECK:{fetch:async()=>{checks++;if(scenario==='unavailable')throw Error();return new Response(scenario==='list'||scenario==='late-list'&&checks===2?'hold':'clear')}}};
 for(let i=0;i<2;i++)await agent(env,now,async()=>{});
 assert.equal(sends,scenario==='normal'?1:0,scenario);
}
console.log('8 mock scheduler checks passed')
