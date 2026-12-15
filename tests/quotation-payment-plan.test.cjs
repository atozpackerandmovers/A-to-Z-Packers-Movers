const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {ledger, plan, projection} = require('../hdfc/pay/ledger.js');
const {currentBill} = require('../hdfc/pay/driver-bill.js');
const schedule = require('../hdfc/pay/schedule.js');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const number = 'AZP261216-100000-1234';
const sample = {quotation_number:number, customer_name:'Test', total_amount:30950, booking_advance:2000, hdfcPlan:true};

// No Firebase, bank, SMS or external network calls. Writes are buffered until commit.
function fixture() {
  const records = new Map();
  const get = async key => ({data:()=>structuredClone(records.get(key))});
  function batch() {
    const staged = new Map();
    return {get, set:(key,data)=>staged.set(key,structuredClone(data)),
      update:(key,changes)=>staged.set(key,{...records.get(key),...changes}),
      commit:async()=>staged.forEach((data,key)=>records.set(key,data))};
  }
  const store = ledger(null,{doc:(_, ...keys)=>keys.join('/'), writeBatch:batch,
    serverTimestamp:()=>0, getDocFromServer:get, runTransaction:async (_,work)=>{
      const tx=batch(), result=await work(tx); await tx.commit(); return result;
    }});
  const post = (stage,amount,ref=String(stage).repeat(12)) =>
    store.confirm({number,stage,amount,ref,checked:true},'test-owner');
  return {store, records, post};
}

for (const [paymentPlan, stages, amounts] of [
  ['90_10',[1,2,3],[200000,2585500,309500]],
  ['100',[1,3],[200000,2895000]]
]) test(paymentPlan+' amount from QR through each receipt and final Sales balance',async()=>{
  const {store, records, post}=fixture();
  const {key,id}=await store.issue({...sample,paymentPlan},'test');
  const due=()=>records.get('azpDue/'+key);
  const driverView=()=>currentBill({...records.get('azpTickets/'+number),plan:paymentPlan},due());
  assert.equal(records.get('azpTickets/'+number).paymentPlan,paymentPlan);
  assert.equal(records.get('quotations/'+id).paymentPlan,paymentPlan);
  for(const [i,stage] of stages.entries()){
    assert.equal(due().stage,stage);
    assert.equal(due().due,amounts[i]);
    assert.equal(driverView().due,amounts[i]);
    assert.equal(await post(stage,amounts[i]),'posted');
    const bill=records.get('salesBills/'+id);
    assert.equal(driverView().remaining,Math.round(bill.balance_due*100));
    assert.equal(driverView().paid,Math.round(bill.received_amount*100));
    assert.equal(await post(stage,amounts[i]),'duplicate');
    assert.equal(records.get('salesBills/'+id+'/moneyReceipts/'+stage).amount,amounts[i]);
  }
  assert.deepEqual(due(),{number,stage:4,due:0,payments:amounts});
  const sale=records.get('salesBills/'+id);
  assert.equal(sale.received_full,true);
  assert.equal(sale.received_amount,30950);
  assert.equal(sale.balance_due,0);
  assert.deepEqual(sale.receipt_stages,stages);
});

test('New issues require a choice. Old records retain the staged schedule',async()=>{
  const {store, records}=fixture();
  for(const paymentPlan of [undefined,null,'','bad',100]){
    await assert.rejects(store.issue({...sample,paymentPlan},'test'),/payment plan/);
  }
  assert.equal(records.size,0);
  const old=plan(sample);
  assert.equal(projection({...old,paid:200000,stage:2}).due,2585500);
  assert.equal(schedule.loadingTarget({total:10005}),9005);
  assert.equal(schedule.loadingTarget({total:10005,paymentPlan:'100'}),10005);
});

test('Advance exactly at 90% skips zero amount and leaves only 10%',async()=>{
  const {store,post,records}=fixture();
  const {key}=await store.issue({...sample,booking_advance:27855,paymentPlan:'90_10'},'test');
  await post(1,2785500);
  assert.equal(records.get('azpDue/'+key).stage,3);
  assert.equal(records.get('azpDue/'+key).due,309500);
});

test('Changed quotation terms rejected and short credit held without receipt',async()=>{
  const {store,records,post}=fixture();
  const {key,id}=await store.issue({...sample,paymentPlan:'100'},'test');
  const q=records.get('quotations/'+id);
  q.paymentPlan='90_10';
  await assert.rejects(post(1,200000),/mismatch/);
  q.paymentPlan='100';
  await post(1,200000);
  assert.equal(await post(3,2585500),'review');
  assert.equal(records.get('azpDue/'+key).stage,0);
  assert.equal(records.get('salesBills/'+id).received_amount,2000);
  await store.release(number,'333333333333','Test reconciliation');
  assert.equal(records.get('azpDue/'+key).due,2895000);
});

