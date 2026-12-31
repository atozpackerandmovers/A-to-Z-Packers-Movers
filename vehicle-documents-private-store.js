/* Authenticated vehicle-document metadata; never persist a bearer download URL. */
(function(root){'use strict';
const D=root.AZPVehicleDocs || (typeof require==='function'?require('./vehicle-documents.js'):null);
const COLLECTION='azpVehicleDocumentsPrivate';
const MIME={'application/pdf':'pdf','image/png':'png','image/webp':'webp','image/jpeg':'jpg'};
const cleanKey=D.key;
const validKey=k=>/^[A-Z0-9]{1,80}$/.test(k);
const validId=id=>/^VEHICLE_DOC_[A-Za-z0-9_-]{1,80}$/.test(id);
const storageKey=r=>cleanKey(r.document_type==='Driving Licence'?r.driver_name:r.vehicle_number);
const sha256=async blob=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))).map(x=>x.toString(16).padStart(2,'0')).join('');
const pagePath=(k,id,i,type)=>{
 if(!validKey(k)||!validId(id)||!Number.isInteger(i)||i<0||i>11||!MIME[type])throw Error('Invalid document path.');
 return `vehicleDocuments/${k}/${id}/${i}.${MIME[type]}`;
};
// Console-recovered, private admin records may have one JSON string instead of a nested list.
 // Never accept URLs, unrelated paths, or unvalidated page sizes from that legacy recovery format.
 function normaliseRecord(record){
  if(record.record_type!=='vehicleDocumentV2'||!validId(record.id)||!validKey(record.storage_key))return null;
  let pages=record.pages;
  if(!Array.isArray(pages)&&typeof record.recovery_pages_json==='string'&&record.recovery_pages_json.length<=16000){try{pages=JSON.parse(record.recovery_pages_json);}catch{return null;}}
  if(!Array.isArray(pages)||!pages.length||pages.length>12||storageKey(record)!==record.storage_key)return null;
  try{if(pages.some((p,i)=>!p||typeof p.name!=='string'||!p.name||p.name.length>80||!Number.isInteger(p.size)||p.size<1||p.size>15*1024*1024||!/^[0-9a-f]{64}$/.test(p.sha256)||p.path!==pagePath(record.storage_key,record.id,i,p.type)||Object.keys(p).some(k=>!['name','type','size','path','sha256'].includes(k)))||pages.reduce((sum,p)=>sum+p.size,0)>50*1024*1024)return null;}catch{return null;}
  return {...record,pages};
 }
