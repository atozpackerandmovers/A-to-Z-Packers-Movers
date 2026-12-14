const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

for (const name of ['quotation-test-4.html','ai-quotations.html','ai.quotations.html']) {
  const html = fs.readFileSync(path.resolve(__dirname,'..', name), 'utf8');
  const source = html.split('id="azp-inquiry-firebase-leadpipeline-js">')[1].split('</script>')[0]
    .replace(/^import \{[^}]*\} from "[^"]+";/gm,'');
  function setup() {
    const writes = [], memory = new Map();
    const docs = Array.from({length:256}, (_, i)=>({id:'lead'+i,data:()=>({name:'Example '+i})}));
    const localStorage = {getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value)};
    const env = {
      window:{firebaseApp:{},firebaseDb:{}}, localStorage, console,
      collection:(_,key)=>key, doc:(_,key,id)=>({key,id}),serverTimestamp:()=>0,
      getDocs:async()=>({docs}),onSnapshot:(_,cb)=>{env.receive=()=>cb({docs})},
      setDoc:async ref=>writes.push(ref.id),deleteDoc:async ref=>writes.push('delete:'+ref.id),
      setTimeout:cb=>{env.fallback=cb}
    };
    vm.runInNewContext(source,env);
    return {env,writes,localStorage};
  }
  test(name+' snapshots and refreshes are read only',async()=>{
    const {env,writes,localStorage}=setup();
    env.receive();
    env.fallback();
    await env.window.azpLeadPipelineLoadFromFirebase();
    env.receive();
    assert.equal(JSON.parse(localStorage.getItem('azp_inquiry_records_v1')).length,256);
    assert.deepEqual(writes,[]);
  });
  test(name+' writes only the edited or added lead',()=>{
    const {env,writes,localStorage}=setup();
    env.receive();
    const key='azp_inquiry_records_v1';
    const rows=JSON.parse(localStorage.getItem(key));
    rows[1].status='Link Delivered';
    rows.pop();
    localStorage.setItem(key,JSON.stringify(rows));
    localStorage.setItem(key,JSON.stringify(rows));
    assert.deepEqual(writes,[rows[1].id]);
    rows.push({id:'newLead',name:'New'});
    localStorage.setItem(key,JSON.stringify(rows));
    assert.deepEqual(writes,[rows[1].id,'newLead']);
  });
  test(name+' scopes execution reads and keeps the team picker',()=>{
    assert.doesNotMatch(html,/listenDirect\("azpExecutionRecords"\)|setTimeout\(azpSetupCollections/);
    assert.match(html,/where\("module", "==", "quotationNotification"\)/);
    assert.match(html,/function patchTeamLeader\(/);
    assert.equal((html.match(/<script[^>]+id="azp-[^"]*vendor[^"]*-js"/g)||[]).length,1);
  });
  test(name+' submits the linked inventory only from the validated quotation path',()=>{
    assert.doesNotMatch(html,/saveItemListRecord\('quotation_form_submit'\)/);
    const saved = html.indexOf('const firebaseId = await window.saveQuotationToFirebase(formData)');
    assert.ok(saved>0 && html.indexOf('window.azpQuotationSmsIntegration.quotationSent({')>saved);
    assert.equal((html.match(/saveItemListToFirebase\(\{ \.\.\.formData, linked_quotation_id: firebaseId/g)||[]).length,1);
  });
}
