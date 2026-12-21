// Run from the repository root with Playwright installed.
// Uses the actual Execution module offline. No SDK, external network or live data.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..');
const source=fs.readFileSync(path.join(root,'executions.html'),'utf8');
const main=[...source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
  .map(m=>m[1]).find(s=>s.includes('function fuelOfficeSummary('));
assert.ok(main);
const harness=`
  window.lucide={createIcons(){}};
  const getApps=()=>[],initializeApp=()=>({}),getFirestore=()=>({}),getStorage=()=>({});
  const collection=(_,name)=>name,query=name=>name;
  window.listeners=[];window.attempts=0;
  function onSnapshot(name,options,success,error){
    if(typeof options==='function'){error=success;success=options;options={};}
    window.listeners.push({name,options,success,error});
    return ()=>{};
  }
  function forbidden(){window.attempts++;throw Error('Unexpected database operation');}
  const doc=forbidden,setDoc=forbidden,deleteDoc=forbidden,runTransaction=forbidden,
    writeBatch=forbidden,getDocs=forbidden,serverTimestamp=forbidden,storageRef=forbidden,
    uploadBytes=forbidden,getDownloadURL=forbidden;
  window.emitSnapshot=({rows,changes=rows,fromCache=false,hasPendingWrites=false})=>{
    const makeDoc=r=>({id:r.id,data:()=>r});
    listeners[0].success({docs:rows.map(makeDoc),metadata:{fromCache,hasPendingWrites},
      docChanges:()=>changes.map(r=>({doc:makeDoc(r)}))});
  };
`;
const setup=['fuel-ledger.js','vehicle-documents-store.js','attendance-rules.js',
  'salary-advance-ledger.js','salary-overview.js','repair-entry.js','vehicle-documents.js']
  .map(name=>'<script src="/'+name+'"></script>').join('');
const html=source.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
  .replace(/<link\b[^>]+>/gi,'')
  .replace('</body>',()=>'<style>.hidden{display:none!important}</style>'+setup+
    '<script type="module">'+harness+main.replace(/^\s*import .*?;\s*$/gm,'')+'</script></body>');
const origin='https://office.test';
const initial=Array.from({length:2000},(_,i)=>({id:'old-'+i,module:'unrelated'}));
const trips=Array.from({length:179},(_,i)=>({
  id:'DRIVER_FUEL_synthetic_'+i,module:'fuel',collection:'fuel',driver:'Sample A',
  vehicle_number:'TEST 01',date:'2026-01-01',updatedAtMs:1000+i,
  meter_start:i*10,meter_end:i*10+10,distance:10,mileage:10,fuel_cost:100,boss_amount:100
}));
const recent={...trips.pop(),driver:'Sample B',vehicle_number:'TEST 02',date:'2026-01-02',
  updatedAtMs:9000,fuel_cost:220,boss_amount:200};
const all=[...initial,...trips,recent];
async function check(browser,width){
  const page=await browser.newPage({viewport:{width,height:860},serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.origin!==origin)return route.abort();
    if(u.pathname==='/executions.html')return route.fulfill({contentType:'text/html',body:html});
    if(!setup.includes('src="'+u.pathname+'"'))return route.abort();
    return route.fulfill({path:path.join(root,u.pathname),contentType:'application/javascript'});
  });
  await page.addInitScript(cache=>{
    if(!localStorage.length)localStorage.setItem('azp_execution_fast_cache_v1',JSON.stringify(cache));
    window.online=true;Object.defineProperty(navigator,'onLine',{get:()=>window.online});
  },initial);
  const open=async()=>{
    await page.goto(origin+'/executions.html');
    assert.deepEqual(errors,[]);
    await page.locator('button[data-module="fuel"]').evaluate(b=>b.click());
  };
  const content=page.locator('#fuel-list'),cards=content.locator('.record-card');
  const emit=payload=>page.evaluate(data=>window.emitSnapshot(data),payload);
  const waiting=async text=>{
    const value=await content.innerText();
    assert.match(value,text);
    assert.doesNotMatch(value,/No (saved )?fuel records|₹|Live ·/i);
    assert.equal(await page.locator('#fuel-empty').isVisible(),false);
    assert.equal(await content.locator('button').count(),0);
    assert.doesNotMatch(await page.locator('#fuel-office-dashboard').textContent(),/₹/);
  };
  const expectCount=async n=>{
    await page.waitForFunction(expected=>document.querySelectorAll('#fuel-list .record-card').length===expected,n,{timeout:3000});
    assert.equal(await cards.count(),n);
  };
  await open();
  await waiting(/Loading fuel records/);
  await emit({rows:[],fromCache:true});
  await waiting(/Loading fuel records/);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('azp_execution_fast_cache_v1')).length),2000);
  assert.deepEqual(await page.evaluate(()=>listeners.map(l=>[l.name,l.options.includeMetadataChanges])),
    [['azpExecutionRecords',true]]);
  await emit({rows:initial,fromCache:true});
  await waiting(/Loading fuel records/);
  await emit({rows:all,changes:[...trips,recent]});
  await expectCount(179);
  assert.match(await content.innerText(),/Live · 179 saved fuel records/);
  assert.match(await cards.first().innerText(),/Sample B/);
  assert.match(await cards.first().innerText(),/₹220/);
  assert.match(await cards.first().innerText(),/\+₹20.00/);
  assert.match(await page.locator('#fuel-office-dashboard').textContent(),/Sample B/);
  // A conflict-free insert with a legacy collection-only marker.
  const extra={...recent,id:'legacy',module:undefined,driver:'Sample C',updatedAtMs:9200};
  await emit({rows:[...all,extra],changes:[extra]});
  await expectCount(180);
  assert.match(await cards.first().innerText(),/Sample C/);
  await emit({rows:all,changes:[extra]});
  await expectCount(179);
  // Reload with a truncated general cache and an unconfirmed session preview.
  await open();
  await waiting(/Last synced trips/);
  assert.equal(await content.locator('li').count(),8);
  assert.match(await content.innerText(),/Sample B/);
  await emit({rows:all,fromCache:true});
  await waiting(/Loading fuel records/);
  await emit({rows:all,changes:[]});
  await expectCount(179);
  await page.evaluate(()=>window.online=false);
  await emit({rows:all,changes:[],fromCache:true});
  await waiting(/offline/);
  await page.evaluate(()=>window.online=true);
  await emit({rows:all,changes:[]});
  await expectCount(179);
  await emit({rows:[...all,extra],changes:[extra],hasPendingWrites:true});
  await content.getByText(/Confirming fuel changes/).waitFor({timeout:3000});
  await waiting(/Confirming fuel changes/);
  await emit({rows:[...all,extra],changes:[]});
  await expectCount(180);
  // A genuinely empty server response must clear every previous preview.
  await emit({rows:[],changes:[...trips,extra,recent]});
  await expectCount(0);
  assert.match(await content.innerText(),/Live · 0 saved fuel records/);
  await emit({rows:all});
  await page.evaluate(()=>listeners[0].error(new Error('synthetic connection failure')));
  await waiting(/Fuel sync failed/);
  assert.doesNotMatch(await content.innerText(),/Sample/);
  assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(()=>attempts),0);
  await page.close();
  console.log('PASS Execution Fuel sync, '+width+'px');
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
  try{for(const width of [390,1280])await check(browser,width);}
  finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