function create(api){
 const {db,doc,runTransaction,serverTimestamp,storage,storageRef,uploadBytes,getMetadata,getDownloadURL,allowed,session}=api;
 function access(data){const current=session();if(!current?.uid||!current.actor)throw Error('Sign in to the authorised Firebase account first.');const k=storageKey(data),a=allowed();if(!validKey(k)||!(data.document_type==='Driving Licence'?a.drivers:a.vehicles).some(x=>cleanKey(x)===k))throw Error('This vehicle or licence is not authorised.');return {current,k};}
 function still(uid,data){const a=access(data);if(a.current.uid!==uid)throw Error('Login changed. Sign in again.');return a;}
 const recordRef=(k,id)=>doc(db,COLLECTION,k,'records',id);
 async function save(data,pages,requestId){
  const {current,k}=access(data),uid=current.uid,a=allowed();D.validate(data,pages,a.vehicles,a.drivers);
  const id='VEHICLE_DOC_'+String(requestId||'').replace(/[^A-Za-z0-9_-]/g,'');if(!validId(id))throw Error('Invalid draft ID.');
  const ref=recordRef(k,id),old=await runTransaction(db,async tx=>{const found=await tx.get(ref);return found.exists()?found.data():null;});
  const expected={storage_key:k,document_type:data.document_type,document_name:data.document_name.trim(),document_number:String(data.document_number||'').trim(),expiry_date:data.no_expiry?'':String(data.expiry_date||''),no_expiry:!!data.no_expiry};
  const matches=(r,files)=>r.uploaded_uid===uid&&Object.entries(expected).every(([key,value])=>r[key]===value)&&r.pages?.length===files.length&&files.every((p,i)=>r.pages[i].path===p.path&&r.pages[i].sha256===p.sha256&&r.pages[i].size===p.size&&r.pages[i].type===p.type);
  if(old&&old.uploaded_uid!==uid)throw Error('This draft belongs to another account.');
  const uploaded=[];
  for(let i=0;i<pages.length;i++){
   still(uid,data);const p=pages[i],path=pagePath(k,id,i,p.blob.type),fileRef=storageRef(storage,path),hash=await (api.hash||sha256)(p.blob);
   if(old){uploaded.push({path,sha256:hash,size:p.blob.size,type:p.blob.type});continue;}
   let meta=null;try{meta=await getMetadata(fileRef);}catch(e){if(e?.code!=='storage/object-not-found')throw e;}
   if(meta){if(meta.customMetadata?.sha256!==hash||Number(meta.size)!==p.blob.size||meta.contentType!==p.blob.type)throw Error('An earlier upload has different bytes. Start a new draft; existing papers are unchanged.');}
   else {await uploadBytes(fileRef,p.blob,{contentType:p.blob.type,customMetadata:{sha256:hash}});}
   uploaded.push({name:String(p.name||'Page '+(i+1)).trim().slice(0,80)||'Page '+(i+1),type:p.blob.type,size:p.blob.size,path,sha256:hash});
  }
  still(uid,data);if(old){if(!matches(old,uploaded))throw Error('The saved draft is different. Start a new draft.');return id;}const record={module:'documents',collection:'documents',record_type:'vehicleDocumentV2',schema_version:2,storage_key:k,document_type:data.document_type,document_name:data.document_name.trim(),document_number:String(data.document_number||'').trim(),vehicle_number:data.document_type==='Driving Licence'?'':k,driver_name:data.document_type==='Driving Licence'?k:'',expiry_date:data.no_expiry?'':String(data.expiry_date||''),no_expiry:!!data.no_expiry,pages:uploaded,verification_status:'Pending',uploaded_by:current.actor,uploaded_uid:uid,created_ms:Date.now(),createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
  await runTransaction(db,async tx=>{still(uid,data);const existing=await tx.get(ref);if(existing.exists()){if(!matches(existing.data(),uploaded))throw Error('A different draft already exists.');return;}tx.set(ref,record);});return id;
 }
 async function resolvePage(record,p,index){
  const {current,k}=access(record);if(!validId(record.id)||p.path!==pagePath(k,record.id,index,p.type))throw Error('File path does not match the selected document.');
  const url=await getDownloadURL(storageRef(storage,p.path));still(current.uid,record);if(!D.safeURL(url))throw Error('Invalid file address.');return url;
 }
 async function review(record,status){
  const {current,k}=access(record);if(!current.owner||!['Verified','Rejected'].includes(status)||record.record_type!=='vehicleDocumentV2'||!validId(record.id))throw Error('Owner verification required.');
  const ref=recordRef(k,record.id);await runTransaction(db,async tx=>{const snap=await tx.get(ref);if(!snap.exists()||snap.data().storage_key!==k)throw Error('Document not found.');if(!still(current.uid,record).current.owner)throw Error('Owner login required.');tx.update(ref,{verification_status:status,reviewed_by:current.actor,reviewed_uid:current.uid,reviewed_ms:Date.now(),updatedAt:serverTimestamp()});});
 }
 return {save,review,resolvePage};
}
root.AZPPrivateVehicleDocs={create,normaliseRecord,COLLECTION,pagePath,storageKey,validKey,validId};if(typeof module!=='undefined')module.exports=root.AZPPrivateVehicleDocs;
})(typeof window==='undefined'?globalThis:window);
