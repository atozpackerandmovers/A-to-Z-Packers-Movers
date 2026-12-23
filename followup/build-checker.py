from pathlib import Path
import json
p=Path('worker.mjs')
s=p.read_text()
src=Path('followup')
assert 'async function callbackTick' not in s and s.count('     await writeOnce(e,auth,env.OWNER_TEST_PHONE);')==1
helpers=(src/'aman.js').read_text()+'\n'+(src/'evening.mjs').read_text().replace('export function','function')+'\n'+(src/'callback.js').read_text()
s=s.replace('async function writeOnce(',helpers+'\nasync function writeOnce(')
s=s.replace('     await writeOnce(e,auth,env.OWNER_TEST_PHONE);',"""     let entry;
     try{entry=followup(e,env.OWNER_TEST_PHONE)}catch{}
     if(entry){
       if(entry.status==='not_interested') await log('blocked:once:'+await hash(['callback',entry.contact_number]),'verified','refused');
       await storeFollowup(e,auth,entry);
       const job=eveningJob({...entry,finished_at:e.updated_at});
       if(job)await log('due:'+row.id,'queued',String(Date.parse(job.due_at)));
       await log(row.id,'verified',entry.status);
       continue;
     }
     await writeOnce(e,auth,env.OWNER_TEST_PHONE);""")
s=s.replace("  await log('health','running',report);","""  await log('health','running',report);
  if(report==='ok'&&env.CALLBACK_LIVE==='yes')await callbackTick(env,now,log);""")
assert s.count('await callbackTick(')==1
p.write_text(s)
cfg=Path('wrangler.jsonc')
c=json.loads(cfg.read_text())
assert c['name']=='aman-draft-staging' and not c.get('services')
c['services']=[{'binding':'CHECK','service':'aman-history-check'}]
c.setdefault('vars',{})['CALLBACK_LIVE']='no'
cfg.write_text(json.dumps(c,indent=2))
