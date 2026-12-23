// Inline inside the Aman entry module, before writeOnce. No outbound actions.
function followup(e,ownerPhone){
 const t=e.telephony_data;
 if(e.status!=='completed'||e.agent_id!==AGENT_ID||!validUuid(e.id)||e.answered_by_voice_mail||t?.call_type!=='outbound'||!t.provider_call_id||(t.provider&&t.provider!=='vobiz'))return;
 const phone=phoneIN(t.to_number);
 if(!ownerPhone||phone===phoneIN(ownerPhone)||(e.user_number&&phoneIN(e.user_number)!==phone))return;
 const dialogue=turns(e.transcript);
 const lines=dialogue.filter(x=>x.user).map(x=>x.v);
 let reply=lines.at(-1);
 if(/^(?:जी|ठीक है|धन्यवाद|नमस्कार|ओके|ok|okay|thank you)$/.test(reply||''))reply=lines.at(-2);
 if(!reply||reply.length>160||/[0-9]{5}/.test(reply))return;
 const refuse=/^(?:जी |please )?(?:मुझे )?(?:सर्विस नहीं चाहिए|दिलचस्पी नहीं है|कॉल मत करना|दोबारा कॉल मत कीजिए|not interested|do not call me|don't call me|no longer interested)$/u;
 const later=/^(?:जी |हाँ |हां )?(?:मैं |हम )?(?:(?:आज |कल )?(?:सुबह|दोपहर|शाम|रात|बाद में|कल)(?: को| में)?(?: [0-9]{1,2} बजे)? (?:मैं )?(?:(?:सामान की |आइटम )?(?:लिस्ट|सूची) )?(?:भर|भेज|बता|दे) (?:दूंगा|दूँगा|दूंगी|दूँगी|देंगे)|(?:आज |कल )?(?:शाम को|सुबह|बाद में|कल)(?: [0-9]{1,2} बजे)? (?:फोन|कॉल|call) (?:करिए|कीजिए|करना|कर दीजिए)|call me (?:later|tomorrow|this evening)|i will send the list (?:later|tomorrow|this evening))$/u;
 const opt=lines.find(x=>refuse.test(x)||/कॉल मत|फोन मत|दोबारा मत|do not call|don't call|not interested/.test(x));
 if(opt)reply='Do not call';
 const before=dialogue[dialogue.findLastIndex(x=>x.user&&x.v===reply)-1];
 const timing=promiseTime(reply);
 const genuine=timing&&(/भर|भेज|दूँ|दूं|देंगे|कॉल|फोन|call/.test(reply)||(before&&!before.user&&/कब तक|किस समय|कितने बजे/.test(before.v)&&/लिस्ट|सूची|भर|भेज/.test(before.v)));
 const status=opt?'not_interested':(later.test(reply)||genuine)&&!lines.some(x=>/मत |नहीं|do not|don't|save|सेव|भेज दिया|भर दिया|already sent/.test(x))?'pending':null;
 if(!status)return;
 return {status,contact_number:phone,reply,called_at:new Date(e.created_at).toISOString()};
}
async function storeFollowup(e,auth,entry){
 const url='https://firestore.googleapis.com/v1/projects/a-to-z-item-list/databases/(default)/documents/aman_followups/'+e.id;
 const opts={redirect:'manual',headers:{Authorization:auth,'Content-Type':'application/json'}};
 const fields=Object.fromEntries(Object.entries(entry).map(([k,stringValue])=>[k,{stringValue}]));
 const r=await fetch(url+'?currentDocument.exists=false',{...opts,method:'PATCH',signal:AbortSignal.timeout(8000),body:JSON.stringify({fields})});
 need(r.ok||[409,412].includes(r.status),'write_unconfirmed');
 const read=await fetch(url,{...opts,signal:AbortSignal.timeout(8000)});
 need(read.ok,'readback_failed');
 const doc=await read.json();
 need(Object.entries(entry).every(([k,v])=>doc.fields?.[k]?.stringValue===v),'record_conflict');
}
