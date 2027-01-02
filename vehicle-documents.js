/* Shared Vehicle Docs cabinet. Files in Firebase Storage; metadata in Execution. */
(function(root){
'use strict';
const TYPES=['RC','Insurance','Fitness Certificate','Permit / National Permit','Road Tax Receipt','PUC Certificate','Driving Licence','Other'];
const key=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const day=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const expiry=(date,today=day())=>!date?'Validity not recorded':date<today?'Expired':date<=new Date(new Date(today+'T00:00:00Z').getTime()+30*86400000).toISOString().slice(0,10)?'Due within 30 days':'Valid';
function validate(data,pages,vehicles,drivers){
 if(!TYPES.includes(data.document_type))throw Error('Select a document type.');
 if(data.document_type==='Driving Licence'){if(!drivers.some(x=>key(x)===key(data.driver_name)))throw Error('Select the correct driver.');}
 else if(!vehicles.some(x=>key(x)===key(data.vehicle_number)))throw Error('This vehicle is not assigned. Ask the office to update Vehicle Master.');
 if(!data.document_name.trim())throw Error('Enter the document name.');
 if(!data.expiry_date&&!data.no_expiry)throw Error('Enter validity or select “No expiry printed”.');
 if(!pages.length||pages.length>12)throw Error('Add 1 to 12 photos/PDF files.');
 for(const p of pages){if(!['image/jpeg','image/png','image/webp','application/pdf'].includes(p.blob.type))throw Error('Use JPG, PNG, WebP or PDF.');if(!p.blob.size||p.blob.size>15*1024*1024)throw Error('Each file must be between 1 byte and 15 MB.');}
 if(pages.reduce((s,p)=>s+p.blob.size,0)>50*1024*1024)throw Error('Keep the complete document below 50 MB.');
 return true;
}
function visible(rows,vehicle,driver){return rows.filter(r=>['vehicleDocumentV1','vehicleDocumentV2'].includes(r.record_type)&&(r.document_type==='Driving Licence'?key(r.driver_name)===key(driver):key(r.vehicle_number)===key(vehicle)));}
function groups(rows){const out=new Map();for(const r of [...rows].sort((a,b)=>(b.created_ms||0)-(a.created_ms||0))){const k=r.document_type==='Other'?'Other: '+r.document_name:r.document_type;if(!out.has(k))out.set(k,[]);out.get(k).push(r);}return [...out].map(([name,history])=>({name,history,current:history.find(r=>r.record_type==='vehicleDocumentV2'&&r.verification_status==='Verified')||history.find(r=>r.verification_status==='Verified')||null}));}
function safeURL(url){try{const u=new URL(url);return u.protocol==='https:'&&u.hostname==='firebasestorage.googleapis.com'?u.href:'';}catch{return '';}}
const download=(blob,name)=>{const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),60000);};
const dataURL=blob=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(blob);});
function mount(host,config){
 if(host.querySelector('.vd-root')&&host.__vehicleDocs&&host.__vehicleDocs.identity===config.identity){host.__vehicleDocs.update(config);return;}
 host.__vehicleDocs?.destroy();
 let cfg=config,vehicle=cfg.vehicles[0]||'',driver=cfg.drivers[0]||'',pages=[],busy=false,requestId=crypto.randomUUID();
 host.innerHTML=`<section class="vd-root"><header class="vd-hero"><small>A TO Z • VEHICLE PAPERS</small><h2>Vehicle Documents / गाड़ी के कागज़</h2><p>Named photos, complete pages and validity — together in one place.</p></header><div class="vd-panel vd-grid"><label>Vehicle / गाड़ी<select data-v="vehicle"></select></label><label>Driver (licence only)<select data-v="driver"></select></label></div><p data-v="message" role="status" aria-live="polite"></p><div data-v="queue"></div><div class="vd-panel"><div class="vd-actions"><button data-v="inspect">View all verified papers</button><button data-v="offline">Download offline copy</button></div><p>Offline copy opens from your phone’s Downloads. Download again after renewal. Office verification and expiry are shown separately.</p></div><details class="vd-panel" data-v="uploadBox"><summary>＋ Add photos / PDF • नया कागज़ जोड़ें</summary><p>Keep all four corners visible. Avoid glare. Zoom and check the writing before saving. Add both sides of RC/licence and every page. Attach Permit Part A and Part B together in one entry.</p><form data-v="form"><div class="vd-grid"><label>Document type<select data-v="type">${TYPES.map(t=>`<option>${esc(t)}</option>`).join('')}</select></label><label>Document name<input data-v="name" value="RC" maxlength="100" required></label><label>Document number (optional)<input data-v="number" maxlength="100"></label><label>Valid until<input data-v="expiry" type="date"></label></div><label class="vd-check"><input data-v="noExpiry" type="checkbox"> No expiry printed on this document</label><div class="vd-actions"><label class="vd-button">📷 Take photo<input data-v="camera" type="file" accept="image/*" capture="environment" hidden></label><label class="vd-button">Upload photos / PDF<input data-v="files" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple hidden></label></div><p>Up to 12 files • 15 MB each • 50 MB total. Name pages “Front”, “Back”, or “Page 1”.</p><div data-v="previews" class="vd-grid"></div><label class="vd-check"><input data-v="confirm" type="checkbox" required> I checked the vehicle/driver, all pages and readable text.</label><button data-v="save" type="submit">Save to Execution — send for verification</button><p data-v="saveStatus" role="status" aria-live="polite"></p></form></details><div data-v="records"></div></section>`;
 const el=n=>host.querySelector(`[data-v="${n}"]`),msg=t=>el('message').textContent=t;
 const pending=r=>r.verification_status==='Pending';
 const reviewable=r=>cfg.admin&&r.record_type==='vehicleDocumentV2'&&(!cfg.canReview||cfg.canReview(r));
 const awaiting=r=>pending(r)&&reviewable(r);
 const saving=new Set();
 function choices(){
  for(const [n,values,selected] of [['vehicle',cfg.vehicles,vehicle],['driver',cfg.drivers,driver]]){
   el(n).innerHTML=values.length?values.map(v=>{
    const count=cfg.admin?cfg.rows.filter(r=>awaiting(r)&&(n==='vehicle'
     ?r.document_type!=='Driving Licence'&&key(r.vehicle_number)===key(v)
     :r.document_type==='Driving Licence'&&key(r.driver_name)===key(v))).length:0;
    return `<option value="${esc(v)}" ${key(v)===key(selected)?'selected':''}>${esc(v)}${count?' · '+count+' pending':''}</option>`;
   }).join(''):'<option value="">No assignment found</option>';
   el(n).disabled=!cfg.admin&&values.length<2;
  }
 }
 function selectedRows(){return visible(cfg.rows,vehicle,driver);}
 function validity(r){return r.no_expiry?'No expiry printed':expiry(r.expiry_date);}
 function target(r){return r.document_type==='Driving Licence'?r.driver_name:r.vehicle_number;}
 function renderCard(r,index){
  const status=r.verification_status||'Unknown';
  const actions=reviewable(r)?`<div class="vd-actions">
   ${status!=='Verified'?`<button data-review="${index}" data-status="Verified">Approve / Verify</button>`:''}
   ${status!=='Rejected'?`<button data-review="${index}" data-status="Rejected">Reject</button>`:''}
  </div>`:'';
  return `<article class="vd-card">
   <h3>${esc(r.document_name)}</h3>
   <p><b>${esc(target(r))}</b> · ${esc(r.document_number||'Number not recorded')}</p>
   <p class="${validity(r)==='Expired'?'vd-danger':''}">${esc(validity(r))}${r.expiry_date?' · '+esc(r.expiry_date):''}</p>
   <p>Office: <b>${esc(status)}</b> · ${r.pages?.length||0} file(s)</p>
   ${r.pages?.length?`<p>${r.pages.map(p=>esc(p.name)).join(' · ')}</p>`:''}
   <p class="vd-muted">Uploaded by ${esc(r.uploaded_by||'Office')} · ${esc(new Date(r.created_ms).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'}))}</p>
   <div class="vd-actions"><button data-open="${index}">View / zoom</button>
    ${pending(r)?actions:''}
   </div>
   ${!pending(r)&&actions?`<details><summary>Change office decision</summary>${actions}</details>`:''}
   ${pending(r)&&cfg.admin&&!reviewable(r)?'<p>Read-only history. Upload a new copy to request approval.</p>':''}
  </article>`;
 }
 function checklist(gg){
  return TYPES.filter(t=>t!=='Other').map(t=>{
   const g=gg.find(x=>x.name===t),r=g?.current;
   const states=[];
   if(r)states.push('Verified · '+validity(r));
   if(g?.history.some(pending))states.push(r?'Renewal pending':'Pending');
   if(!states.length)states.push(g?'No verified copy':'Not uploaded');
   return `<span>${esc(t)}: <b class="${r&&validity(r)==='Expired'?'vd-danger':''}">${esc(states.join(' / '))}</b></span>`;
  }).join('');
 }
 function records(){
  const rows=selectedRows(),gg=groups(rows);
  const card=r=>renderCard(r,rows.indexOf(r));
  const queue=rows.filter(awaiting).sort((a,b)=>b.created_ms-a.created_ms);
  el('queue').innerHTML=cfg.admin?`<section class="vd-panel vd-queue">
   <h3>Pending approvals · ${queue.length}</h3>
   <p>${queue.length?'Check each file, number and expiry before approving. One decision covers every file in that entry.':'No approvals waiting for this vehicle and selected licence.'}</p>
   ${queue.map(card).join('')}
  </section>`:'';
  el('records').innerHTML=`${!vehicle?'<div class="vd-panel">No current vehicle assignment found. Office: set Assigned Vehicle in Driver Master or Assigned Driver in Vehicle Master.</div>':''}
   <div class="vd-panel"><h3>Document checklist</h3><div class="vd-chips">${checklist(gg)}</div></div>
   ${gg.map(g=>{
    const older=g.history.filter(r=>r!==g.current&&!pending(r));
    return `<section class="vd-panel"><h3>${esc(g.name)}</h3>
     ${g.current?card(g.current):'<p>No office-verified copy yet.</p>'}
     ${g.history.filter(r=>pending(r)&&!awaiting(r)).map(card).join('')}
     ${older.length?`<details><summary>Previous / other versions (${older.length})</summary>${older.map(card).join('')}</details>`:''}
    </section>`;
   }).join('')}
   ${!rows.length?'<div class="vd-panel">No document photos uploaded yet. Use “Add photos / PDF” above.</div>':''}`;
 const legacy=cfg.legacy.filter(r=>key(r.vehicle_number)===key(vehicle));if(legacy.length)el('records').insertAdjacentHTML('beforeend',`<details class="vd-panel"><summary>Existing renewal dates (photos not attached)</summary>${legacy.map(r=>`<p>Insurance ${esc(r.insurance_expiry||'—')} · PUC ${esc(r.pollution_expiry||'—')} · Fitness ${esc(r.fitness_expiry||'—')} · Permit ${esc(r.permit_expiry||'—')}</p>`).join('')}</details>`);
  for(const panel of [el('queue'),el('records')]){
   panel.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>view([rows[Number(b.dataset.open)]]));
   panel.querySelectorAll('[data-review]').forEach(b=>{
    const r=rows[Number(b.dataset.review)],id=JSON.stringify([target(r),r.id]);
    b.disabled=saving.has(id);
    b.onclick=async()=>{
     if(!b.isConnected||!reviewable(r)||saving.has(id))return;
     const action=b.dataset.status==='Verified'?'Approve':'Reject';
     const details=[target(r),r.document_number,validity(r),r.expiry_date].filter(Boolean).join(' · ');
     if(!confirm(`${action} ${r.document_name} (${r.pages?.length||0} files)?\n${details}`))return;
     saving.add(id);
     const controls=b.closest('article').querySelectorAll('[data-review]');
     controls.forEach(c=>c.disabled=true);
     try{await cfg.review(r.id,b.dataset.status,r);msg(r.document_name+' · '+target(r)+' · '+b.dataset.status);}
     catch(e){msg('Review not saved: '+e.message);}
     finally{
      saving.delete(id);
      if(b.isConnected)controls.forEach(c=>c.disabled=false);
      else if(host.__vehicleDocs?.identity===cfg.identity)records();
     }
    };
   });
  }
 }
 function modal(title){const d=document.createElement('dialog');d.className='vd-dialog';d.innerHTML=`<div class="vd-root"><div class="vd-actions"><h2>${esc(title)}</h2><button data-close>Close ✕</button></div><div data-body></div></div>`;document.body.append(d);d.querySelector('[data-close]').onclick=()=>d.close();d.onclose=()=>d.remove();d.showModal();return d.querySelector('[data-body]');}
 async function resolvePage(r,p,i){return safeURL(cfg.resolvePage?await cfg.resolvePage(r,p,i):p.url);}
 async function view(rows){const body=modal('Vehicle papers — '+(vehicle||driver));if(!rows.length){body.textContent='No verified documents yet. Upload papers and have the office verify them.';return;}body.textContent='Checking document access…';const html=[];for(const r of rows.filter(Boolean)){let section=`<h3>${esc(r.document_name)} · ${esc(r.vehicle_number||r.driver_name)}</h3><p>${esc(r.verification_status)} · Validity: ${esc(r.expiry_date||(r.no_expiry?'No expiry printed':'Not recorded'))}</p>`;for(const [i,p] of (r.pages||[]).entries()){let url='';try{url=await resolvePage(r,p,i);}catch(e){}section+=!url?'<p>File link unavailable — verify your Firebase login or contact office.</p>':`<p>${esc(p.name)}</p><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open full size / download</a>${p.type==='application/pdf'?`<object data="${esc(url)}" type="application/pdf" width="100%" height="600"><p>Use the link above to open this PDF.</p></object>`:`<img src="${esc(url)}" alt="${esc(p.name)}" style="display:block;width:100%;height:auto;margin:12px 0" loading="lazy">`}`;}html.push(section);}if(body.isConnected)body.innerHTML=html.join('<hr>');}
 function previews(){el('previews').innerHTML=pages.map((p,i)=>`<article class="vd-card"><label>Page label<input data-label="${i}" value="${esc(p.name)}" maxlength="80"></label>${p.blob.type==='application/pdf'?'<p>PDF — check every page using Preview.</p>':`<img src="${p.url}" alt="Page preview" style="width:100%;height:160px;object-fit:contain">`}<div class="vd-actions"><button type="button" data-preview="${i}">Preview / zoom</button>${p.blob.type==='application/pdf'?'':`<button type="button" data-edit="${i}">Crop / rotate</button>`}<button type="button" data-remove="${i}">Remove</button></div></article>`).join('');el('previews').querySelectorAll('[data-label]').forEach(e=>e.oninput=()=>pages[+e.dataset.label].name=e.value);el('previews').querySelectorAll('[data-remove]').forEach(e=>e.onclick=()=>{URL.revokeObjectURL(pages[+e.dataset.remove].url);pages.splice(+e.dataset.remove,1);previews();});el('previews').querySelectorAll('[data-preview]').forEach(e=>e.onclick=()=>{const p=pages[+e.dataset.preview],b=modal(p.name);b.innerHTML=p.blob.type==='application/pdf'?`<a href="${p.url}" target="_blank">Open PDF</a><object data="${p.url}" type="application/pdf" width="100%" height="650"></object>`:`<img src="${p.url}" alt="${esc(p.name)}" style="width:100%;height:auto">`;});el('previews').querySelectorAll('[data-edit]').forEach(e=>e.onclick=()=>edit(+e.dataset.edit));}
 async function edit(i){const p=pages[i],b=modal('Crop / rotate — '+p.name);b.innerHTML='<p>Crop margins in %. Keep all text and corners. Rotate first, then crop if required.</p><canvas style="max-width:100%;max-height:55vh"></canvas><div class="vd-grid">'+['Left','Right','Top','Bottom'].map(x=>`<label>${x} crop %<input type="number" data-crop="${x}" min="0" max="40" value="0"></label>`).join('')+'</div><div class="vd-actions"><button data-rotate>Rotate 90°</button><button data-apply>Apply crop</button><button data-keep>Use this image</button></div>';const img=await createImageBitmap(p.blob);let c=b.querySelector('canvas');c.width=img.width;c.height=img.height;c.getContext('2d').drawImage(img,0,0);img.close();b.querySelector('[data-rotate]').onclick=()=>{const n=document.createElement('canvas');n.width=c.height;n.height=c.width;const x=n.getContext('2d');x.translate(n.width,0);x.rotate(Math.PI/2);x.drawImage(c,0,0);c.width=n.width;c.height=n.height;c.getContext('2d').drawImage(n,0,0);};b.querySelector('[data-apply]').onclick=()=>{const vals=['Left','Right','Top','Bottom'].map(x=>Math.max(0,Math.min(40,Number(b.querySelector(`[data-crop="${x}"]`).value)||0))/100),[l,r,t,bt]=vals,n=document.createElement('canvas');n.width=Math.round(c.width*(1-l-r));n.height=Math.round(c.height*(1-t-bt));n.getContext('2d').drawImage(c,c.width*l,c.height*t,n.width,n.height,0,0,n.width,n.height);c.width=n.width;c.height=n.height;c.getContext('2d').drawImage(n,0,0);b.querySelectorAll('[data-crop]').forEach(e=>e.value=0);};b.querySelector('[data-keep]').onclick=()=>c.toBlob(blob=>{if(!blob)return;URL.revokeObjectURL(p.url);p.blob=blob;p.url=URL.createObjectURL(blob);previews();b.closest('dialog').close();},'image/jpeg',0.95);}
 async function add(files){if(busy)return;try{if(pages.length+files.length>12)throw Error('Maximum 12 files per document.');for(const file of files){if(!['image/jpeg','image/png','image/webp','application/pdf'].includes(file.type)||!file.size||file.size>15*1024*1024)throw Error('Use a JPG, PNG, WebP or PDF below 15 MB.');if(file.type.startsWith('image/')){const img=await createImageBitmap(file);const tooLarge=img.width*img.height>50000000;img.close();if(tooLarge)throw Error('Photo resolution is too large. Use a photo below 50 megapixels.');}pages.push({name:pages.length?'Page '+(pages.length+1):'Front / Page 1',blob:file,url:URL.createObjectURL(file)});}previews();el('confirm').checked=false;el('saveStatus').textContent='Photos selected. Preview them, then Save to Execution.';}catch(e){previews();el('saveStatus').textContent=e.message;}}
 el('files').onchange=e=>{add([...e.target.files]);e.target.value='';};el('camera').onchange=e=>{add([...e.target.files]);e.target.value='';};el('type').onchange=()=>{el('name').value=el('type').value;el('confirm').checked=false;};el('noExpiry').onchange=()=>{el('expiry').disabled=el('noExpiry').checked;if(el('noExpiry').checked)el('expiry').value='';};
 for(const n of ['vehicle','driver'])el(n).onchange=()=>{if(busy)return;vehicle=el('vehicle').value;driver=el('driver').value;el('confirm').checked=false;records();};
 el('inspect').onclick=()=>view(groups(selectedRows()).map(g=>g.current).filter(Boolean));
 el('offline').onclick=async()=>{const rows=groups(selectedRows()).map(g=>g.current).filter(Boolean);if(!rows.length){msg('No verified papers available. Upload and verify first.');return;}el('offline').disabled=true;msg('Preparing offline copy…');try{let html=`<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(vehicle)} Vehicle papers</title><body style="font:16px sans-serif;max-width:1000px;margin:auto;padding:18px"><h1>${esc(vehicle)} — Vehicle papers</h1><p>Offline copy downloaded ${esc(new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}))} IST. Check validity and download again after renewal.</p>`;let bytes=0;for(const r of rows){html+=`<h2>${esc(r.document_name)}</h2><p>${esc(r.vehicle_number||r.driver_name)} · Office: ${esc(r.verification_status)} · Valid until: ${esc(r.expiry_date||(r.no_expiry?'No expiry printed':'Not recorded'))}</p>`;for(const [i,p] of (r.pages||[]).entries()){const url=await resolvePage(r,p,i);if(!url)throw Error('File link unavailable');const res=await fetch(url);if(!res.ok)throw Error('Could not download a page');const blob=await res.blob();bytes+=blob.size;if(bytes>100*1024*1024)throw Error('Offline copy exceeds 100 MB. Download individual documents instead.');const src=await dataURL(blob);html+=`<h3>${esc(p.name)}</h3>${p.type==='application/pdf'?`<a download="${esc(r.document_name)}.pdf" href="${src}">Open / save PDF</a>`:`<img style="width:100%;height:auto" alt="${esc(p.name)}" src="${src}">`}`;}}download(new Blob([html+'</body></html>'],{type:'text/html'}),key(vehicle||driver)+'_Vehicle_Papers_'+day()+'.html');msg('Offline copy downloaded. Open it from Downloads without internet.');}catch(e){msg('Offline copy not completed: '+e.message);}finally{el('offline').disabled=false;}};
 el('form').onsubmit=async e=>{e.preventDefault();if(busy)return;let data={document_type:el('type').value,document_name:el('name').value.trim(),document_number:el('number').value.trim(),vehicle_number:el('type').value==='Driving Licence'?'':vehicle,driver_name:el('type').value==='Driving Licence'?driver:'',expiry_date:el('expiry').value,no_expiry:el('noExpiry').checked};try{validate(data,pages,cfg.vehicles,cfg.drivers);if(!el('confirm').checked)throw Error('Confirm all pages are clear.');busy=true;el('form').querySelectorAll('input,button,select').forEach(e=>e.disabled=true);el('vehicle').disabled=true;el('driver').disabled=true;el('saveStatus').textContent='Uploading… keep this page open.';await cfg.save(data,pages,requestId);pages.forEach(p=>URL.revokeObjectURL(p.url));pages=[];requestId=crypto.randomUUID();previews();el('confirm').checked=false;el('saveStatus').textContent='Saved in Execution. Office verification pending. Previous papers remain available.';}catch(err){el('saveStatus').textContent='Not saved: '+err.message+' Your selected pages are kept for retry.';}finally{busy=false;el('form').querySelectorAll('input,button,select').forEach(e=>e.disabled=false);el('expiry').disabled=el('noExpiry').checked;choices();}};
 function destroy(){document.querySelectorAll('.vd-dialog').forEach(d=>d.close());pages.forEach(p=>URL.revokeObjectURL(p.url));host.__vehicleDocs=null;}
 host.__vehicleDocs={identity:cfg.identity,destroy,hasDraft:()=>busy||pages.length>0,canLeave:()=>!busy&&(!pages.length||confirm('Leave without saving these selected pages?')),update(next){cfg=next;if(!cfg.vehicles.some(v=>key(v)===key(vehicle))){vehicle=cfg.vehicles[0]||'';el('confirm').checked=false;}if(!cfg.drivers.some(v=>key(v)===key(driver)))driver=cfg.drivers[0]||'';if(!busy)choices();records();}};choices();records();
}
root.AZPVehicleDocs={mount,key,expiry,validate,visible,groups,safeURL,TYPES};
if(typeof module!=='undefined')module.exports=root.AZPVehicleDocs;
})(typeof window==='undefined'?globalThis:window);
