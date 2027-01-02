/* Run with node --test vehicle-documents-review.test.cjs */
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./vehicle-documents.js');
const base = {
  vehicle_number:'TEST-01', document_type:'Insurance', record_type:'vehicleDocumentV2',
  verification_status:'Pending', id:'new', created_ms:2, expiry_date:'2031-01-01'
};
const old = {...base, record_type:'vehicleDocumentV1', verification_status:'Verified',
  id:'old', created_ms:1, expiry_date:'2025-01-01'};
test('a pending renewal does not replace the last verified copy',()=>{
  const [group]=D.groups([old,base]);
  assert.equal(group.current.id,'old');
  assert.equal(D.expiry(group.current.expiry_date,'2027-01-03'),'Expired');
  assert.equal(group.history.length,2);
});
test('approving both parts preserves the earlier permit in history',()=>{
  const permit={...base, document_type:'Permit / National Permit', pages:[{name:'Part A'},{name:'Part B'}]};
  const [group]=D.groups([{...old,document_type:permit.document_type},{...permit,verification_status:'Verified'}]);
  assert.deepEqual(group.current.pages.map(p=>p.name),['Part A','Part B']);
  assert.equal(group.history.length,2);
});
test('keep selected licence independent of the vehicle',()=>{
  const licence={...base,id:'dl',document_type:'Driving Licence',driver_name:'Test Driver',vehicle_number:''};
  assert.deepEqual(D.visible([base,licence],'TEST02','Test Driver'),[licence]);
  assert.deepEqual(D.visible([base,licence],'TEST01','Other'),[base]);
});
