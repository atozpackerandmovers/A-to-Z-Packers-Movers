function promiseTime(reply){
 if(typeof reply!=='string')return null;
 const words='शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह'.split(' ');
 const s=reply.normalize('NFC').replace(/[०-९]/gu,x=>String(x.charCodeAt(0)-2406)).replace(/पांच/g,'पाँच').replace(/छः|छह|छे/g,'छह')
 .replace(/^(?:(?:जी|हाँ|हां|ठीक है|मैं|हम|आप) ){0,4}/u,'')
 .replace(/(?: फिर)? (?:धन्यवाद|नमस्कार|थैंक यू)$/u,'')
 .replace(/^(?:आज )/,'');
 const action=/(?:^| )(?:मैं |हम )?(?:(?:सामान की |आइटम )?(?:लिस्ट|सूची) )?(?:(?:भर|भेज|दे)(?: कर| के)? (?:दूँगा|दूंगा|दूँगी|दूंगी|देंगे|देता हूँ|देता हूं|देती हूँ|देती हूं|देते हैं)|(?:भर|भेज)(?:ता|ती) (?:हूँ|हूं)|(?:फोन|कॉल|call) (?:करिए|कीजिए|करना|कर दीजिए))$/u.exec(s);

 const when=(action?s.slice(0,action.index):s).trim().replace(/ तक$/,'');
 const direct=/(?:फोन|कॉल|call) /.test(action?.[0]||'');
 if(!direct&&when==='अभी')return {kind:'now'};
 if(!direct&&/^शाम(?: को| में)?$/.test(when))return {kind:'evening'};
 const m=/^(?:(सुबह|दोपहर|शाम)(?: को| में)? )?(साढ़े |साढे )?([^ ]+?)(?: ([0-5][0-9]))? बजे$/.exec(when);
 if(!m)return null;
 let h=/^\d{1,2}$/.test(m[3])?Number(m[3]):words.indexOf(m[3]);
 if(m[2]&&m[4])return null;
 if(h<1||h>18)return null;
 if(m[1]==='शाम'&&h>=4&&h<=6)h+=12;
 else if(m[1]==='दोपहर'&&h>=1&&h<=4)h+=12;
 else if(m[1]==='दोपहर'&&h===12){}
 else if(m[1]==='सुबह'&&(h===10||h===11)){}
 else if(!m[1]&&h>=1&&h<=6)h+=12;
 else if(m[1]||h<10)return null;
 return {kind:direct?'callback':'promise',hour:h,minute:m[2]?30:Number(m[4]||0)};
}
export function eveningJob(event){
 if(!event||event.status!=='pending'||event.callback_allowed===false||event.suppressed===true)return null;
 const start=Date.parse(event.called_at),p=promiseTime(event.reply);
 if(!p||!Number.isFinite(start))return null;
 const midnight=Math.floor((start+19800000)/86400000)*86400000-19800000;
 let due;
 if(p.kind==='now') due=Date.parse(event.finished_at||event.called_at)+1800000;
 else if(p.kind==='evening')due=midnight+66600000;
 else {
   const target=midnight+p.hour*3600000+p.minute*60000;
   if(target<=start)return null;
   due=target+(p.kind==='callback'?0:900000);
 }
 if(!Number.isFinite(due)||due<=start||due<midnight+36000000||due>=midnight+68400000)return null;
 return {...event,due_at:new Date(due).toISOString(),callback_allowed:true,suppressed:false};
}
export function withinMinute(job,now){
 const due=Date.parse(job?.due_at);
 const hour=new Date(now+19800000).getUTCHours();
 return hour>=10&&hour<19&&now>=due&&now<due+120000;
}
