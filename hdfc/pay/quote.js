import {store,issuer,paymentOrigin} from './session.js';
import {legacyNo,validNo,plan} from './ledger.js';
const ticket=new Map();
export async function save(q) {
  const terms=plan(q);
  const answer=await store.issue(q,await issuer());
  ticket.set(q.quotation_number,{...terms,key:answer.key});
  return answer.id;
}
export async function qr(q) {
  const n=q.quotation_number;
  if(!validNo(n)||!q.hdfcPlan||(!legacyNo(n)&&q.__backendId!=='HP'+n))throw Error('Save the quotation to issue its QR first.');
  if(legacyNo(n)){
    const b=await store.get(n);
    if(!b?.sourceId||b.sourceId!==q.__backendId)throw Error('Open this quotation from Sales.');
  }
  let b=ticket.get(n);
  if(!b){
    await issuer();
    b=await store.read('azpTickets',n);
  }
  const terms=plan(q);
  if(b?.number!==n || b.total!==terms.total || b.advance!==terms.advance ||
     b.paymentPlan!==terms.paymentPlan) throw Error('Check the original quotation.');
  const key=b.key;
  if(!/^[a-f0-9]{64}$/.test(key))throw Error('Payment code unavailable.');
  const url=paymentOrigin+'/hdfc/pay/?v=tap-upi-2#'+key;
  return {url,image:await window.AzpQRCode.toDataURL(url,{width:440,margin:4,errorCorrectionLevel:'M'}),
    label:'HDFC Bank - Scan with your camera to check the amount due'};
}
