import assert from 'node:assert/strict';
import {verifiedSource,verifiedDispatch} from './dot-source.mjs';
const now=()=>Date.parse('2026-12-26T06:00:00Z');
const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
const b64=x=>Buffer.from(x).toString('base64');
const id='test_1212';
let saved;
const env={DOT_PUBLIC_SPKI:b64(await crypto.subtle.exportKey('spki',pair.publicKey))};
const source=verifiedSource(env,now);
assert.equal(await verifiedDispatch(id,env,{}),'disabled');
const mutations=[{}, {id:'wrong_id'}, {source:'other'}, {audience:'other'}, {ownerVerified:false},
 {direct:false},{cancelled:true},{linkSent:false},{listPending:false},{checkedAt:now()-10001},
 {issuedAt:now()-120000},{phones:['+919000000001','+919000000002']},{action:'other'}];
for(const change of mutations){
 env.DOT_ATTESTOR={async fetch(url,req){
   const body=JSON.stringify({...JSON.parse(req.body),phones:['+919000000001'],direct:true,ownerVerified:true,
     action:'inventory-call-once',cancelled:false,linkSent:true,listPending:true,issuedAt:now()-15000,checkedAt:now(),...change});
   const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},pair.privateKey,new TextEncoder().encode(body));
   const response=new Response(body,{headers:{'X-Command-Signature':b64(sig)}});
   if(change===mutations[0])saved=response.clone();
   return response;
 }};
 assert.equal(!!await source.getVerifiedCommand(id),change===mutations[0]);
}
env.DOT_ATTESTOR={fetch:async()=>saved.clone()};
assert.equal(await source.getVerifiedCommand(id),null);
env.DOT_ATTESTOR={fetch:async()=>new Response('{}')};
assert.equal(await source.getVerifiedCommand(id),null);
console.log('16 signed-source and fail-closed checks passed');
import sender from './dot-attestor.mjs';
const msg={id,source:'d802621674',authorSubject:'test-owner',issuedAt:Date.now(),direct:true,cancelled:false,
  action:'inventory-call-once',linkSent:true,listPending:true,phones:['+919000000001']};
const mock={OWNER_SUBJECT:'test-owner',ORIGINAL_MESSAGES:{readOwnerInventoryCommand:async()=>msg},
 COMMAND_SIGNER:{sign:async data=>b64(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},pair.privateKey,data))}};
env.DOT_ATTESTOR={fetch:(url,options)=>sender.fetch(new Request(url,options),mock)};
const receiver=verifiedSource(env);
assert.equal((await receiver.getVerifiedCommand(id))?.phones[0],msg.phones[0]);
msg.authorSubject='wrong';
assert.equal(await receiver.getVerifiedCommand(id),null);
msg.authorSubject='test-owner';msg.cancelled=true;
assert.equal(await receiver.getVerifiedCommand(id),null);
console.log('3 sender-to-receiver simulations passed');
