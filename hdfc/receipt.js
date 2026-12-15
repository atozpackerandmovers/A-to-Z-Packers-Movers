import {names,rupees} from './ledger.js';
import {isTest} from './session.js';
export const panel=document.getElementById('panel');
export function add(tag,text,cls=''){
  const el=document.createElement(tag);
  el.textContent=text;el.className=cls;panel.append(el);return el;
}
export function start(title,number){
  panel.replaceChildren();
  if(isTest)add('p','INTERNAL PILOT  /  NO REAL PAYMENTS','notice');
  if(number)add('small','Quotation · '+number);
  add('h1',title);
}
export function action(label,doIt,cls=''){
  const button=add('button',label,cls);
  button.onclick=async()=>{button.disabled=true;try{await doIt()}catch(e){
    panel.querySelector('[role=alert]')?.remove();
    add('p',e.code?'Unable to verify. Check access and reload Sales before retrying.':e.message,'notice').role='alert';
  }finally{button.disabled=false}};
  return button;
}
const cash=v=>'Rs. '+rupees(v).slice(1);
export function download(number,rows,customer=''){
  const last=rows.at(-1);
  const title=last.stage===3?'Paid in Full':names[last.stage]+' Receipt';
  const doc=new window.jspdf.jsPDF({unit:'pt',format:'a4'});
  const line=(text,x,y,size=11,bold=false,right=false,color='#14304a')=>{
    doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);doc.setTextColor(color);
    doc.text(String(text),x,y,{align:right?'right':'left'});
  };
  const box=(x,y,w,h,color)=>{doc.setFillColor(color);doc.rect(x,y,w,h,'F')};
  box(0,0,596,8,'#007365');line('A TO Z PACKERS & MOVERS',38,53,16,true);
  line(isTest?'TEST ONLY':'MONEY RECEIPT',556,53,11,true,true,'#00685b');box(38,74,518,1,'#c7d7df');
  line(title,38,130,28,true);line('Receipt   HP'+number+'-0'+last.stage,38,160);
  line('Quotation   '+number,38,181);
  if(customer)line('Customer   '+String(customer).replace(/[^ -~]/g,' ').slice(0,56),38,202);
  box(38,228,518,82,'#e4f5ef');line('THIS PAYMENT',54,253,10,true);
  line(cash(last.amount),54,288,24,true,false,'#00685b');line('HDFC Bank / UPI',536,278,12,true,true);
  line('PAYMENT HISTORY',38,353,11,true);
  rows.forEach((r,i)=>{
    const y=391+52*i;line(names[r.stage],38,y,12,true);line(cash(r.amount),555,y,12,true,true);
    if(r.ref)line('UPI ref. '+r.ref+'    /    '+r.issued.toDate().toLocaleString('en-GB',{timeZone:'Asia/Kolkata'})+' IST',38,y+17,10);
    box(38,y+27,518,1,'#dbe5eb');
  });
  [['Quotation total',last.balance+last.received],['Total received',last.received],['Balance due',last.balance]].forEach(([k,v],i)=>{
    line(k,38,603+34*i,14,i===2);line(cash(v),555,603+34*i,14,true,true);
  });
  box(38,740,518,1,'#c7d7df');
  line(isTest?'INTERNAL ONLY / No monetary value':'Recorded after manual bank confirmation by the owner.',38,769,11,true);
  line('A TO Z Packers & Movers   /   Cuttack   /   +91 93388 88550',38,792,10);
  doc.save('HP'+number+'-0'+last.stage+'.pdf');
}
