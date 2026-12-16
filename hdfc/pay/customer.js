import {store,watch,isTest} from './session.js';
import {validNo,names,rupees} from './ledger.js';
import {start,action,add,panel} from './receipt.js';
import {download} from './receipt.js';
const key=location.hash.slice(1);
let expiry;
function invalidate(){
  clearTimeout(expiry);
  panel.querySelector('a[data-upi]')?.removeAttribute('href');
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
  add('p','AZ PACKERS AND MOVERS');add('small','HDFC Bank · '+(isTest?'Test only':'9338888550@hdfc'));
  add('p','Already paid? Wait for our office to confirm the bank credit. Do not pay twice.','notice');
  if(isTest)add('button','Payment disabled for test').disabled=true;
  else {
    const button=action('Continue to UPI · '+rupees(d.due),async()=>{
      panel.querySelector('[data-upi-help]')?.remove();
      button.textContent='Checking amount…';
      let limit;
      try {
        const fresh=await Promise.race([
          store.read('azpDue',key),
          new Promise((_,reject)=>{limit=setTimeout(()=>reject(Error('Timed out')),10000)})
        ]);
        // A newer live snapshot must always win over an older in-flight check.
        if(!panel.contains(button))return;
        if(document.hidden || !navigator.onLine || location.hash.slice(1)!==key)return closed();
        if(!fresh || fresh.due!==d.due || fresh.stage!==d.stage || fresh.number!==d.number){
          closed();return;
        }
        const params=new URLSearchParams({ver:'01',mode:'01',purpose:'00',mc:'0000',qrMedium:'02',pa:'9338888550@hdfc',pn:'AZ PACKERS AND MOVERS',am:(d.due/100).toFixed(2),cu:'INR',tn:d.number+' S'+d.stage});
        const uri='upi://pay?'+params.toString().replace(/\+/g,'%20');
        const link=add('a','Open UPI app · '+rupees(d.due));
        link.dataset.upi='ready';
        link.href=uri;
        link.referrerPolicy='no-referrer';
        link.draggable=false;
        button.replaceWith(link);
        const help=add('p','If your app does not open, use the browser menu to open this page in Chrome on a phone with a UPI app.');
        help.dataset.upiHelp='';
        link.after(help);
        const deadline=Date.now()+30000;
        function expire(){
          if(!panel.contains(link))return;
          invalidate();
          link.replaceWith(button);
          button.textContent='Check amount again';
          help.textContent='The link expired. Check the amount again before continuing.';
        }
        expiry=setTimeout(expire,30000);
        let requested=false;
        // Keep this native link synchronous. Do not launch apps on timers.
        link.addEventListener('click',e=>{
          if(!e.isTrusted || requested || !panel.contains(link)){
            e.preventDefault();return;
          }
          if(!navigator.onLine || document.hidden || location.hash.slice(1)!==key){
            e.preventDefault();closed();return;
          }
          if(Date.now()>=deadline){e.preventDefault();expire();return;}
          requested=true;
          clearTimeout(expiry);
          help.textContent='If the UPI app did not open, open this page in Chrome. If you paid or the payment is pending, do not pay again.';
          // After the default link action, block a second tap. The app launch
          // itself is never treated as a payment confirmation.
          setTimeout(()=>{
            link.removeAttribute('href');
            if(panel.contains(link))link.remove();
          },0);
        });
        link.focus();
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
window.addEventListener('pagehide',invalidate);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden && panel.querySelector('a[data-upi]')){
    const link=panel.querySelector('a[data-upi]');
    invalidate();
    link.replaceWith(document.createTextNode('Use Refresh status to check the current balance. Do not pay twice.'));
  }
});
