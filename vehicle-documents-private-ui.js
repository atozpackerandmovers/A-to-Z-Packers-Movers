import {initializeApp,getApps} from 'https://www.gstatic.com/firebasejs/12.10.0/firebase-app.js';
import {getAuth,setPersistence,browserLocalPersistence,onAuthStateChanged,GoogleAuthProvider,signInWithPopup,signInWithEmailAndPassword,signOut} from 'https://www.gstatic.com/firebasejs/12.10.0/firebase-auth.js';
import {getFirestore,collection,query,where,getDocs,doc,onSnapshot,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js';
import {getStorage,ref as storageRef,uploadBytes,getMetadata,getDownloadURL} from 'https://www.gstatic.com/firebasejs/12.10.0/firebase-storage.js';
const D=window.AZPVehicleDocs,P=window.AZPPrivateVehicleDocs;
const cfg={apiKey:'AIzaSyC4I13JSUkhun5DgpgLlnyiimTzdPobT14',authDomain:'az-packers-quotation.firebaseapp.com',projectId:'az-packers-quotation',storageBucket:'az-packers-quotation.firebasestorage.app',messagingSenderId:'682004383688',appId:'1:682004383688:web:b795a19579dba9a612a2fd'};
const params=new URLSearchParams(location.search),office=params.get('mode')==='office',expected=D.key(params.get('driver'));
// Owner uses a separate auth instance; never replace the GPS or other portal session.
const appName=office?'azp-vehicle-docs-office-v2':'[DEFAULT]';
const app=getApps().find(a=>a.name===appName)||(office?initializeApp(cfg,appName):initializeApp(cfg));
const auth=getAuth(app),db=getFirestore(app),storage=getStorage(app);
const OWNER='88IIhxscilQqcT0XsHqRpE0JC0V2'; // Existing verified owner identity used elsewhere in this portal.
const driverMap={AJAY:{label:'Ajay',vehicle:'OD-05-BD-8855'},AJAYA:{label:'Ajay',vehicle:'OD-05-BD-8855'},MAHESH:{label:'Mahesh',vehicle:'OD-33-AR-8855'}};
const el=id=>document.getElementById(id),host=el('cabinet'), status=el('data-status');
let access={vehicles:[],drivers:[]},legacyRows=[],legacyDates=[],privateRows=new Map(),stops=[],generation=0,active=null,ready=false,authReady=false;
function identity(user=auth.currentUser){if(!user||user.isAnonymous)return null;const owner=user.uid===OWNER&&user.emailVerified===true;if(office)return owner?{uid:user.uid,owner:true,actor:'Execution Office'}:null;const d=driverMap[D.key((user.email||'').split('@')[0])];if(!d||expected&&D.key(d.label)!==expected&&!(expected==='AJAYA'&&d.label==='Ajay'))return null;return {uid:user.uid,owner:false,actor:d.label,assigned:d};}
const session=()=>identity();
const store=P.create({db,doc,runTransaction,serverTimestamp,storage,storageRef,uploadBytes,getMetadata,getDownloadURL,allowed:()=>access,session});
function clear(){generation++;stops.splice(0).forEach(fn=>fn());privateRows.clear();legacyRows=[];legacyDates=[];access={vehicles:[],drivers:[]};ready=false;host.__vehicleDocs?.destroy();host.replaceChildren();}
function state(){const u=auth.currentUser,s=identity(u);el('signin').hidden=!!s;el('session').hidden=!s;el('google-login').hidden=!office;el('email-login').disabled=!authReady;el('google-login').disabled=!authReady;el('login-note').textContent=office?'Sign in with the verified company owner account. Your other portal sessions are unchanged.':'Sign in with the Firebase account assigned to your driver profile. If already connected to Live GPS, this uses that session.';if(s)el('signed-as').textContent=(s.owner?'Owner: ':'Driver: ')+s.actor;else if(u&&!u.isAnonymous)el('auth-status').textContent='This Firebase account is not authorised for the selected portal. Use the correct account.';}
const old=collection(db,'azpExecutionRecords');
async function legacyByModule(names){const result=await Promise.all(['module','collection'].map(field=>getDocs(query(old,where(field,'in',names)))));const out=new Map();for(const q of result)for(const d of q.docs)out.set(d.id,{...d.data(),id:d.id});return [...out.values()];}
function values(list){return [...new Map(list.filter(Boolean).map(x=>[D.key(x),String(x)])).values()].sort((a,b)=>a.localeCompare(b));}
function render(){if(!ready||!active||session()?.uid!==active.uid)return;const all=[...legacyRows,...[...privateRows.values()].flat()];D.mount(host,{identity:active.uid+'|'+office,...access,admin:active.owner,rows:all,legacy:legacyDates,save:store.save,resolvePage:store.resolvePage,canReview:r=>r.record_type==='vehicleDocumentV2',review:(_id,state,r)=>store.review(r,state)});}
async function load(){clear();state();const s=identity();active=s;if(!s)return;const gen=generation;status.textContent='Checking permitted records…';try{
 let masters=[],nextAccess;
 if(s.owner){masters=await legacyByModule(['vehicleMaster','driverMaster']);nextAccess={vehicles:values(masters.filter(x=>x.module==='vehicleMaster'||x.collection==='vehicleMaster').map(x=>x.vehicle_number)),drivers:values(masters.filter(x=>x.module==='driverMaster'||x.collection==='driverMaster').map(x=>x.driver_name))};if(!nextAccess.vehicles.length)throw Error('Vehicle Master is unavailable. No upload was enabled.');}
 else {nextAccess={vehicles:[s.assigned.vehicle],drivers:[s.assigned.label]};}
 if(gen!==generation||session()?.uid!==s.uid)return;
 access=nextAccess;
 let nextLegacyRows=[],nextLegacyDates=[],legacyUnavailable=false;
 try {if(s.owner){const oldDocs=await legacyByModule(['documents']);nextLegacyRows=oldDocs.filter(x=>x.record_type==='vehicleDocumentV1');nextLegacyDates=[...masters.filter(x=>x.module==='vehicleMaster'||x.collection==='vehicleMaster'),...oldDocs.filter(x=>!x.record_type)];}
 else {const v=s.assigned.vehicle,variants=[v,D.key(v),v.replaceAll('-',' ')],alias=s.assigned.label==='Ajay'?['Ajay','Ajaya','AJAY','AJAYA']:['Mahesh','MAHESH'];const results=await Promise.all([getDocs(query(old,where('vehicle_number','in',variants),where('record_type','==','vehicleDocumentV1'))),getDocs(query(old,where('driver_name','in',alias),where('record_type','==','vehicleDocumentV1'))),getDocs(query(old,where('vehicle_number','in',variants),where('module','==','vehicleMaster')))]);const dedupe=new Map();for(const result of results)for(const d of result.docs){const x=d.data();if(x.record_type==='vehicleDocumentV1'||!x.record_type&&x.module==='vehicleMaster')dedupe.set(d.id,{...x,id:d.id});}nextLegacyRows=[...dedupe.values()].filter(x=>x.record_type==='vehicleDocumentV1');nextLegacyDates=[...dedupe.values()].filter(x=>!x.record_type);}}catch(e){legacyUnavailable=true;}
 if(gen!==generation||session()?.uid!==s.uid)return;
 legacyRows=nextLegacyRows;legacyDates=nextLegacyDates;
 const keys=[...new Set([...access.vehicles,...access.drivers].map(D.key).filter(P.validKey))];if(!keys.length)throw Error('No authorised assignment.');const waiting=new Set(keys);let failed=false;
 for(const k of keys){const c=collection(db,P.COLLECTION,k,'records');const stop=onSnapshot(c,{includeMetadataChanges:true},snap=>{if(gen!==generation||session()?.uid!==s.uid||failed||(!ready&&snap.metadata.fromCache))return;privateRows.set(k,snap.docs.map(d=>P.normaliseRecord({...d.data(),id:d.id})).filter(x=>x&&x.storage_key===k));waiting.delete(k);if(!waiting.size){ready=true;status.textContent=legacyUnavailable?'Secure records connected. Earlier history is temporarily unavailable.':'Secure records connected. New uploads are private; earlier records remain as history.';render();}},err=>{if(gen!==generation)return;failed=true;ready=false;host.__vehicleDocs?.destroy();host.replaceChildren();status.textContent='Secure document access is unavailable ('+(err?.code||'connection')+'). No upload or review was enabled. Check login and assigned vehicle.';});stops.push(stop);}
 }catch(e){if(gen===generation){ready=false;status.textContent=e?.message||'Document list could not be loaded.';}}
}
let busy=false;async function action(fn){if(busy)return;busy=true;el('email-login').disabled=true;el('google-login').disabled=true;el('auth-status').textContent='Connecting…';try{await fn();if(!identity())el('auth-status').textContent='The signed-in Firebase account is not authorised for this document portal.';}catch(e){el('auth-status').textContent='Sign-in unsuccessful: '+(e?.code||'check account and connection');}finally{el('password').value='';busy=false;state();}}
el('login-form').addEventListener('submit',e=>{e.preventDefault();action(()=>signInWithEmailAndPassword(auth,el('email').value.trim(),el('password').value));});
el('google-login').addEventListener('click',()=>action(async()=>{const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});await signInWithPopup(auth,provider);}));
el('retry').onclick=()=>{if(!host.__vehicleDocs||host.__vehicleDocs.canLeave())load();};
el('signout').textContent=office?'Disconnect document login':'Disconnect document and GPS login';
el('signout').onclick=async()=>{if(host.__vehicleDocs&&!host.__vehicleDocs.canLeave())return;if(!office&&!confirm('Disconnect this driver’s shared Firebase/GPS login?'))return;clear();await signOut(auth);state();};
window.azpVehicleDocsCanLeave=()=>!host.__vehicleDocs||host.__vehicleDocs.canLeave();
window.addEventListener('beforeunload',e=>{if(host.__vehicleDocs?.hasDraft()){e.preventDefault();e.returnValue='';}});
const resize=()=>{if(parent!==window)parent.postMessage({type:'AZP_PRIVATE_VEHICLE_HEIGHT',height:Math.ceil(document.documentElement.scrollHeight)},location.origin);};new ResizeObserver(resize).observe(document.body);window.addEventListener('load',resize);
try{await auth.authStateReady();if(office)await setPersistence(auth,browserLocalPersistence);authReady=true;state();onAuthStateChanged(auth,u=>{active=null;load();if(!u)el('auth-status').textContent='Sign in with your authorised company account.';});}catch(e){el('auth-status').textContent='Secure Firebase sign-in is unavailable in this browser.';}
