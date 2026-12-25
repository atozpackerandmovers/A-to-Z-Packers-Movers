// Server-only adapter. Never expose directly as a public request handler.
// loadOrder reads a verified, immutable owner command from trusted storage.
// reserve must atomically claim both command and destination across all dialers.
// Never release on timeout: reconcile the execution log manually.
const agent = '3e54d8ab-8cc4-4be8-a5ee-132a97a0c89d';
const caller = '+917965864343';
export async function ownerCall(id, env, services) {
  if (env.AMAN_OWNER_CALLS !== 'enabled' || !env.BOLNA_API_KEY) return 'disabled';
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{8,100}$/.test(id)) return 'invalid';
  let reserved = false;
  try {
    const order = await services.loadOrder(id);
    if (order?.id !== id || order.ownerVerified !== true || order.action !== 'call-once') return 'unauthorized';
    const {phone,issuedAt} = order;
    if (typeof phone !== 'string' || !/^\+91[6-9]\d{9}$/.test(phone) || caller === phone) return 'invalid';
    const timely = () => {
      const now = services.now();
      const hour = new Date(now + 19800000).getUTCHours();
      return Number.isSafeInteger(issuedAt) && now >= issuedAt && now-issuedAt < 120000 && hour >= 10 && hour < 19;
    };
    // Must consult fresh CRM, inventory, quotation, contact preferences
    // and Bolna executions. Missing, busy, duplicate or ambiguous => hold.
    const clear = async () => {
      const x = await services.check(phone,agent,id);
      return x?.phone === phone && ['historyClear','inventoryClear','quotationClear','contactAllowed','executionsClear','orderActive'].every(k=>x[k]===true) && timely();
    };
    if (!timely() || !await clear()) return 'held';
    if (await services.reserve(id,phone) !== true) return 'duplicate';
    reserved = true;
    if (!await clear()) return 'held';
    const response = await services.fetch('https://api.bolna.ai/call',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
      headers:{Authorization:'Bearer '+env.BOLNA_API_KEY,'Content-Type':'application/json'},
      body:JSON.stringify({agent_id:agent,recipient_phone_number:phone,from_phone_number:caller})
    });
    if (!response.ok) return 'review';
    const result = await response.json();
    if (typeof result.execution_id !== 'string' || !/^[a-f0-9-]{36}$/i.test(result.execution_id)) return 'review';
    await services.recordSubmission(id,result.execution_id);
    return 'submitted'; // Not evidence of an answered call.
  } catch { return reserved ? 'review' : 'held'; }
}
