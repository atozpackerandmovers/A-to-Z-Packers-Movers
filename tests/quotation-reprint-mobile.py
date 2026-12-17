"""Run only on synthetic, intercepted HTTPS pages. No requests reach a service."""
from pathlib import Path
import tempfile,os,subprocess,shutil
import cv2,numpy as np
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
base='https://qa.invalid'
num='AZP261216-000000-9876'
key='e'*64
stubs={
 'firebase-app.js':"export function initializeApp(c,n){if(n!=='azp-readonly-pdf')throw Error('unexpected app');return {}}",
 'firebase-auth.js':"""
 export const inMemoryPersistence={}, browserPopupRedirectResolver={};
 export function initializeAuth(a,options){if(options.persistence!==inMemoryPersistence)throw Error();return {}}
 export class GoogleAuthProvider{setCustomParameters(){}}
 export async function signInWithPopup(){window.testSignIn=true;
 if(location.search.includes('cancel'))throw Object.assign(Error(),{code:'auth/popup-closed-by-user'});}
 export async function signOut(){window.testSignOut=true}
 """,
 'firebase-firestore.js':"""
 export function getFirestore(){return {}}
 export function doc(db,c,id){return {c,id}}
 export async function getDocFromServer({c,id}){
 if(!window.testSignIn||window.testSignOut)throw Error('Invalid access');
 const n='AZP261216-000000-9876',k='e'.repeat(64),mode=location.search;
 if(mode.includes('denied'))throw Object.assign(Error(),{code:'permission-denied'});
 const paymentPlan=mode.includes('split')?'90_10':'100';
 const records={
  ['azpBooks/'+n]:{number:n,total:1250000,advance:125000,paymentPlan,key:k,stage:1,paid:0,hold:''},
  ['quotations/HP'+n]:{quotation_number:n,customer_name:'TEST ONLY',quotation_date:'2026-12-16',valid_till:'2027-01-16',
   from_location:'Bhubaneswar',to_location:'Bangalore',service_type:'Car Transportation',paymentPlan,
   total_amount:mode.includes('wrong')?12501:12500,booking_advance:1250,base_amount:12500,
   items_json:'[{"name":"Innova","qty":1}]',hdfcPlan:true,transit_provided:true,transit_time:'7 Days'},
  ['azpDue/'+k]:{number:n,due:125000,stage:1,payments:[]}};
 return {data:()=>records[c+'/'+id],metadata:{fromCache:mode.includes('cached'),hasPendingWrites:false}};
 }
 """
}
blocked=[]
def intercept(route):
 u=route.request.url
 if route.request.method!='GET':
  blocked.append(route.request.method);return route.abort()
 path=u.split('?')[0].split('#')[0]
 if path.startswith('https://www.gstatic.com/firebasejs/12.10.0/') and path.split('/')[-1] in stubs:
  return route.fulfill(content_type='application/javascript',body=stubs[path.split('/')[-1]])
 if path==base+'/hdfc/config.js':
  return route.fulfill(content_type='application/javascript',body='export const config={};')
 if path.startswith(base+'/hdfc/'):
  f=root/path[len(base)+1:]
  if f.is_file() and f.resolve().is_relative_to(root):
   return route.fulfill(path=f,content_type={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript'}[f.suffix])
 if path==base+'/favicon.ico':return route.fulfill(status=204)
 blocked.append(path)
 route.abort()
def verify(f,mode):
 raw=subprocess.check_output(['pdftotext','-layout',str(f),'-']).decode()
 for expected in [num,'Innova','12,500','1,250','7 Days','Bhubaneswar','Bangalore',
                  '10,000 to reach 90%' if mode=='split' else '11,250 to reach 100%']:
  assert expected in raw,(mode,expected)
 pdf=subprocess.check_output(['pdftoppm','-singlefile','-r','240','-png',str(f)])
 im=cv2.imdecode(np.frombuffer(pdf,dtype=np.uint8),0)
 result=cv2.QRCodeDetector().detectAndDecode(im[im.shape[0]//2:,im.shape[1]//2:])[0]
 assert result=='https://atozpackersmovers.in/hdfc/pay/?v=tap-upi-2#'+key
 assert result in subprocess.check_output(['pdfinfo','-url',str(f)]).decode()
with sync_playwright() as p, tempfile.TemporaryDirectory() as tmp:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'),headless=True)
 context=browser.new_context(is_mobile=True,has_touch=True,viewport={'width':360,'height':800},service_workers='block')
 context.route('**/*',intercept)
 page=context.new_page()
 page.set_default_timeout(4500)
 page.on('pageerror',lambda e: print('Script error',e))
 page.on('console',lambda m: print(m.text[:240]) if m.type=='error' else None)
 page.add_init_script("""Object.defineProperty(navigator,'canShare',{value:()=>true});
 Object.defineProperty(navigator,'share',{value:async ({files:[f]})=>window.sharedSize=f.size});""")
 for mode in ['full','split','denied','wrong','cached','cancel','invalid']:
  page.goto(base+'/hdfc/pay/reprint.html?'+mode+'#'+(num if mode!='invalid' else 'bad'))
  if mode=='invalid':
   page.get_by_text('Open a saved quotation from History.').wait_for()
   assert page.locator('button,a').count()==0
  else:
   page.get_by_text('Continue with Google').click()
   if mode in ['full','split']:
    page.locator('a[download]').wait_for()
    assert page.evaluate('window.testSignOut===true')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    with page.expect_download() as item:
     page.get_by_text('Download PDF',exact=True).click()
    f=Path(tmp)/(mode+'.pdf')
    item.value.save_as(f)
    verify(f,mode)
    page.get_by_text('Share PDF').click()
    assert page.evaluate('window.sharedSize')==f.stat().st_size
    page.get_by_text('Close this copy').click()
    assert not page.locator('a[download]').count()
   else:
    page.locator('[role=alert]').wait_for()
    assert not page.locator('a[download]').count()
    assert page.get_by_text('Continue with Google').is_enabled()
    if mode!='cancel':assert page.evaluate('window.testSignOut===true')
  print('PASS',mode,flush=True)
 assert not blocked,blocked
 print('No outbound requests. PDF QR decoded and compared with PDF link for both plans.')
 browser.close()
