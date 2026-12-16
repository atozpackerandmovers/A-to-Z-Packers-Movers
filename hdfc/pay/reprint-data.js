import {plan,projection} from './ledger.js';

export const supported = n => typeof n==='string' && /^AZP[0-9]{6}-[0-9]{6}-[0-9]{4}$/.test(n);
function check(ok) {
  if(!ok) throw Object.assign(Error('Saved payment details disagree.'),{code:'quote-mismatch'});
}

// The owner-only book contains the original issued key. A second anonymous
// session must never get broader access to the issuer ticket collection.
export async function loadOriginal(n,read) {
  check(supported(n));
  const b=await read('azpBooks',n);
  check(b && b.number===n && !b.sourceId && typeof b.key==='string' && /^[a-f0-9]{64}$/.test(b.key));
  const q=await read('quotations','HP'+n);
  check(q && q.quotation_number===n && q.hdfcPlan===true && !q.internalPilot &&
    ['100','90_10'].includes(q.paymentPlan) && q.paymentPlan===b.paymentPlan);
  let terms;
  try { terms=plan(q); } catch { check(false); }
  check(terms.total===b.total && terms.advance===b.advance &&
    [1,2,3,4].includes(b.stage) && Number.isSafeInteger(b.paid) && b.paid>=0 && b.paid<=b.total);
  // A payment concurrent with these reads must not result in a stale PDF.
  const status=await read('azpDue',b.key);
  const expected=projection(b);
  check(status && status.number===n && status.stage===expected.stage && status.due===expected.due);
  if(b.hold) throw Object.assign(Error('Payment under review.'),{code:'quote-hold'});
  return {q,key:b.key,settled:b.stage===4};
}
