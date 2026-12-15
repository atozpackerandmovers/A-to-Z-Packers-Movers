import {store,watch,isTest} from './session.js';
import {validNo,names,rupees} from './ledger.js';
import {start,action,add} from './receipt.js';
import {download} from './receipt.js';
const key=location.hash.slice(1);
const closed=()=>{start('Payment unavailable');add('p','Check your connection and reopen the quotation. Please do not pay again.');action('Refresh',()=>location.reload(),'muted')};
function display(d){
  if(!d||d.number!=='AZP261215-093000-001'||!Number.isSafeInteger(d.due)||![0,1,2,3,4].includes(d.stage))return closed();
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
  add('p','AZ PACKERS AND MOVERS · HDFC Bank');
  add('p','Internal check only. Do not transfer funds.','notice');
  action('Refresh status',()=>location.reload(),'muted');
}
if(!/^[a-f0-9]{64}$/.test(key) || window.top!==window.self)closed();
else watch(key,display,closed);
window.addEventListener('hashchange',()=>location.reload());
window.addEventListener('offline',closed);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
