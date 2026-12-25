import {runVerifiedOrder} from './owner-store.mjs';
// Private invocation only. An ID never authorizes a call by itself.
// DOT_SOURCE must authenticate the owner against the original message.
// Do not expose this method as an unauthenticated HTTP handler.
export async function fromDot(id,env,deps){
 if(env.AMAN_OWNER_CALLS!=='enabled'||env.OWNER_SHARED_LOCK_READY!=='yes')return 'disabled';
 if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{8,100}$/.test(id))return 'invalid';
 const now=deps.now??Date.now;
 try{
  const original=async()=>{
   const x=await env.DOT_SOURCE.getVerifiedCommand(id);
   if(x?.id!==id||x.source!=='d802621674'||x.ownerVerified!==true||
      x.action!=='inventory-call-once'||x.direct!==true||x.cancelled!==false||
      x.linkSent!==true||x.listPending!==true||x.phones?.length!==1||
      !Array.isArray(x.phones)||typeof x.phones[0]!=='string'||
      !Number.isSafeInteger(x.issuedAt)||x.issuedAt>now()||now()-x.issuedAt>=120000)return;
   const raw=x.phones[0].replace(/[ ()-]/g,'');
   if(!/^(?:\+91|91|0)?[6-9]\d{9}$/.test(raw))return;
   return {phone:'+91'+raw.slice(-10),time:x.issuedAt};
  };
  const first=await original();
  if(!first)return 'held';
  const res=await env.AMAN_DRAFT_DB.prepare("INSERT OR IGNORE INTO aman_owner_orders VALUES(?, 'd802621674', ?, ?, 1, 1, 'verified', NULL)").bind(id,first.phone,first.time).run();
  if(!res.success||res.meta?.changes!==1)return 'duplicate';
  return await runVerifiedOrder(id,env,{...deps,now,verifyPolicy:async args=>{
    const proof=await deps.verifyPolicy(args);
    const latest=await original();
    if(latest?.phone!==first.phone||latest.time!==first.time)return null;
    return proof;
  }});
 }catch{return 'held'}
}
