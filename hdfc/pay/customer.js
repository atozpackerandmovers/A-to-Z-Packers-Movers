import {store,watch,isTest} from './session.js';
import {validNo,names,rupees} from './ledger.js';
import {start,action,add,panel} from './receipt.js';
import {download} from './receipt.js';
const key=location.hash.slice(1);
let expiry;
function invalidate(){
  clearTimeout(expiry);
  panel.querySelector('[data-bank-qr]')?.remove();
}
const closed=()=>{invalidate();start('Payment unavailable');add('p','Check your connection and reopen the quotation. Please do not pay again.');action('Refresh',()=>location.reload(),'muted')};
function display(d){
  invalidate();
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
  add('p','AZ PACKERS AND MOVERS · HDFC Bank');
  add('p','Already paid, debited or pending? Do not pay again. Check your bank and wait for confirmation.', 'notice');
  if(isTest)add('button','Payment disabled for test').disabled=true;
  else {
    const button=action('Show HDFC QR · '+rupees(d.due),async()=>{
      button.textContent='Checking amount…';
      let limit;
      try {
        const fresh=await Promise.race([
          store.read('azpDue',key),
          new Promise((_,reject)=>{limit=setTimeout(()=>reject(Error('Timed out')),10000)})
        ]);
        if(!panel.contains(button))return;
        if(document.hidden || !navigator.onLine || location.hash.slice(1)!==key)return closed();
        if(!fresh || fresh.due!==d.due || fresh.stage!==d.stage || fresh.number!==d.number)return closed();

        // Keep the stored bank QR unchanged. Its UPI payload has no amount.
        const box=document.createElement('div');
        box.dataset.bankQr='';
        const qr=document.createElement('img');
        qr.src='./hdfc-upi.png';
        qr.alt='HDFC Bank UPI QR for AZ PACKERS AND MOVERS';
        qr.width=245;
        qr.draggable=false;
        qr.onerror=()=>{if(panel.contains(box))closed()};
        const check=document.createElement('p');
        check.textContent='Scan in your UPI app. Verify AZ PACKERS AND MOVERS (9338888550@hdfc) and enter '+rupees(d.due)+'.';
        const help=document.createElement('small');
        help.textContent='On this phone, take a screenshot and select it in Scan & Pay → Gallery. If a security alert appears, stop and contact support.';
        const hide=()=>{
          if(!panel.contains(box))return;
          clearTimeout(expiry);
          box.replaceWith(button);
          button.textContent='Check amount and show QR again';
        };
        const done=document.createElement('button');
        done.className='muted';
        done.textContent='Hide QR';
        done.onclick=hide;
        box.append(qr,check,help,done);
        button.replaceWith(box);
        expiry=setTimeout(hide,90000);
      }catch{
        if(panel.contains(button))closed();
      }finally{clearTimeout(limit)}
    });
  }
  action('Refresh status',()=>location.reload(),'muted');
}
if(!/^[a-f0-9]{64}$/.test(key) || window.top!==window.self)closed();
else watch(key,display,closed);
window.addEventListener('hashchange',()=>location.reload());
window.addEventListener('offline',closed);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
function leave(){
  const box=panel.querySelector('[data-bank-qr]');
  if(box)box.replaceWith(document.createTextNode('Refresh the status to check your balance. Do not pay twice.'));
  invalidate();
}
window.addEventListener('pagehide',leave);
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave()});
