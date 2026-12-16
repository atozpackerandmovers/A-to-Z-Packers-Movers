const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {loadOriginal,supported}=require('../hdfc/pay/reprint-data.js');
const ledger=require('../hdfc/pay/ledger.js');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const n='AZP261216-000000-9876',key='e'.repeat(64);
function fixture(change={},paymentPlan='100'){
  const q={quotation_number:n,paymentPlan,hdfcPlan:true,total_amount:12500,booking_advance:1250};
  const book={...ledger.plan(q),paid:0,stage:1,key,amounts:[],hold:''};
  const docs={['azpBooks/'+n]:book,['quotations/HP'+n]:q,['azpDue/'+key]:ledger.projection(book)};
  for(const [k,v] of Object.entries(change)){
    const id=Object.keys(docs).find(x=>x.startsWith(k+'/'));
    docs[id]=v===null?undefined:{...docs[id],...v};
  }
  return async(c,i)=>structuredClone(docs[c+'/'+i]);
}
for(const p of ['90_10','100']) test('Original '+p+' QR on a second browser after issuer permission denial',async()=>{
  const access=fixture({},p), q=await access('quotations','HP'+n);
  const script=read('hdfc/pay/quote.js').replace(/^import .*$/gm,'').replaceAll('export async','async');
  const denied=Object.assign(Error(),{code:'permission-denied'});
  const qr=vm.runInNewContext(script+'\n;qr',{...ledger,issuer:async()=>'second-browser',
    store:{read:async c=>{assert.equal(c,'azpTickets');throw denied;}}});
  await assert.rejects(qr({...q,__backendId:'HP'+n}),denied);
  const copy=await loadOriginal(n,access);
  assert.deepEqual(copy.q,q); assert.equal(copy.key,key);
  assert.equal(copy.settled,false);
});
test('Invalid IDs, legacy, pilot and traversal rejected before any read',async()=>{
  for(const invalid of ['AZP261215-093000-001',n.slice(0,-1),n+'#',n+'/test','',undefined]){
    assert.equal(supported(invalid),false);
    await assert.rejects(loadOriginal(invalid,()=>assert.fail()),{code:'quote-mismatch'});
  }
});
for(const [label,change] of Object.entries({
 'missing book':{azpBooks:null},'missing quote':{quotations:null},'missing QR':{azpDue:null},
 'ticket switched':{azpBooks:{key:'f'.repeat(64)}},'invalid key':{azpBooks:{key:'bad'}},
 'book number':{azpBooks:{number:'other'}},'wrong quote':{quotations:{quotation_number:'other'}},
 'different plan':{quotations:{paymentPlan:'90_10'}},'invalid plan':{quotations:{paymentPlan:null}},
 'different total':{quotations:{total_amount:12501}},'advance':{quotations:{booking_advance:500}},
 'pilot':{quotations:{internalPilot:true}},'non-instalment':{quotations:{hdfcPlan:false}},
 'wrong QR':{azpDue:{number:'other'}},'payment race':{azpDue:{due:1125000}},
 'bad stage':{azpBooks:{stage:5}},'bad paid':{azpBooks:{paid:9999999}},
 'wrong stage':{azpDue:{stage:3}},'legacy reference':{azpBooks:{sourceId:'other'}}
}))test('Refuse '+label,async()=>await assert.rejects(loadOriginal(n,fixture(change)),{code:'quote-mismatch'}));
test('Hold blocks payment sharing',async()=>await assert.rejects(loadOriginal(n,fixture({azpBooks:{hold:'test'},azpDue:{due:0,stage:0}})),{code:'quote-hold'}));
test('A posted advance and final payment do not issue new codes',async()=>{
  for(const [stage,paid,due] of [[3,125000,1125000],[4,1250000,0]]){
    const copy=await loadOriginal(n,fixture({azpBooks:{stage,paid},azpDue:{stage,due}}));
    assert.equal(copy.key,key);assert.equal(copy.settled,stage===4);
  }
});
test('Wrong owner cannot progress to the quotation or QR',async()=>{
  const calls=[];
  await assert.rejects(loadOriginal(n,async c=>{calls.push(c);throw Error('permission-denied')}),/permission-denied/);
  assert.deepEqual(calls,['azpBooks']);
});
for(const name of ['quotation-test-4.html','ai-quotations.html','ai.quotations.html']){
  test(name+' shows the new action for the current saved quote only',()=>{
    const html=read(name),script=html.slice(html.indexOf('function setOwnerCopy('),html.indexOf('// Download PDF - Beautiful'));
    const link={removeAttribute(k){delete this[k]},focus(){this.focused=true}};
    const wrap={},help={};
    const show=vm.runInNewContext(script+'; setOwnerCopy',{document:{getElementById:id=>({'owner-copy-link':link,'owner-copy':wrap,'owner-copy-help':help})[id]}});
    const q={quotation_number:n,hdfcPlan:true,paymentPlan:'100',__backendId:'HP'+n};
    assert.equal(show(q,true),true);assert.equal(wrap.hidden,false);
    assert.equal(link.href,'/hdfc/pay/reprint.html#'+n);assert.equal(link.focused,true);
    for(const invalid of [null,{...q,__backendId:undefined},{...q,__backendId:'wrong'},{...q,paymentPlan:'other'},{...q,internalPilot:true}]){
      assert.equal(show(invalid),false);assert.equal(wrap.hidden,true);assert.equal(link.href,undefined);
    }
    assert.ok(html.includes("if (viewName === 'preview') setOwnerCopy(currentPreviewData)"));
    assert.match(html,/setOwnerCopy\(pdfQuote, true\)/);
  });
}
test('Read-only Firebase transport and no anonymous login fallback',()=>{
  const src=read('hdfc/pay/reprint-source.js');
  assert.match(src,/getDocFromServer/);assert.match(src,/inMemoryPersistence/);
  assert.match(src,/finally\s*\{\s*await signOut/);
  for(const k of ['source','data','ui']){
    const s=read('hdfc/pay/reprint'+(k==='ui'?'':'-'+k)+'.js');
    assert.doesNotMatch(s,/signInAnonymously|addDoc|setDoc|updateDoc|deleteDoc|sendSMS|writeBatch|runTransaction|localStorage|sessionStorage|\.issue\(/i);
  }
});
