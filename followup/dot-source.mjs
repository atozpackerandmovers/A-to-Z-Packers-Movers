// Private service binding. Never trust an ownerVerified flag from an HTTP caller.
// Trusted sender must read the original owner message on EACH challenge.
// Signing keys remain with that service. This module has only a pinned public key.
import {fromDot} from './dot-entry.mjs';
const audience='aman-owner-v1';
const source='d802621674';
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export function verifiedSource(env,now=Date.now){
 return {async getVerifiedCommand(id){
  try{
   if(!/^[A-Za-z0-9_-]{8,100}$/.test(id)||!env.DOT_ATTESTOR||!env.DOT_PUBLIC_SPKI)return null;
   const challenge=crypto.randomUUID();
   const request={audience,source,id,challenge};
   const r=await env.DOT_ATTESTOR.fetch('https://private/verify-command',{
    method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(4000),
    headers:{'Content-Type':'application/json'},body:JSON.stringify(request)});
   if(r.status!==200)return null;
   const sig=r.headers.get('X-Command-Signature');
   if(!sig||sig.length>96)return null;
   const raw=await r.arrayBuffer();
   if(raw.byteLength>4096)return null;
   const key=await crypto.subtle.importKey('spki',decode(env.DOT_PUBLIC_SPKI),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
   if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,decode(sig),raw))return null;
   const x=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
   if(!Object.entries(request).every(([k,v])=>x[k]===v)||!Number.isSafeInteger(x.checkedAt)||
      x.checkedAt>now()||now()-x.checkedAt>10000||x.ownerVerified!==true||
      x.direct!==true||x.cancelled!==false||x.action!=='inventory-call-once'||
      x.linkSent!==true||x.listPending!==true||!Number.isSafeInteger(x.issuedAt)||
      x.issuedAt>x.checkedAt||now()-x.issuedAt>=120000||!Array.isArray(x.phones)||
      x.phones.length!==1||typeof x.phones[0]!=='string'||!/^\+91[6-9]\d{9}$/.test(x.phones[0]))return null;
   return x;
  }catch{return null}
 }};
}
// Internal entry point, never a public HTTP handler.
export function verifiedDispatch(id,env,deps){
 if(!env.DOT_ATTESTOR||!env.DOT_PUBLIC_SPKI||!deps?.verifyPolicy||!deps.phoneIN||!deps.hash)return Promise.resolve('disabled');
 return fromDot(id,{...env,DOT_SOURCE:verifiedSource(env,deps.now)},deps);
}
