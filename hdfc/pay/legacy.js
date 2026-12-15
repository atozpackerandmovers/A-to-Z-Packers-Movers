// Owner-only opt-in for a single unpaid, unambiguous quotation. No record is copied.
import {legacyNo,plan,projection} from './ledger.js';
const stop=()=>{throw Error('Review the original quotation, payment history and Sales. No PDF can be issued here.')};
const badStatus=x=>!/^unpaid$/i.test(String(x||'').trim()) &&
  /cancel|paid|received|closed|refund|settled|confirmed|booked|expired|rejected|lost|pending payment|payment pending/i.test(String(x||''));
const snapshot=q=>JSON.stringify(q,(_,v)=>v && Object.getPrototypeOf(v)===Object.prototype
  ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v);
export function validateLegacy(q,n,status) {
  if(!legacyNo(n)||!q||q.quotation_number!==n||q.internalPilot||q.hdfcPlan||q.isRevision||q.originalQuotationId||
    !q.customer_name?.trim()||!q.quotation_date||!q.valid_till||q.valid_till<new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date())||
    !/^\d{4}-\d\d-\d\d$/.test(q.valid_till)||!Number.isFinite(Date.parse(q.valid_till))||
    [q.status,q.followUpStatus,q.quotationStatus,q.payment_status,q.paymentStatus,status?.status,status?.followUpStatus].some(badStatus)||
    q.payment_pending||q.pendingPayment||q.received_full||q.paid||q.payment_reference_no||q.utr||q.confirmedDate||status?.confirmedDate||
    q.receipt_stages?.length||q.receipts?.length||q.payments?.length||
    ['received_amount','receivedAmount','paid_amount','paidAmount','advance_received','advanceReceived','total_received','amount_paid'].some(k=>Number(q[k]??0)!==0))stop();
  const {total,advance}=plan(q);
  if(typeof q.total_amount!=='number'||typeof q.booking_advance!=='number'||advance>=Math.floor((9*total+5)/10)||
    Number(q.totalAmount??q.total_amount)!==q.total_amount||
    (q.balance_amount!=null && Math.round(q.balance_amount*100)!==total-advance))stop();
  const lines=[q.base_amount??q.total_amount,q.electrification_amount??0,q.transit_insurance??0,q.gst_amount??0];
  if(lines.some(v=>!Number.isFinite(v)||v<0)||Math.round(lines.reduce((a,v)=>a+v,0)*100)!==total)stop();
  if(!Array.isArray(q.items??JSON.parse(q.items_json||'[]')))stop();
  return {total,advance,number:n};
}
export function legacyStore(db,api) {
  const path=(...parts)=>api.doc(db,...parts);
  const read=async(...parts)=>(await api.getDocFromServer(path(...parts))).data();
  const matches=async(collection,field,value)=> (await api.getDocsFromServer(
    api.query(api.collection(db,collection),api.where(field,'==',value),api.limit(2)))).docs;
  async function checkSales(n) {
    const results=await Promise.all(['linked_quotation_no','quotation_number','quotationNo','quotationId','linkedQuotationNo']
      .map(field=>matches('salesBills',field,n)));
    if(results.some(rows=>rows.some(row=>row.id!=='HP'+n||!row.data().hdfcPlan)))stop();
  }
  async function inspect(n) {
    if(!legacyNo(n))stop();
    // Private owner read first. A prior activation always leads back to the same ticket.
    const b=await read('azpBooks',n);
    if(b){if(!b.sourceId)stop();return {existing:true,sourceId:b.sourceId}}
    const [quotes,children,status,sale]=await Promise.all([matches('quotations','quotation_number',n),
      matches('quotations','originalQuotationId',n),read('quotationStatuses',n),read('salesBills','HP'+n),checkSales(n)]);
    if(quotes.length!==1||children.length||sale)stop();
    const q=quotes[0].data(),sourceId=quotes[0].id;
    if(!/^[a-zA-Z0-9_-]{1,160}$/.test(sourceId))stop();
    return {...validateLegacy(q,n,status),sourceId,q};
  }
  async function activate(review,actor,checked) {
    if(!actor||checked!==true||!review?.q)stop();
    const n=review.number;
    const fresh=await inspect(n);
    if(fresh.existing)return;
    if(fresh.sourceId!==review.sourceId)stop();
    const src=path('quotations',review.sourceId),book=path('azpBooks',n);
    const key=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
    await api.runTransaction(db,async tx=>{
      const prior=(await tx.get(book)).data();
      if(prior){if(prior.sourceId!==review.sourceId)stop();return}
      const q=(await tx.get(src)).data(),status=(await tx.get(path('quotationStatuses',n))).data();
      if((await tx.get(path('salesBills','HP'+n))).exists()||snapshot(q)!==snapshot(review.q))stop();
      const terms=validateLegacy(q,n,status);
      const b={...terms,sourceId:review.sourceId,bankChecked:true,key,issuer:actor,stage:1,paid:0,amounts:[],hold:'',lastRef:'',at:api.serverTimestamp()};
      tx.update(src,{hdfcPlan:true});
      tx.set(book,b);
      tx.set(path('azpTickets',n),{...terms,key,issuer:actor});
      tx.set(path('azpDue',key),projection(b));
    });
    await checkSales(n);
  }
  return {inspect,activate,checkSales};
}
