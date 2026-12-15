import {store,watch,isTest} from './session.js';
import {validNo,names,rupees} from './ledger.js';
import {start,action,add,panel} from './receipt.js';
import {download} from './receipt.js';
const key=location.hash.slice(1);
const closed=()=>{start('Payment unavailable');add('p','Check your connection and reopen the quotation. Please do not pay again.');action('Refresh',()=>location.reload(),'muted')};
function display(d){
  if(!d||!validNo(d.number)||!Number.isSafeInteger(d.due)||![0,1,2,3,4].includes(d.stage))return closed();
  start(names[d.stage],d.number);
  if(d.stage===0){add('p','A bank entry needs review. Do not pay again.','notice');return}
  add('strong',rupees(d.due),d.stage===4?'settled':'');
  if(d.stage===4){
    add('p','All payments confirmed. No balance due.');
    const total=d.payments.reduce((a,v)=>a+v,0);let received=0;
    const rows=d.payments.map((amount,i)=>({amount,stage:i===d.payments.length-1?3:i+1,received:received+=amount,balance:total-received}));
    action('Download Paid in Full receipt',()=>download(d.number,rows));return;
  }
  if(d.due<1)return closed();
  add('p','AZ PACKERS AND MOVERS');add('small','HDFC Bank · '+(isTest?'Test only':'9338888550@hdfc'));
  add('p','Already paid? Wait for our office to confirm the bank credit. Do not pay twice.','notice');
  if(isTest)add('button','Payment disabled for test').disabled=true;
  else {const button=action('Pay '+rupees(d.due)+' via UPI',async()=>{
    try{
      const fresh=await store.read('azpDue',key);
      if(!fresh||fresh.due!==d.due||fresh.stage!==d.stage||fresh.number!==d.number)return display(fresh);
      const params=new URLSearchParams({ver:'01',mode:'01',purpose:'00',mc:'0000',qrMedium:'02',pa:'9338888550@hdfc',pn:'AZ PACKERS AND MOVERS',am:(d.due/100).toFixed(2),cu:'INR',tn:d.number+' S'+d.stage});
      const uri='upi://pay?'+params.toString().replaceAll('+','%20');
      if(document.hidden || !navigator.onLine || !panel.contains(button))return closed();
      location.href=uri;
    }catch{closed()}
  });}
  action('Refresh status',()=>location.reload(),'muted');
}
if(!/^[a-f0-9]{64}$/.test(key) || window.top!==window.self)closed();
else watch(key,display,closed);
window.addEventListener('hashchange',()=>location.reload());
window.addEventListener('offline',closed);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
