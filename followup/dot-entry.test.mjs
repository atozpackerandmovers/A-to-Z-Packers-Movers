import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {fromDot} from './dot-entry.mjs';
import {eveningJob,withinMinute} from './evening.mjs';
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
const now=()=>Date.parse('2026-12-24T13:00:00Z');
const phoneIN=x=>x.slice(-10),hash=async a=>JSON.stringify(a);
const cases=['same','many','scheduler-first','dot-first','race','timeout','cancel','unverified','other','old','no-link','offline','changed','no-policy'];
for(const mode of cases){
 const sql=new DatabaseSync(':memory:');
 sql.exec(read('owner-store.sql')+"CREATE TABLE aman_sync(ref TEXT PRIMARY KEY,state TEXT,reason TEXT,checked INTEGER);INSERT INTO aman_sync VALUES('ref','verified','pending',"+now()+")");
 const db={prepare:s=>({bind:(...a)=>({first:async()=>sql.prepare(s).get(...a),all:async()=>({success:true,results:sql.prepare(s).all(...a)}),run:async()=>({success:true,meta:sql.prepare(s).run(...a)})})})};
 let calls=0,reads=0;
 const env={AMAN_DRAFT_DB:db,AMAN_OWNER_CALLS:'enabled',OWNER_SHARED_LOCK_READY:'yes',BOLNA_API_KEY:'test',CHECK:{fetch:async()=>new Response('clear')},DOT_SOURCE:{async getVerifiedCommand(id){
   reads++;if(mode==='offline')throw Error();
   return {id,source:mode==='other'?'other':'d802621674',ownerVerified:mode!=='unverified',action:'inventory-call-once',direct:true,cancelled:mode==='cancel'&&reads>=3,linkSent:mode!=='no-link',listPending:true,issuedAt:now()-(mode==='old'?120000:0),phones:[mode==='changed'&&reads>1?'9000000002':id.endsWith('0')?'9000000001':'+91 90000 00001']};
 }}};
 const send=async()=>{calls++;if(mode==='timeout')throw Error();return Response.json({execution_id:'00000000-0000-4000-8000-000000000001'})};
 const deps={now,phoneIN,hash,fetch:send,verifyPolicy:mode==='no-policy'?undefined:async x=>({...x,at:now(),inventoryClear:true,quotationClear:true,contactAllowed:true,executionsClear:true})};
 const run=(i=0)=>fromDot('sample_00'+i,env,deps);
 const original={id:'ref',agent_id:'a',created_at:'2026-12-24T08:00:00Z'};
 const tick=Function('provider','followup','validUuid','AGENT_ID','eveningJob','withinMinute','fetch','hash','phoneIN','Date',read('callback.js')+';return callbackTick')(
 async(_,path)=>path.startsWith('executions/')?original:{data:[original]},()=>({called_at:original.created_at,reply:'मैं शाम को भर दूँगा',contact_number:'9000000001',status:'pending'}),()=>true,'a',eveningJob,withinMinute,send,hash,phoneIN,class extends Date{static now(){return now()}});
 const scheduler=()=>tick(env,now(),async()=>{});
 if(mode==='scheduler-first'){await scheduler();assert.equal(calls,1);await run()}
 else if(mode==='dot-first'||mode==='timeout'){await run();assert.equal(calls,1);await scheduler();await run(1)}
 else if(mode==='race')await Promise.all([scheduler(),run(),run(1)]);
 else if(mode==='many'||mode==='same')await Promise.all(Array.from({length:100},(_,i)=>run(mode==='many'?i:0)));
 else await run();
 assert.equal(calls,Number(cases.indexOf(mode)<6),mode);
 sql.close();
}
console.log(cases.length+' Dot / callback scenarios passed, simulated only');
