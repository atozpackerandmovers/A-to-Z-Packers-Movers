"""Run from repository root with Python Playwright and Chromium. No Firebase access."""
import os
from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN'))
 for width in (360,1280):
  p=b.new_page(viewport={'width':width,'height':850})
  p.set_default_timeout(3000);errors=[]
  p.on('pageerror',lambda err:errors.append(str(err)))
  p.route('https://test.invalid/**',lambda r:r.fulfill(content_type='text/html',body='<meta charset=utf-8><style>'+Path('vehicle-documents.css').read_text()+Path('vehicle-documents-private.html').read_text().split('<style>')[1].split('</style>')[0]+'</style><main id="test"></main>'))
  p.goto('https://test.invalid/')
  p.add_script_tag(path='vehicle-documents.js')
  p.evaluate("""()=>{
    const host=document.querySelector('main'), top={document_name:'Insurance',document_type:'Insurance',id:'ins',vehicle_number:'TEST01',record_type:'vehicleDocumentV2',created_ms:2,expiry_date:'2031-11-25',verification_status:'Pending',pages:[{name:'Both pages'}]};
    window.calls=[];
    window.cfg={identity:'owner',admin:true,vehicles:['TEST-01','TEST-02'],drivers:['Test Driver'],legacy:[],rows:[top,
      {...top,id:'old',created_ms:1,verification_status:'Verified',expiry_date:'2020-01-01',record_type:'vehicleDocumentV1'},
      {...top,id:'permit',document_type:'Permit / National Permit',document_name:'Permit',pages:[{name:'Part A'},{name:'Part B'}]},
      {...top,id:'second',vehicle_number:'TEST-02'},
      {...top,id:'legacy',record_type:'vehicleDocumentV1',document_type:'RC',document_name:'RC'}],
      canReview:r=>r.record_type==='vehicleDocumentV2',
      review:async(id,status,r)=>{calls.push([id,status]);if(window.fail)throw Error('simulated error');r.verification_status=status; AZPVehicleDocs.mount(host,cfg)}};
    AZPVehicleDocs.mount(host,cfg);
  }""")
  q=p.locator('[data-v=queue]')
  assert 'Pending approvals · 2' in q.inner_text()
  assert 'Part A · Part B' in q.inner_text()
  assert 'Expired / Renewal pending' in p.locator('.vd-chips').inner_text()
  assert p.locator('button[data-status=Verified]').count()==2
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  p.locator('[data-v=vehicle]').select_option('TEST-02')
  assert 'Pending approvals · 1' in q.inner_text() and 'Permit' not in q.inner_text()
  p.locator('[data-v=vehicle]').select_option('TEST-01')
  permit=q.locator('article').filter(has_text='Part A')
  p.once('dialog',lambda d:d.dismiss())
  permit.get_by_text('Approve / Verify').click()
  assert p.evaluate('calls')==[]
  p.on('dialog',lambda d:d.accept())
  permit.get_by_text('Approve / Verify').click()
  assert p.evaluate('calls')==[['permit','Verified']]
  assert 'Pending approvals · 1' in q.inner_text()
  p.evaluate('window.fail=true')
  q.get_by_text('Reject').click()
  assert 'Review not saved' in p.locator('[data-v=message]').inner_text() and q.get_by_text('Reject').is_enabled()
  p.evaluate('window.fail=false')
  q.get_by_text('Reject').click()
  assert 'Pending approvals · 0' in q.inner_text()
  p.evaluate("""()=>{cfg.admin=false; cfg.identity='driver'; cfg.rows[0].verification_status='Pending'; AZPVehicleDocs.mount(document.querySelector('main'),cfg)}""")
  assert p.locator('[data-review]').count()==0 and 'Office: Pending' in p.locator('[data-v=records]').inner_text()
  assert not errors,errors
  print(width,'passed')
 b.close()
