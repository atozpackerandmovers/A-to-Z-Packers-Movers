const {test}=require('node:test');
const assert=require('node:assert/strict');
const {legacyNo}=require('../hdfc/pay/ledger.js');
const {validateLegacy}=require('../hdfc/pay/legacy.js');
const n='AZP261212-100000-222';
const quote={quotation_number:n,customer_name:'Test',base_amount:8500,total_amount:8500,booking_advance:2000,balance_amount:6500,quotation_date:'2026-12-12',valid_till:'2099-01-12'};
test('Original unpaid terms retain the saved advance in paise',()=>{
  assert.deepEqual(validateLegacy(quote,n),{number:n,total:850000,advance:200000});
  assert.equal(validateLegacy({...quote,payment_status:'Unpaid'},n).advance,200000);
  assert.equal(legacyNo('AZP261215-093000-001'),false);
  assert.equal(legacyNo(n+'1'),false);
});
test('Block prior payments, disputed terms, expired or superseded quotations',()=>{
  for(const change of [{paid:true},{receipt_stages:[1]},{payments:[500]},{advance_received:1},
    {payment_status:'Payment pending'},{total_amount:18000},{valid_till:'2001-01-01'},{status:'cancelled'},
    {isRevision:true},{hdfcPlan:true},{internalPilot:true},{booking_advance:0},{booking_advance:8000}]){
    assert.throws(()=>validateLegacy({...quote,...change},n));
  }
  assert.throws(()=>validateLegacy(quote,n,{status:'confirmed'}));
});
