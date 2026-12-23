// No parsing arbitrary clocks. Only the approved same-evening promise, IST.
// The provider configuration must attest a 300-second hard cap before dispatch.
export function eveningJob(event){
  if(event.suppressed===true||event.callback_allowed===false||event.status!=='pending'||typeof event.reply!=='string')return null;
  if(!/^(?:जी |हाँ |हां )?(?:मैं |हम )?(?:आज )?शाम(?: को| में)? (?:मैं )?(?:(?:सामान की |आइटम )?(?:लिस्ट|सूची) )?(?:भर|भेज|बता|दे) (?:दूंगा|दूँगा|दूंगी|दूँगी|देंगे)$/u.test(event.reply))return null;
  const start=Date.parse(event.called_at);
  if(!Number.isFinite(start)||!event.called_at.endsWith('Z'))return null;
  const day=new Date(start+19800000).toISOString().slice(0,10);
  const due=day+'T13:00:00.000Z';
  if(start>=Date.parse(due))return null;
  return {...event,due_at:due,callback_allowed:true,suppressed:false};
}
export function withinMinute(job,now){
 const due=Date.parse(job?.due_at);
 return Number.isFinite(now)&&now>=due&&now<due+60000;
}
