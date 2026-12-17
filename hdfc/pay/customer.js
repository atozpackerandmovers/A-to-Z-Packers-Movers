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
  const amount=rupees(d.due);
  add('p','AZ PACKERS AND MOVERS · HDFC Bank','merchant');
  add('p','Already paid or pending? Do not pay again. Stop if your app shows a security alert.','notice');
  if(isTest)add('button','Payment disabled for test').disabled=true;
  else {
    const box=add('div','Checking amount…');
    box.dataset.bankQr='';
    verifyAndShow(box,d,amount);
  }
  action('Refresh status',()=>location.reload(),'muted');
}
const payee='9338888550@hdfc';
function ready(){
  return !document.hidden && navigator.onLine && location.hash.slice(1)===key;
}
async function verifyAndShow(box,d,amount){
  let limit;
  try {
    const fresh=await Promise.race([
      store.read('azpDue',key),
      new Promise((_,reject)=>{limit=setTimeout(()=>reject(Error('Timed out')),10000)})
    ]);
    if(!panel.contains(box))return;
    if(!ready()||!fresh||fresh.due!==d.due||fresh.stage!==d.stage||fresh.number!==d.number)return closed();

    // A native link preserves the user's tap. Never mark a launch as a payment.
    // The static HDFC QR remains unchanged for camera scans on another device.
    const ref='AZ'+Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('');
    const params=new URLSearchParams({
      pa:payee,pn:'AZ PACKERS AND MOVERS',tr:ref,tn:d.number+' S'+d.stage,
      am:(d.due/100).toFixed(2),cu:'INR'
    });
    const uri='upi://pay?'+params.toString().replace(/\+/g,'%20');
    const deadline=Date.now()+90000;
    let requested=false;
    function finish(message){
      if(!panel.contains(box))return;
      clearTimeout(expiry);
      box.replaceWith(document.createTextNode(message));
    }
    const expire=()=>finish('Refresh status to confirm the latest amount before paying.');
    function open(e){
      if(!e.isTrusted||requested||!panel.contains(box)){
        e.preventDefault();return;
      }
      if(!ready()){e.preventDefault();closed();return}
      if(Date.now()>=deadline){e.preventDefault();expire();return}
      requested=true;
      // Let the browser dispatch this single navigation before removing both links.
      setTimeout(()=>finish('Check your UPI app. If nothing opened, open this page in Chrome on your phone. If debited or pending, do not pay again.'),0);
    }
    function link(cls){
      const a=document.createElement('a');
      a.className=cls;
      a.href=uri;
      a.referrerPolicy='no-referrer';
      a.draggable=false;
      a.addEventListener('click',open);
      return a;
    }
    const pay=link('pay');
    pay.textContent='Pay '+amount+' with UPI';
    const info=document.createElement('small');
    info.textContent='Tap the button or QR to open your UPI app.';
    const scan=link('scan');
    scan.setAttribute('aria-label','Open UPI app for '+amount);
    const qr=document.createElement('img');
    qr.alt='HDFC Bank QR for AZ PACKERS AND MOVERS';
    qr.width=196;
    qr.height=196;
    qr.draggable=false;
    qr.onerror=()=>{if(panel.contains(box))closed()};
    qr.src='./hdfc-upi.png';
    scan.append(qr);
    const details=document.createElement('p');
    details.textContent='Scanning with another phone? Enter '+amount+'.';
    const id=document.createElement('small');
    id.textContent='Verify UPI ID · '+payee;
    box.replaceChildren(pay,info,scan,details,id);
    expiry=setTimeout(expire,90000);
  }catch{
    if(panel.contains(box))closed();
  }finally{clearTimeout(limit)}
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
