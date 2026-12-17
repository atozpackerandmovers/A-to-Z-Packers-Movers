import {asOwner} from './reprint-source.js';
import {loadOriginal,supported} from './reprint-data.js';
import {renderGreen} from './green.js';

const n=location.hash.slice(1);
const panel=document.getElementById('panel');
let timer,href,file,ended=false;
function add(tag,text,css='') {
  const el=document.createElement(tag);
  el.textContent=text;
  el.className=css;
  panel.append(el);
  return el;
}
function clearFile() {
  clearTimeout(timer);
  if(href) URL.revokeObjectURL(href);
  href=file=null;
  panel.replaceChildren();
}
function end() {
  ended=true;
  clearFile();
  add('h1','PDF session closed');
  add('p','Reopen this quotation from History to download another copy.');
}
function feedback(message) {
  panel.querySelector('[role="alert"]')?.remove();
  add('p',message,'notice').setAttribute('role','alert');
}
function message(e) {
  switch(e.code) {
    case 'permission-denied': case 'firestore/permission-denied':
      return 'Use the Google account authorised for Sales. This account cannot read the saved payment details.';
    case 'auth/popup-closed-by-user': case 'auth/cancelled-popup-request':
      return 'Sign-in cancelled. Tap the button to try again.';
    case 'auth/popup-blocked':
      return 'Open this page in Chrome and allow the Google sign-in window.';
    case 'quote-mismatch':
      return 'The saved quotation and payment QR could not be matched. Refresh once, then check the original in Sales.';
    case 'quote-hold':
      return 'This payment is under review. Check Sales before sharing a payment QR.';
    case 'unavailable': case 'auth/network-request-failed': case 'deadline-exceeded':
      return 'Check your internet connection and try again.';
    default:
      return 'Could not prepare the PDF. Check your connection and reopen the quotation in Chrome.';
  }
}
async function prepare() {
  const {q,key,settled}=await asOwner(read=>loadOriginal(n,read));
  if(ended) return;
  const url='https://atozpackersmovers.in/hdfc/pay/?v=tap-upi-2#'+key;
  const image=await window.AzpQRCode.toDataURL(url,{width:440,margin:4,errorCorrectionLevel:'M'});
  if(ended) return;
  const pdf=renderGreen(window.jspdf.jsPDF,q,{url,image});
  file=new File([pdf.output('blob')],'Quotation_'+n+'.pdf',{type:'application/pdf'});
  href=URL.createObjectURL(file);
  panel.replaceChildren();
  add('small',n);
  add('h1',q.customer_name);
  add('p',q.from_location+' → '+q.to_location);
  add('h2','₹'+Number(q.total_amount).toLocaleString('en-IN')+' · '+
    (q.paymentPlan==='100'?'100% at loading':'90% at loading, 10% at unloading'));
  if(settled) add('p','Paid in full. This is the original quotation, not a payment request.','notice');
  const link=add('a','Download PDF');
  link.href=href;
  link.download=file.name;
  if(navigator.share && navigator.canShare?.({files:[file]})) {
    add('button','Share PDF','muted').onclick=async()=>{
      try { await navigator.share({files:[file],title:'Quotation '+n}); }
      catch(e) { if(!ended && e.name!=='AbortError') feedback('Download the PDF and share it from Files.'); }
    };
  }
  add('small','Signed out. This copy is available here for five minutes.');
  add('button','Close this copy','muted').onclick=end;
  timer=setTimeout(end,300000);
}
function start() {
  clearFile();
  if(window.top!==window.self || !supported(n)) {
    add('h1','Open a saved quotation from History.');
    return;
  }
  add('small','Quotation · '+n);
  add('h1','Get the original PDF');
  add('p','Sign in with the owner’s Google account to use the saved payment QR on this device. You will be signed out automatically.');
  const button=add('button','Continue with Google');
  add('small','No payment will be confirmed and no SMS will be sent.');
  button.onclick=async()=>{
    if(button.disabled || ended) return;
    panel.querySelector('[role="alert"]')?.remove();
    button.disabled=true;
    button.textContent='Checking the saved quotation…';
    try { await prepare(); }
    catch(e) { if(!ended){ start(); feedback(message(e)); } }
  };
}
window.addEventListener('hashchange',end);
window.addEventListener('pagehide',end);
start();
