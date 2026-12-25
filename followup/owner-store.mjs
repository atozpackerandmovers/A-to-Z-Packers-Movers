import {ownerCall} from './owner-call.mjs';
// Internal invocation only. Never accept caller-supplied identity or a raw phone.
// Live flag stays off until all outbound paths use the shared destination lock.
export async function runVerifiedOrder(id,env,dependencies={}) {
 const db=env.AMAN_DRAFT_DB;
 const now=dependencies.now??Date.now;
 const read=()=>db.prepare("SELECT phone, issued_ms FROM aman_owner_orders WHERE id=? AND source='d802621674' AND state='verified' AND link_sent=1 AND list_pending=1").bind(id).first();
 if(env.OWNER_SHARED_LOCK_READY!=='yes')return 'disabled';
 return ownerCall(id,env,{
   now, fetch:dependencies.fetch??fetch,
   async loadOrder(){
     const row=await read();
     return row && {id,phone:row.phone,issuedAt:row.issued_ms,ownerVerified:true,action:'call-once'};
   },
   async check(phone,agent){
     const order=await read();
     if(!order || order.phone!==phone)return null;
     const res=await env.CHECK.fetch('https://private/check',{method:'POST',redirect:'error',
       signal:AbortSignal.timeout(5000),body:JSON.stringify({phone,since:new Date(0).toISOString()})});
     if(res.status!==200 || await res.text()!=='clear')return null;
     // A history-only clear is insufficient. Require separate trusted policy evidence.
     const proof=await dependencies.verifyPolicy({id,phone,agent});
     const latest=await read();
     if(!latest || latest.phone!==phone || proof?.id!==id || proof?.agent!==agent ||
       proof.phone!==phone || !Number.isSafeInteger(proof.at) || proof.at>now() || now()-proof.at>10000)return null;
     return {...proof,historyClear:true,orderActive:true};
   },
   async reserve(id,phone){
     const result=await db.prepare("INSERT OR IGNORE INTO aman_owner_claims(id,phone,claimed_ms) SELECT id,phone,? FROM aman_owner_orders WHERE id=? AND phone=? AND state='verified' AND link_sent=1 AND list_pending=1").bind(now(),id,phone).run();
     if(result.success!==true || result.meta?.changes!==1)return false;
     // Use the same phoneIN and hash functions as callbackTick, from the same Worker.
     const n=dependencies.phoneIN(phone);
     if(!n || ![phone,phone.slice(3)].includes(n))return false;
     const digest=await dependencies.hash(['callback',n]);
     if(typeof digest!=='string'||!digest)return false;
     const shared=await db.prepare("INSERT OR IGNORE INTO aman_sync VALUES(?, 'claimed', 'one_attempt', ?)").bind('once:'+digest,now()).run();
     return shared.success===true && shared.meta?.changes===1;
   },
   async recordSubmission(id,execution){
     const result=await db.prepare("UPDATE aman_owner_orders SET state='submitted',execution_id=? WHERE id=? AND state='verified'").bind(execution,id).run();
     if(!result.success || result.meta?.changes!==1)throw Error('reconcile');
   }
 });
}