for(const file of ['quotation-test-4.html','ai-quotations.html','ai.quotations.html']){
  test(file+' requires a plan, keeps the manual advance and previews matching terms',()=>{
    const html=read(file);
    const source=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
    const select=source('<select id="payment_plan"','</select>');
    assert.match(select,/required/);
    assert.match(select,/value="90_10"/);
    assert.match(select,/value="100"/);
    const fields={};
    const field=id=>fields[id]??={value:'',dataset:{},addEventListener(){}};
    const sandbox={document:{getElementById:field},window:{azpSchedule:schedule},
      generateQuotationNumber:()=>number,getItems:()=>[],showToast(){},quotationRevisionContext:null};
    vm.runInNewContext(source('function calculateBaseAmount(', 'function updatePricePreview(')+
      source('function formatCurrency(', '// Generate HTML preview')+
      source('function validateAmountInputs()', 'function previewQuotation()'), sandbox);
    field('manual_amount').value='30950';
    assert.equal(sandbox.validateAmountInputs(),false);
    field('booking_advance').value='2000';
    for(const choice of ['90_10','100']){
      field('payment_plan').value=choice;
      assert.equal(sandbox.validateAmountInputs(),true);
      sandbox.updatePaymentPreview();
      const data=sandbox.getFormData();
      assert.equal(data.paymentPlan,choice);
      assert.equal(data.booking_advance,2000);
      assert.equal(data.balance_amount,28950);
      const preview=field('payment-preview').textContent;
      assert.match(preview,choice==='100'?/28,950 to reach 100%/:/25,855 to reach 90%/);
      if(choice==='100') assert.doesNotMatch(preview,/90%|3,095/);
      else assert.match(preview,/3,095/);
    }
  });
}

test('Saved QR remains bound to the same quote and plan in memory and on reload', async()=>{
  const {store,records}=fixture();
  const src=read('hdfc/pay/quote.js').replace(/^import .*$/gm,'').replaceAll('export async','async');
  const api = () => vm.runInNewContext(src+'\n;({save,qr})',{
    ...require('../hdfc/pay/ledger.js'),store,issuer:async()=>'issuer',paymentOrigin:'https://example.invalid',
    window:{AzpQRCode:{toDataURL:async url=>'encoded '+url}}
  });
  const first=api(), q={...sample,paymentPlan:'100'};
  q.__backendId=await first.save(q);
  const key=records.get('azpTickets/'+number).key;
  for(const instance of [first,api()]){
    const result=await instance.qr(q);
    assert.equal(result.url,'https://example.invalid/hdfc/pay/#'+key);
    assert.equal(result.image,'encoded '+result.url);
    await assert.rejects(instance.qr({...q,paymentPlan:'90_10'}),/original quotation/);
  }
});

test('Payment card uses the saved QR and one clickable link, terms and seal on final page',()=>{
  const {renderGreen}=require('../hdfc/pay/green.js');
  const {stamp}=require('../hdfc/pay/artwork.js');
  class PDF {
    page=1; texts=[]; links=[]; images=[];
    setFont(){return this} setFontSize(){return this} setFillColor(){} setTextColor(){}
    getTextWidth(s){return s.length*5} splitTextToSize(s){return [s]}
    text(s,x,y){this.texts.push([this.page,s,y])} rect(){} roundedRect(){} circle(){}
    addImage(v){this.images.push([this.page,v])} link(x,y,w,h,v){this.links.push(v.url)}
    addPage(){this.page++} getNumberOfPages(){return this.page} setPage(n){this.page=n}
  }
  const payment={url:'https://example.invalid/',image:'saved ticket QR'};
  for(const paymentPlan of ['90_10','100']){
    const d=renderGreen(PDF,{...sample,paymentPlan,items:Array.from({length:48},(_,i)=>({name:'Item '+i,qty:2}))},payment);
    assert.equal(d.getNumberOfPages(),3);
    assert.deepEqual(d.links,[payment.url]);
    assert.ok(d.images.some(([page,img])=>page===1&&img===payment.image));
    assert.ok(d.images.some(([page,img])=>page===3&&img===stamp));
    assert.equal(d.texts.filter(([,s])=>/^Item \d+ × 2$/.test(s)).length,48);
    assert.ok(d.texts.some(([,s])=>s.includes(paymentPlan==='100'?'28,950 to reach 100%':'25,855 to reach 90%')));
    if(paymentPlan==='100')assert.ok(!d.texts.some(([,s])=>s.includes('90%')));
  }
});
