const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {assigned,currentBill,showBill}=require('../hdfc/pay/driver-bill.js');
const number='AZP261216-120000-1000',key='c'.repeat(64);
const grant={number,planning:'PLN1',driver:'Ajay',source:'HP'+number,customer:'Sample',
  key,total:3095000,advance:200000,plan:'90_10'};
const job={driver_name:'Ajay',planning_no:'PLN1',linked_quotation_no:number,customer_name:'Sample',
  linked_backend_id:grant.source,total_amount:30950};
const user={name:'Ajay',role:'Driver',authOk:true};
const due=(stage,due)=>({number,stage,due});
test('only assigned driver, never mobile or name substring matches',()=>{
  assert.ok(assigned(job,user));
  for(const role of ['Worker','Admin Preview'])assert.equal(assigned(job,{...user,role}),false);
  for(const change of [{assigned_driver:'Mahesh'},{driver_name:'Ajay Kumar'},{driver_name:'',team_leader:'Ajay'},
   {status:'Cancelled'},{linked_quotation_no:'INVALID'}]) assert.equal(assigned({...job,...change},user),false);
});
test('90/10 confirmed advance, loading, unloading and closed',()=>{
  assert.equal(currentBill(grant,due(1,200000)).paid,0);
  assert.deepEqual(currentBill(grant,due(2,2585500)),{label:'At loading',paid:200000,remaining:2895000,due:2585500});
  assert.equal(currentBill(grant,due(3,309500)).paid,2785500);
  assert.equal(currentBill(grant,due(4,0)).remaining,0);
});
test('full loading plan has no unloading collection',()=>{
  const full={...grant,plan:'100'};
  assert.equal(currentBill(full,due(2,2585500)),null);
  assert.equal(currentBill(full,due(3,2895000)).label,'At loading');
  assert.equal(currentBill(full,due(4,0)).due,0);
});
test('hold and inconsistent data never give a payable QR',()=>{
  assert.equal(currentBill(grant,due(0,0)).paid,null);
  for(const d of [due(1,0),due(2,2895000),due(3,-1),due(4,1),{...due(1,200000),number:'other'}])
    assert.equal(currentBill(grant,d),null);
});
test('same URL after Sales creation, stale renders, offline and reassignment',async()=>{
  const handlers={},listeners=new Map(),links=[];
  function el(){return {children:[],isConnected:true,style:{},appendChild(x){this.children.push(x)},replaceChildren(...xs){this.children=xs}}}
  const root=el();
  const events={addEventListener:(k,fn)=>handlers[k]=fn,removeEventListener:k=>delete handlers[k]};
  const oldNavigator=Object.getOwnPropertyDescriptor(global,'navigator');
  global.document={...events,createElement:el};global.window=events;
  Object.defineProperty(global,'navigator',{value:{onLine:true},configurable:true});
  const watch=(parts,update,fail)=>{const k=parts.join('/');listeners.set(k,{update,fail});return ()=>listeners.delete(k)};
  const stop=showBill(root,{...job,invoice_no:'HP'+number,paid_full:true},user,{origin:'https://example.invalid',
    active:()=>true,watch,qr:async url=>{links.push(url);return 'image';}});
  const access=listeners.get('azpTickets/'+number+'/driver/current');
  access.update({...grant,customer:'Other'});assert.equal(listeners.size,1);
  access.update(grant);
  const stream=listeners.get('azpDue/'+key);
  await stream.update(due(2,2585500));
  assert.ok(root.children.some(c=>c.children.some(i=>i.src==='image')));
  const old=stream.update(due(3,309500));
  await stream.update(due(4,0));await old;
  assert.deepEqual(links,Array(2).fill('https://example.invalid/hdfc/pay/#'+key));
  assert.ok(!root.children.some(c=>c.children.length));
  access.update({...grant,driver:'Somnath'});assert.equal(listeners.size,1);
  await stream.update(due(2,2585500));
  assert.equal(links.length,2,'stale event after reassignment must not regenerate QR');
  handlers.offline();assert.equal(listeners.size,0);stop();
  assert.equal(Object.keys(handlers).length,0);
  delete global.document;delete global.window;
  if(oldNavigator)Object.defineProperty(global,'navigator',oldNavigator);else delete global.navigator;
});
test('driver portal scripts parse and payment view has no write or bank actions',()=>{
  const html=fs.readFileSync(require.resolve('../driver.html'),'utf8');
  for(const [,attr,src] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
    if(!src.trim())continue;
    if(attr.includes('module'))new vm.SourceTextModule(src);else new vm.Script(src);
  }
  assert.doesNotMatch(fs.readFileSync(require.resolve('../hdfc/pay/driver-bill.js'),'utf8'),/setDoc|updateDoc|localStorage|upi:\/\/|\.confirm\(/);
});
