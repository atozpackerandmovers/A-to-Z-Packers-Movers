// Separate private Worker. The original-message reader must independently
// authenticate owner, channel and command, never read user-provided flags.
export default {async fetch(req,env){
 const deny=()=>new Response(null,{status:403});
 try{
  if(req.method!=='POST'||req.url!=='https://private/verify-command')return deny();
  const {id,source,audience,challenge}=await req.json();
  if(typeof id!=='string'||!/^[A-Za-z0-9_-]{8,100}$/.test(id)||source!=='d802621674'||
     audience!=='aman-owner-v1'||typeof challenge!=='string'||!/^[a-f0-9-]{36}$/.test(challenge))return deny();
  const msg=await env.ORIGINAL_MESSAGES.readOwnerInventoryCommand(source,id);
  if(!env.OWNER_SUBJECT||msg?.authorSubject!==env.OWNER_SUBJECT||msg.source!==source||msg.id!==id||
     msg.direct!==true||msg.cancelled!==false||msg.action!=='inventory-call-once'||
     msg.linkSent!==true||msg.listPending!==true||!Number.isSafeInteger(msg.issuedAt)||
     msg.issuedAt>Date.now()||Date.now()-msg.issuedAt>=120000||
     !Array.isArray(msg.phones)||msg.phones.length!==1||typeof msg.phones[0]!=='string'||
     !/^\+91[6-9]\d{9}$/.test(msg.phones[0]))return deny();
  const payload=JSON.stringify({id,source,audience,challenge,checkedAt:Date.now(),issuedAt:msg.issuedAt,
   ownerVerified:true,direct:true,cancelled:false,linkSent:true,listPending:true,phones:msg.phones,action:msg.action});
  const signature=await env.COMMAND_SIGNER.sign(new TextEncoder().encode(payload));
  return new Response(payload,{headers:{'Cache-Control':'no-store','X-Command-Signature':signature}});
 }catch{return deny()}
}};
