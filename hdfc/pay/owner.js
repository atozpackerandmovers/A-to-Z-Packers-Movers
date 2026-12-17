import {upgrades,store,prepareOffice,login,logout} from './session.js';
import {legacyNo,validNo,names,rupees,paise,due} from './ledger.js';
import {panel,start,action,add,download} from './receipt.js';
const number=location.hash.slice(1);
let actor,ttl;
function input(title,type='text'){
  const label=add('label',title), el=add('input','');
  label.htmlFor=el.id='f'+panel.children.length;el.type=type;el.autocomplete='off';return el;
}
async function reviewOld() {
  const review=await upgrades.inspect(number);
  if(review.existing)return refresh();
  const {q,total,advance}=review;
  start('Review unpaid quotation',number);
  add('h2',q.customer_name);
  add('p',[q.from_location,q.to_location].filter(Boolean).join(' → '));
  add('p','Total '+rupees(total)+' · Original advance '+rupees(advance));
  const target=Math.floor((9*total+5)/10);
  add('p','At loading '+rupees(target-advance)+' · Final balance '+rupees(total-target));
  add('p','Only proceed if the customer agrees to these terms. An earlier PDF can still accept payments. Replace it with the new PDF. No message will be sent.','notice');
  const ok=input('I checked bank credits, cash, pending transfers and Sales. No payment has been made for this quotation.','checkbox');
  action('Enable instalment QR',async()=>{
    if(!ok.checked)throw Error('Check for previous payments before continuing.');
    if(!confirm('Enable instalments on '+number+' with advance '+rupees(advance)+'? This locks the quotation terms.'))return;
    await upgrades.activate(review,actor,true);
    await refresh();
  });
  action('Sign out',async()=>{clearTimeout(ttl);await logout();location.reload()},'muted');
}
async function refresh(){
  const b=await store.get(number);
  if(!b||b.number!==number)throw Error('Review the quotation number.');
  const id='HP'+number,q=await store.read('quotations',b.sourceId||id);
  if(legacyNo(number)){
    if(!b.sourceId||!q?.hdfcPlan||q.quotation_number!==number)throw Error('Check the original quotation.');
    await upgrades.checkSales(number);
  }
  if(!q || q.paymentPlan!==b.paymentPlan)throw Error('Check the original payment plan.');
  const sale=b.paid?await store.read('salesBills',id):null;
  if(b.paid&&(!sale||sale.received_amount!==b.paid/100))throw Error('Reload to verify Sales.');
  const rows=await Promise.all((sale?.receipt_stages||[]).map(i=>store.read('salesBills',id,'moneyReceipts',String(i))));
  start('Sales · Money Receipt',number);
  add('h2',q.customer_name);
  add('p',b.paymentPlan==='100'?'100% at loading':'90% at loading · 10% at unloading');
  add('p','Total '+rupees(b.total)+'  ·  Received '+rupees(b.paid)+'  ·  Balance '+rupees(b.total-b.paid));
  add('p', [q.from_location,q.to_location].filter(Boolean).join(' → '));
  if(b.hold){
    const held=await store.read('azpUTR',b.hold);
    add('p','Review required · '+b.hold+' · '+rupees(held.amount)+' against '+rupees(held.expected)+'. Do not collect again until reconciled.','notice');
    const reason=input('Refund or reconciliation record');
    action('Resume after reconciliation',async()=>{
      if(!confirm('Confirm this discrepancy was settled outside this flow. No receipt will be created for it.'))return;
      await store.release(number,b.hold,reason.value);await refresh();
    });
  }else if(b.stage!==4){
    add('h2',names[b.stage]+' due');add('strong',rupees(due(b)));
    const amount=input('Amount credited in HDFC (₹)','number');amount.min='0.01';amount.step='0.01';amount.inputMode='decimal';
    const ref=input('12-digit UPI reference');ref.inputMode='numeric';ref.maxLength=12;
    const ok=input('I matched this quotation, amount and reference to a successful HDFC credit.','checkbox');
    action('Payment Confirm',async()=>{
      const v=paise(amount.value);
      if(!ok.checked||!/^\d{12}$/.test(ref.value))throw Error('Check the bank credit and enter the 12-digit reference.');
      if(!confirm((v!==due(b)?'Amount differs. Hold for review?':'Record this bank credit?')+'\n'+number+' · '+rupees(v)+'\nUPI '+ref.value))return;
      const result=await store.confirm({number,stage:b.stage,ref:ref.value,amount:v,checked:true},actor);
      await refresh();
      if(result==='duplicate')add('p','Already recorded. No new receipt was created.','notice');
    });
  }else add('h2','Paid in Full · ₹0 due','settled');
  if(rows.length){
    add('hr','');add('h2','Saved money receipts');
    rows.forEach((r,i)=>action((r.stage===3?'Paid in Full':names[r.stage])+' · '+rupees(r.amount)+' · PDF',()=>download(number,rows.slice(0,i+1),q.customer_name),'muted'));
    if(b.stage===4)add('small','The final bill is saved under Sales History · '+id+'.');
  }
  action(legacyNo(number)?'Download updated quotation PDF':'Download original quotation',async()=>{
    const {renderOriginal}=await import('./original.js');
    await renderOriginal({...q,__backendId:b.sourceId||id,items:q.items||JSON.parse(q.items_json||'[]')});
  },'muted');
  action('Show original quotation QR',async()=>{
    const {paymentOrigin}=await import('./session.js');
    const block=add('div','');block.style.textAlign='center';
    const img=document.createElement('img');
    img.src=await window.AzpQRCode.toDataURL(paymentOrigin+'/hdfc/pay/?v=tap-upi-2#'+b.key,{width:232,margin:4});
    img.alt='Quotation QR';block.append(img);
  },'muted');
  action('Refresh Sales',refresh,'muted');
  action('Sign out',async()=>{clearTimeout(ttl);await logout();location.reload()},'muted');
}
async function init(){
  if(window.top!==window.self||!validNo(number))return start('Open this quotation from Sales.');
  await prepareOffice();
  start('Sales · Money Receipt',number);
  add('p','Only the owner can confirm a credit. Check HDFC before recording a payment.');
  action('Continue with Google',async()=>{
    actor=await login();clearTimeout(ttl);
    ttl=setTimeout(()=>{start('Session ended');logout().finally(()=>location.reload())},14*60000);
    try{if(legacyNo(number))await reviewOld();else await refresh()}
    catch(e){await logout();throw Error(e.code?'Check the owner account and connection.':e.message)}
  });
}
window.addEventListener('hashchange',()=>location.reload());
init().catch(()=>start('Reopen Sales to verify access.'));
