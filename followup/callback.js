// One scheduled attempt per destination. Re-fetch the original call from Bolna.
async function callbackTick(env,now,log){
 const hour=new Date(now+19800000).getUTCHours();if(hour<10||hour>=19)return;
 const db=env.AMAN_DRAFT_DB;
 const ready=await db.prepare("SELECT a.ref FROM aman_sync a JOIN aman_sync d ON d.ref='due:'||a.ref WHERE a.state='verified' AND a.reason='pending' AND d.state='queued' AND CAST(d.reason AS INTEGER)>? AND CAST(d.reason AS INTEGER)<=? ORDER BY a.checked LIMIT 6").bind(now-120000,now).all();
 if(!ready.success||ready.results.length>5)return log('followup','review','capacity');
 for(const {ref} of ready.results){
  if(!validUuid(ref))continue;
  const marker='callback:'+ref;
  try{
   const e=await provider(env,'executions/'+ref);
   if(e.id!==ref||e.agent_id!==AGENT_ID)continue;
   const entry=followup(e,env.OWNER_TEST_PHONE);
   if(entry)entry.finished_at=e.updated_at;
   if(!entry||!eveningJob(entry)||!withinMinute(eveningJob(entry),Date.now()))continue;
   const n=entry.contact_number;
   const key='once:'+await hash(['callback',n]);
   if(await db.prepare("SELECT ref FROM aman_sync WHERE ref=?").bind('blocked:'+key).first())continue;
   const claim=await db.prepare("INSERT OR IGNORE INTO aman_sync VALUES(?, 'claimed', 'one_attempt', ?)").bind(key,now).run();
   if(claim.meta?.changes!==1)continue;
   const check=async()=>{const r=await env.CHECK.fetch('https://private/check',{method:'POST',body:JSON.stringify({phone:n,since:entry.called_at})});return r.status===200&&(await r.text())==='clear'};
   if(!await check()){await log(marker,'held','history');continue}
   // Later calls (including refusals and incomplete attempts) cancel this callback.
   const recent=await provider(env,'v2/agent/'+AGENT_ID+'/executions?page_number=1&page_size=50&call_type=outbound&provider=vobiz');
   if(!Array.isArray(recent.data)||!recent.data.some(x=>x.id===ref)||recent.data.some(x=>x.id!==ref&&(!Number.isFinite(Date.parse(x.created_at))||Date.parse(x.created_at)>=Date.parse(entry.called_at)&&phoneIN(x.telephony_data?.to_number||x.user_number)===n))){await log(marker,'held','recent');continue}
   if(!await check()||!withinMinute(eveningJob(entry),Date.now())){await log(marker,'held','history_or_time');continue}
   const r=await fetch('https://api.bolna.ai/call',{method:'POST',redirect:'manual',signal:AbortSignal.timeout(10000),headers:{Authorization:'Bearer '+env.BOLNA_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({agent_id:AGENT_ID,recipient_phone_number:n,from_phone_number:'+917965864343'})});
   await log(marker,r.ok?'submitted':'review','provider_'+r.status);
  }catch{await log(marker,'review','check_failed')}
 }
}
