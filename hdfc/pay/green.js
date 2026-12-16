import {paymentTerms,requirePlan} from './schedule.js';
import {logo,stamp} from './artwork.js';

const green='#006c60', dark='#00483f', ink='#0d253f', muted='#526478', pale='#e9f6f2';
const money=v=>'Rs. '+Number(v).toLocaleString('en-IN',{maximumFractionDigits:2});
const clean=s=>String(s??'').replace(/\s+/g,' ').trim();
const date=s=>s?new Date(s+'T12:00:00').toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}):'-';
const itemText=item=>{
  if(typeof item==='string') return clean(item);
  const name=clean(item.name||item.summary||item.description||item.item);
  const qty=Number(item.qty??item.quantity??item.count??1);
  return name+(qty>1&&!new RegExp('[x×]\\s*'+qty+'$','i').test(name)?' × '+qty:'');
};

// The payment object must come from the saved quotation's own ticket.
export function renderGreen(jsPDF,q,payment) {
  requirePlan(q.paymentPlan);
  if(!payment?.url || !payment.image) throw Error('Quotation payment link required.');
  return render(jsPDF,q,payment);
}

export function renderEstimate(jsPDF,q){
  if(!q.isRevision || !q.revisedFromQuotationId)throw Error('Choose an original quotation.');
  requirePlan(q.paymentPlan);
  return render(jsPDF,q,null);
}

