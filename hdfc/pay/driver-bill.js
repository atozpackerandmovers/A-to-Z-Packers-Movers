// No Firestore writes here. The payment URL must be the quotation's original ticket.
import {validNo,rupees} from './ledger.js';
import {loadingTarget} from './schedule.js';

export const driverName=s=>String(s||'').trim().toLowerCase().replace(/^(?:driver|drv)\s+/,'').trim();
export function assigned(job,user){
  if(user?.role!=='Driver'||!user.authOk||!validNo(job?.linked_quotation_no))return false;
  const name=driverName(user.name);
  const drivers=[job.driver_name,job.assigned_driver,job.assigned_driver_name,job.driverName,job.driver]
    .filter(Boolean).map(driverName);
  return !!name && drivers.length>0 && drivers.every(v=>v===name) &&
    !/cancel|deleted|void/i.test(String(job.status||'')+' '+String(job.job_status||''));
}

export function currentBill(g,d) {
  if(!g||!d||g.number!==d.number||!validNo(g.number)||!['90_10','100'].includes(g.plan)||
    !/^[a-f0-9]{64}$/.test(g.key)||![0,1,2,3,4].includes(d.stage)||
    ![g.total,g.advance,d.due].every(Number.isSafeInteger)||g.total<100||g.advance<=0||
    g.advance>loadingTarget({total:g.total})||d.due<0) return null;
  const target=loadingTarget({total:g.total,paymentPlan:g.plan});
  const [label,due,paid]=[
    ['Under review',0,null],['Booking advance',g.advance,0],
    ['At loading',target-g.advance,g.advance],
    [g.plan==='100'?'At loading':'At unloading',g.plan==='100'?g.total-g.advance:g.total-target,g.plan==='100'?g.advance:target],
    ['Paid in full',0,g.total]
  ][d.stage];
  if((d.stage===2&&g.plan==='100')||due!==d.due||([1,2,3].includes(d.stage)&&due<1))return null;
  return {label,due,paid,remaining:paid===null?null:g.total-paid};
}

function matches(g,j,user) {
  return assigned(j,user) && g?.number===j.linked_quotation_no && g.planning===j.planning_no &&
    driverName(g.driver)===driverName(user.name) && g.customer===j.customer_name &&
    g.total===Math.round(Number(j.total_amount)*100) &&
    (!j.linked_backend_id || j.linked_backend_id===g.source);
}

export function showBill(root,job,user,{watch,qr,origin,active}) {
  let disposed=false,stopGrant,stopDue,epoch=0,session=0,revision=0;
  const live=()=>!disposed&&active()&&root.isConnected&&!document.hidden&&navigator.onLine;
  const reset=(message)=>{
    epoch++;
    root.replaceChildren();
    if(message)root.textContent=message;
    if(root.previousElementSibling)root.previousElementSibling.hidden=!message;
  };
  function disconnect(){
    session++;revision++;
    stopGrant?.();stopGrant=null;stopDue?.();stopDue=null;
    reset('Connect to verify the current amount.');
  }
  function load(){
    disconnect();
    if(!live()||!assigned(job,user))return;
    reset('Checking the quotation…');
    const token=session;
    const unavailable=()=>{
      if(token!==session)return;
      revision++;
      stopDue?.();stopDue=null;reset('QR unavailable. Confirm assignment with the office.');};
    stopGrant=watch(['azpTickets',job.linked_quotation_no,'driver','current'],grant=>{
      if(token!==session)return;
      const next=++revision;
      if(!live()||!matches(grant,job,user))return unavailable();
      stopDue?.();
      reset('Checking bank-confirmed payments…');
      const grantKey=grant.key;
      if(!/^[a-f0-9]{64}$/.test(grantKey))return unavailable();
      stopDue=watch(['azpDue',grantKey],async due=>{
        if(!live()||next!==revision)return;
        const b=currentBill(grant,due);
        if(!b)return reset('Payment status unavailable. Do not collect.');
        reset('');
        const version=epoch;
        const row=(value,style='')=>{
          const el=document.createElement('div');el.className=style;el.textContent=value;
          root.appendChild(el);return el;
        };
        row('Quotation '+grant.number+' · '+(grant.plan==='100'?'100% loading':'90% / 10%'),'text-xs text-slate-500');
        if(b.paid===null){row('Bank review pending. Do not collect.','font-bold text-orange-800');return;}
        row('Total '+rupees(grant.total)+' · Advance received '+rupees(b.paid?grant.advance:0),'text-sm mt-2');
        row('Confirmed '+rupees(b.paid)+' · Balance '+rupees(b.remaining),'text-sm');
        if(!b.due){row('Paid in full · ₹0 due','text-lg font-black text-emerald-800');return;}
        row(b.label+' · Due now '+rupees(b.due),'text-xl font-black text-emerald-800 mt-2');
        if(due.stage===2)row('At unloading '+rupees(grant.total-b.paid-b.due),'text-sm');
        const frame=row('Preparing QR…','text-center bg-white rounded-xl my-2 p-2');
        row('Show this QR to the customer. If already paid, wait for office confirmation. Do not collect twice.','text-xs text-slate-600');
        try{
          const image=await qr(origin+'/hdfc/pay/#'+grantKey,{width:440,margin:4,errorCorrectionLevel:'M'});
          if(!live()||epoch!==version)return;
          const img=document.createElement('img');
          img.alt='Quotation QR for '+grant.customer;img.src=image;
          img.style.cssText='display:block;width:240px;max-width:100%;height:auto;margin:auto';
          frame.replaceChildren(img);
        }catch{if(version===epoch)frame.textContent='QR unavailable. Contact the office.'}
      },()=>next===revision&&reset('Unable to verify the amount. Do not collect.'));
    },unavailable);
  }
  const visible=()=>document.hidden?disconnect():load();
  document.addEventListener('visibilitychange',visible);
  window.addEventListener('offline',disconnect);window.addEventListener('online',load);
  load();
  return ()=>{disposed=true;disconnect();document.removeEventListener('visibilitychange',visible);
    window.removeEventListener('offline',disconnect);window.removeEventListener('online',load)};
}
