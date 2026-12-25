import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {runVerifiedOrder} from './owner-store.mjs';
const now=()=>Date.parse('2026-12-26T06:00:00Z');
for(const mode of ['off','missing','cancel','history','stale','refusal','duplicate','timeout','success']){
 const sql=new DatabaseSync(':memory:');
 sql.exec(readFileSync(new URL('./owner-store.sql',import.meta.url),'utf8'));
 sql.exec('CREATE TABLE aman_sync(ref TEXT PRIMARY KEY,state TEXT,reason TEXT,checked INTEGER)');
 const db={prepare:s=>({bind:(...a)=>({first:async()=>sql.prepare(s).get(...a),run:async()=>({success:true,meta:sql.prepare(s).run(...a)})})})};
 const ids=['sample_001','sample_002'];
 for(const id of ids)sql.prepare("INSERT INTO aman_owner_orders VALUES(?, 'd802621674', '+919000000001', ?,1,1,'verified',NULL)").run(id,now());
 let count=0,checks=0;
 const env={AMAN_DRAFT_DB:db,AMAN_OWNER_CALLS:'enabled',OWNER_SHARED_LOCK_READY:mode==='off'?'no':'yes',BOLNA_API_KEY:'mock',CHECK:{fetch:async()=>new Response(mode==='history'?'hold':'clear')}};
 const deps={now,phoneIN:x=>x,hash:async a=>a.join("-"),verifyPolicy:mode==='missing'?undefined:async x=>{
   if(++checks===2 && mode==='cancel')sql.exec("UPDATE aman_owner_orders SET state='cancelled'");
   return {...x,at:now()-(mode==='stale'?11000:0),inventoryClear:true,quotationClear:true,executionsClear:true,contactAllowed:mode!=='refusal'};
 },fetch:async()=>{count++;if(mode==='timeout')throw Error();return Response.json({execution_id:'00000000-0000-4000-8000-000000000001'})}};
 const run=id=>runVerifiedOrder(id,env,deps);
 if(mode==='duplicate')await Promise.all(ids.map(run));else await run(ids[0]);
 if(mode==='timeout')await run(ids[0]);
 assert.equal(count,Number(['duplicate','timeout','success'].includes(mode)),mode);
 assert.equal(sql.prepare("SELECT count(*) AS n FROM aman_owner_orders WHERE state='submitted'").get().n,Number(['duplicate','success'].includes(mode)),mode);
 sql.close();
}
console.log('9 SQLite integration cases passed; no external requests');
