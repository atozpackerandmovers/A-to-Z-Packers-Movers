// Keep the payment key out of planning sheets, execution data and shared caches.
// The issuer uses its own existing ticket. Rules independently check the exact
// persisted planning document, quotation, driver and payment terms.
import {validNo} from './ledger.js';
export async function assignDriverQr(id,p){
  const number=p.linked_quotation_no;
  if(!id || !validNo(number)||!p.driver_name)return;
  const {issuer,store,writeDriverGrant}=await import('./session.js');
  await issuer();
  const ticket=await store.read('azpTickets',number);
  if(!ticket || ticket.number!==number || ticket.total!==Math.round(Number(p.total_price)*100))
    throw Error('Check the quotation and total.');
  await writeDriverGrant(number,{
    number, sheet:id, planning:p.planning_no, driver:p.driver_name, customer:p.customer_name,
    source:p.linked_backend_id, key:ticket.key, total:ticket.total, advance:ticket.advance,
    plan:ticket.paymentPlan??'90_10'
  });
}
