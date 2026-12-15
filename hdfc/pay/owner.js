import {store,prepareOffice,login,logout} from './session.js';
import {validNo,names,rupees,paise,due} from './ledger.js';
import {panel,start,action,add,download} from './receipt.js';
const number=location.hash.slice(1);
let actor,ttl;
function input(title,type='text'){
  const label=add('label',title), el=add('input','');
  label.htmlFor=el.id='f'+panel.children.length;el.type=type;el.autocomplete='off';return el;
}
async function refresh(){
  const b=await store.get(number);
  if(!b||b.number!==number)throw Error('Review the quotation number.');
  const id='HP'+number,q=await store.read('quotations',id);
  const sale=b.paid?await store.read('salesBills',id):null;
  if(b.paid&&(!sale||sale.received_amount!==b.paid/100))throw Error('Reload to verify Sales.');
  const rows=await Promise.all((sale?.receipt_stages||[]).map(i=>store.read('salesBills',id,'moneyReceipts',String(i))));
  start('Sales · Money Receipt',number);
  add('h2',q.customer_name);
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
  action('Download original quotation',async()=>{
    const {renderOriginal}=await import('./original.js');
    await renderOriginal({...q,__backendId:id,items:q.items||JSON.parse(q.items_json||'[]')});
  },'muted');
  action('Show original quotation QR',async()=>{
    const {paymentOrigin}=await import('./session.js');
    const block=add('div','');block.style.textAlign='center';
    const img=document.createElement('img');
    img.src=await window.AzpQRCode.toDataURL(paymentOrigin+'/hdfc/pay/#'+b.key,{width:232,margin:4});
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
    try{await refresh()}catch(e){await logout();throw Error('Access unavailable. Check the owner account, quotation and connection.')}
  });
}
window.addEventListener('hashchange',()=>location.reload());
init().catch(()=>start('Reopen Sales to verify access.'));