function render(jsPDF,q,payment){
  const d=new jsPDF({unit:'pt',format:'a4',compress:true});
  const items=q.items?.length?q.items:JSON.parse(q.items_json||'[]');
  const num=payment?q.quotation_number:'Ref. '+q.revisedFromQuotationId, title='A TO Z Packers & Movers Pvt. Ltd.';
  const font=(size,bold)=>d.setFont('helvetica',bold?'bold':'normal').setFontSize(size);
  const text=(s,x,y,size=11,bold=false,color=ink,max=520,align='left')=>{
    font(size,bold);
    const value=clean(s), width=d.getTextWidth(value);
    if(width>max) d.setFontSize(size*max/width);
    d.setTextColor(color);d.text(value,x,y,{align});
  };
  const lines=(s,w,size=10.5,bold=false)=>{font(size,bold);return d.splitTextToSize(clean(s),w)};
  const box=(x,y,w,h,color,r=0)=>{
    d.setFillColor(color);
    if(r)d.roundedRect(x,y,w,h,r,r,'F');else d.rect(x,y,w,h,'F');
  };
  const rule=y=>box(39,y,517,.65,'#7db6ac');
  function header(first=false){
    const h=first?98:72, side=h-18, x=side+49;
    box(0,0,10,842,green);box(0,0,596,h,dark);box(0,h,596,5,'#23bf99');
    box(34,9,side,side,'#ffffff',5);
    d.addImage(logo,'PNG',36,11,side-4,side-4,'brand');
    text(title,x,first?41:33,24,true,'#ffffff',555-x);
    text('H. O. 211 Deula Sahi, Tulasipur, Cuttack | Mobile: +91-933-8888-550 | Landline: 0671-3554640',x,first?62:54,10,false,'#ffffff',558-x);
    if(first)text('GSTIN: 21BBTPS3094R2ZN | State: 21-Odisha',x,81,10.6,true,'#c8f9e7');
    const label=!payment?'REVISED ESTIMATE':q.isRevision?'REVISED QUOTATION':'QUOTATION';
    text(first?label:label+'   /   '+num,39,h+27,10,true,green,245);
    text(first?num:q.customer_name,556,h+27,10,true,green,260,'right');
  }
  const newPage=()=>{d.addPage();header()};
  header(true);
  const from=clean(q.from_location),to=clean(q.to_location);
  const city=s=>s.split(',')[0];
  const route=city(from)+'   to   '+city(to);
  text(route,39,159,27,true,ink,517);
  text(q.service_type+(q.isRevision && q.vehicle_label?'   |   '+q.vehicle_label:''),39,182,12,false,muted,320);
  text(items.length+' entries',556,182,11,true,green,150,'right');
  box(39,198,517,119,green,10);
  text('TOTAL AMOUNT',56,233,10,true,'#cafaf0');
  text(money(q.total_amount),56,279,33,true,'#ffffff',194);
  box(260,214,.75,87,'#6ec7b5');
  const details=[['Customer',q.customer_name],['Mobile',q.party_mobile],['Date',date(q.quotation_date)],['Valid till',date(q.valid_till)]];
  if(q.customer_gst_number)details.push(['GSTIN',q.customer_gst_number]);
  details.forEach(([label,value],i)=>{
    const y=222+i*(details.length===5?20:25);
    text(label,274,y,11,false,'#ddfff5');
    text(value,539,y,12,true,'#ffffff',207,'right');
  });
  text('Service details',39,350,18,true);rule(361);
  let y=386;
  const columns=(values,width)=>{
    let height=0;
    values.forEach(([label,value],i)=>{
      const x=39+i*width;
      text(label,x,y,9,true,green);
      const rows=lines(value,width-16,10.6,true);
      rows.forEach((line,j)=>text(line,x,y+18+13*j,10.6,true,ink,width-12));
      height=Math.max(height,rows.length);
    });
    y+=height*13+35;
  };
  columns([['FROM LOCATION',from],['TO LOCATION',to]],266);
  if(q.transit_provided)columns([['ESTIMATED TRANSIT TIME',q.transit_time||'To be confirmed'],['TRACKING',q.tracking||'N/A'],['DELIVERY TYPE',q.delivery_type||'N/A']],178);
  rule(y-13);
  if(q.isRevision){
    text('Revises '+q.revisedFromQuotationId+(payment?'   |   Use only this version for payment.':''),39,y+2,10.5,true,green,517);
    y+=20;
  }
  const charges=['Base amount  '+money(q.base_amount),'Electrification  '+(q.electrification_required?money(q.electrification_amount):'No')];
  if(q.isRevision && +q.revision_discount>0){
    charges[0]='Shifting before discount  '+money(+q.base_amount + +q.revision_discount);
    charges.splice(1,0,'Discount   - '+money(q.revision_discount));
  }
  if(+q.transit_insurance||+q.pranjeet_insurance)charges.push('Transit insurance  '+money(q.transit_insurance||q.pranjeet_insurance));
  if(+q.gst_amount)charges.push('GST ('+q.gst_percentage+'%)  '+money(q.gst_amount));
  charges.forEach((v,i)=>text(v,39+266*(i%2),y+6+19*Math.floor(i/2),11,false,ink,250));
  y+=Math.ceil(charges.length/2)*19+8;
  text('Including packing, loading, unloading and transportation services.',39,y,10,false,muted);
  if(y>550){newPage();y=115}
  y=Math.max(582,y+29);
  text(payment?'Payment details':'Proposed payment terms',39,y,18,true);
  text(q.paymentPlan==='100'?'100% AT LOADING':'90% AT LOADING   /   10% AT UNLOADING',556,y,10,true,green,270,'right');
  y+=13;box(39,y,517,158,pale,9);
  const advance=Math.round(q.booking_advance*100), total=Math.round(q.total_amount*100);
  [['Booking advance',advance],['Balance after advance',total-advance]].forEach(([label,v],i)=>{
    text(label,57,y+34+i*33,12,true);
    text(money(v/100),391,y+34+i*33,16,true,green,161,'right');
  });
  if(payment){
  text('HDFC Bank  |  Scan or tap to check the amount due',57,y+99,11,true,green,337);
  text('Already paid? Wait for bank confirmation before paying again.',57,y+124,10,false,ink,337);
  d.addImage(payment.image,'PNG',425,y+9,104,104,'payment');
  box(420,y+117,114,28,green,4);
  text('View & Pay',477,y+135,11,true,'#ffffff',100,'center');
  d.link(420,y+6,114,141,{url:payment.url});

  }else{
    text('For review only. This estimate does not request payment.',57,y+99,11,true,green,465);
    text('Please contact our office to reconcile any previous payments.',57,y+124,10,false,ink,465);
  }
  const terms=[...(payment?paymentTerms(q,money):['Existing payments and receipts remain on the original quotation.']),
    'For car, bike and part-load household consignments, 100% payment must be made at the loading point.',
    'All payment transactions should be made online.',
    'Extra items may result in additional charges.',
    'We will refund your full payment if the AC cannot be installed or uninstalled due to unsuitable conditions. However, if extra effort is needed at the location either during removal or installation, additional charges may apply depending on the situation.'];
  const blocks=terms.map((v,i)=>lines(v,495,10.5,i<2));
  const termHeight=blocks.reduce((h,b)=>h+b.length*14+6,35);
  const limit=641-termHeight;
  // Group up to fourteen pairs per page. Long names wrap without hiding quantities.
  let index=0, bottom=0;
  while(index<items.length){
    newPage();
    text(index?'Item list continued':'Item list',39,128,19,true);
    const count=Math.min(items.length-index,28), left=Math.ceil(count/2);
    const pairs=Array.from({length:left},(_,i)=>[index+i,index+i+left].map(k=>
      k>=index+count?null:{k,rows:lines(itemText(items[k]),203,10.7)}));
    const heights=pairs.map(pair=>Math.max(24,...pair.map(v=>v?v.rows.length*13+10:0)));
    const room=(index+count===items.length?limit-201:560);
    const minHeight=heights.reduce((s,h)=>s+h,0);
    const extra=Math.max(0,Math.min(14,(room-minHeight)/left));
    function tableHead(){
      for(const x of [39,305]){box(x,144,251,28,green,3);text('NO.',x+10,162,9,true,'#ffffff');text('ITEM DESCRIPTION',x+43,162,9,true,'#ffffff')}
      bottom=172;
    }
    tableHead();
    pairs.forEach((pair,i)=>{
      const h=heights[i]+extra;
      if(h>573)throw Error('Please split the long item description into shorter entries.');
      if(bottom+h>755){newPage();text('Item list continued',39,128,19,true);tableHead()}
      pair.forEach((v,c)=>{
        if(!v)return;
        const x=39+266*c;
        if(i%2===0)box(x,bottom,251,h,pale);
        text(v.k+1,x+10,bottom+16,10,true,muted);
        v.rows.forEach((row,j)=>text(row,x+43,bottom+16+13*j,10.7,false,ink,202));
      });
      bottom+=h;
    });
    index+=count;
    rule(bottom);
  }
  if(!bottom||bottom+27>limit){newPage();bottom=104}
  y=bottom+27;
  text('Terms & Conditions',39,y,17,true);rule(y+10);y+=30;
  blocks.forEach((rows,i)=>{
    d.setFillColor(green);d.circle(46,y-3,2.3,'F');
    rows.forEach(row=>{text(row,59,y,10.5,i<2,ink,495);y+=14});
    y+=6;
  });
  text('For '+title,298,664,10.5,true,ink,400,'center');
  d.addImage(stamp,'PNG',225,669,145,81,'seal');
  text('Authorized Signatory & Stamp',298,763,10.2,true,ink,400,'center');
  const pages=d.getNumberOfPages();
  for(let i=1;i<=pages;i++){
    d.setPage(i);rule(774);text(title,39,793,10.7,true);
    text(num,556,793,10,true,ink,225,'right');
    text('Move with Confidence - We Handle Your World with Care!',39,810,9.6,false,muted);
    text('PAGE '+i+' OF '+pages,556,810,8,true,muted,145,'right');
  }
  return d;
}
