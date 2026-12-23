from pathlib import Path
p=Path('live/sync.js')
s=p.read_text()
target='     await writeOnce(e,auth,env.OWNER_TEST_PHONE);'
assert s.count(target)==1 and 'function followup(' not in s
s=s.replace('async function writeOnce(',Path('followup/aman.js').read_text()+'\nasync function writeOnce(')
s=s.replace(target,"""     if(env.AMAN_FOLLOWUPS==='enabled'){
      let entry;
      try{entry=followup(e,env.OWNER_TEST_PHONE)}catch{} // keep original validation for unsupported calls
      if(entry){
       await storeFollowup(e,auth,entry);
       await log(row.id,'verified',entry.status);
       continue;
      }
     }
"""+target)
p.write_text(s)
