import {loadingTarget,requirePlan} from './schedule.js';
// All decisions are rechecked by Firestore on the atomic batch.
export const names=['Under review','Advance','Part Payment','Final balance','Paid in Full'];
export function paise(str) {
  if(!/^\d{1,8}(\.\d{1,2})?$/.test(String(str))) throw Error('Enter rupees with at most two decimal places.');
  const [a,b='']=String(str).split('.');
  const n=Number(a)*100+Number(b.padEnd(2,'0'));
  if(!n) throw Error('Enter a positive amount.');
  return n;
}
export const target=loadingTarget;
export const due=b=> b.stage===4||b.hold?0:b.stage===1?b.advance:b.stage===2?target(b)-b.paid:b.total-b.paid;
export const rupees=n=>'₹'+(n/100).toLocaleString('en-IN',{maximumFractionDigits:2});
export const legacyNo=n=>/^AZP\d{6}-\d{6}-\d{3}$/.test(n)&&n!=='AZP261215-093000-001';
export const validNo=n=>legacyNo(n)||/^AZP\d{6}-\d{6}-\d{4}$/.test(n);
export function projection(b) {
  return {number:b.number,due:due(b),stage:b.hold?0:b.stage,payments:b.stage===4?b.amounts:[]};
}
export function plan(q) {
  const total=paise(q.total_amount), advance=paise(q.booking_advance);
  if(total<100||advance>target({total})) throw Error('Advance exceeds 90% of the total. Check the quotation.');
  if(!validNo(q.quotation_number)) throw Error('Check quotation number.');
  // Pre-existing quotes have no selector. Preserve their exact record shape.
  const terms={number:q.quotation_number,total,advance};
  if(q.paymentPlan!==undefined) terms.paymentPlan=requirePlan(q.paymentPlan);
  return terms;
}
export function ledger(db,api){
  const {doc,writeBatch,serverTimestamp,runTransaction,getDocFromServer}=api;
  const path=(...parts)=>doc(db,...parts);
  const read=async(...parts)=>(await getDocFromServer(path(...parts))).data();
  const get=n=>read('azpBooks',n);
  async function issue(q,uid){
    requirePlan(q.paymentPlan);
    const terms=plan(q), n=terms.number, id='HP'+n;
    if(!uid||legacyNo(n)||q.internalPilot||q.__backendId)throw Error('Only new quotations may be issued.');
    const key=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
    const b={...terms,key,stage:1,paid:0,amounts:[],hold:'',lastRef:'',issuer:uid,at:serverTimestamp()};
    const batch=writeBatch(db);
    batch.set(path('quotations',id),{...q,hdfcPlan:true});
    batch.set(path('azpBooks',n),b);
    batch.set(path('azpTickets',n),{...terms,key,issuer:uid});
    batch.set(path('azpDue',key),projection(b));
    try {await batch.commit()} catch(e) {
      // A lost acknowledgement must not replace a previously issued QR.
      if((await read('azpTickets',n).catch(()=>null))?.key!==key) throw e;
    }
    return {id,key};
  }
  async function confirm(input,actor) {
    const {number:n,amount,ref,stage,checked}=input;
    if(checked!==true || !validNo(n)||typeof ref!=='string'||!/^\d{12}$/.test(ref)||
      ![1,2,3].includes(stage)||!Number.isSafeInteger(amount)||amount<=0) throw Error('Verify the bank credit and 12-digit UPI reference.');
    const id='HP'+n;
    return runTransaction(db,async tx=>{
      const book=path('azpBooks',n), marker=path('azpUTR',ref), sale=path('salesBills',id);
      const a=(await tx.get(book)).data(), seen=(await tx.get(marker)).data();
      if(seen) {
        if(seen.number!==n||seen.amount!==amount||seen.stage!==stage) throw Error('UPI reference already used. Check bank records.');
        return seen.review?'review':'duplicate';
      }
      if(!a||a.number!==n||a.stage!==stage||a.hold) throw Error('Stage changed or on hold. Refresh Sales.');
      const q=(await tx.get(path('quotations',a.sourceId||id))).data();
      const old=(await tx.get(sale)).data(), expect=due(a);
      if(!q?.hdfcPlan || q.quotation_number!==n || plan(q).total!==a.total || plan(q).advance!==a.advance || q.paymentPlan!==a.paymentPlan ||
        (a.paid ? (!old||old.invoice_no!==id||old.linked_quotation_no!==n||old.received_amount!==a.paid/100||old.balance_due!==(a.total-a.paid)/100) : old))
        throw Error('Quotation or Sales mismatch. Reconcile before confirming.');
      const at=serverTimestamp(),review=amount!==expect;
      const b={...a,at};
      if(review) b.hold=ref;
      else {
        b.paid+=amount; b.amounts=[...a.amounts,amount]; b.lastRef=ref;
        // Stage 3 is the last payment. For full loading, skip the
        // intermediate receipt and collect the outstanding balance there.
        b.stage=stage===1 && (b.paymentPlan==='100'||b.paid===target(b)) ? 3 : stage+1;
        const now=new Date(),base=Number(q.base_amount??q.total_amount),packing=Math.round(base*.19),
          loading=Math.round(base*.08),unloading=Math.round(base*.10);
        const lines={packing,loading,unloading,transportation:base-packing-loading-unloading,
          electrification:Number(q.electrification_amount||0),transit_insurance:Number(q.transit_insurance||0),
          oda_charge:0,tax_amount:Number(q.gst_amount||0)};
        if(Math.round(Object.values(lines).reduce((t,v)=>t+v,0)*100)!==b.total)throw Error('Sales line totals do not match.');
        const bill=old||{invoice_no:id,invoice_date:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(now),
          linked_quotation_no:n,customer_name:q.customer_name,party_mobile:q.party_mobile||'',from_location:q.from_location||'',
          to_location:q.to_location||'',payment_mode:'UPI',payment_reference_no:'',description:q.service_type||'Shifting',
          ...lines,line_items:Object.entries(lines).map(([k,v])=>({name:({tax_amount:'GST',oda_charge:'ODA',transit_insurance:'Transit insurance'})[k]||k[0].toUpperCase()+k.slice(1),amount:v})).filter(row=>row.amount>0),
          total_amount:b.total/100,hdfcPlan:true,created_at:now.toISOString(),receipt_stages:[]};
        tx.set(sale,{...bill,receipt_stages:[...bill.receipt_stages,stage],received_amount:b.paid/100,
          balance_due:(b.total-b.paid)/100,received_full:b.stage===4});
        tx.set(path('salesBills',id,'moneyReceipts',String(stage)),
          {number:n,stage,ref,amount,received:b.paid,balance:b.total-b.paid,issued:at,actor});
      }
      tx.set(marker,{number:n,stage,actor,amount,expected:expect,review,at});
      tx.set(book,b);tx.set(path('azpDue',a.key),projection(b));
      return review?'review':'posted';
    }).catch(async error=>{
      // A concurrent post can win before second rule evaluation. Reconcile from the server.
      const m=await read('azpUTR',ref).catch(()=>null);
      if(m&&m.number===n&&m.amount===amount&&m.stage===stage)return m.review?'review':'duplicate';
      throw error;
    });
  }
  async function release(n,ref,reason) {
    if(!validNo(n)||!/^\d{12}$/.test(ref)||reason.trim().length<8)throw Error('Record the reconciliation first.');
    return runTransaction(db,async tx=>{
      const book=path('azpBooks',n), b=(await tx.get(book)).data();
      if(b?.hold!==ref)throw Error('Review changed. Reload.');
      b.hold=''; b.at=serverTimestamp();
      tx.update(path('azpUTR',ref),{resolvedAt:b.at,reason:reason.trim()});
      tx.set(book,b); tx.set(path('azpDue',b.key),projection(b));
    });
  }
  return {get,issue,confirm,release,read};
}
