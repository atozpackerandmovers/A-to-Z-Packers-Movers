/* Mount the secure cabinet in the existing portal, without changing unrelated auth or modules. */
(function(root){'use strict';
function mount(host,mode,driver=''){
 const identity=mode+'|'+driver;if(host.__vehicleDocs?.identity===identity)return;host.__vehicleDocs?.destroy();host.replaceChildren();
 const frame=document.createElement('iframe');frame.title='Secure Vehicle Documents';frame.src='vehicle-documents-private.html?mode='+encodeURIComponent(mode)+(driver?'&driver='+encodeURIComponent(driver):'');frame.style.cssText='width:100%;height:780px;border:0;display:block;';host.append(frame);
 function resize(event){if(event.origin===location.origin&&event.source===frame.contentWindow&&event.data?.type==='AZP_PRIVATE_VEHICLE_HEIGHT'&&Number.isFinite(event.data.height)){frame.style.height=Math.max(600,Math.min(16000,event.data.height+20))+'px';}}
 root.addEventListener('message',resize);host.__vehicleDocs={identity,canLeave(){try{return frame.contentWindow?.azpVehicleDocsCanLeave?.()!==false;}catch{return false;}},destroy(){root.removeEventListener('message',resize);frame.remove();host.__vehicleDocs=null;}};
}
root.AZPPrivateVehicleFrame={mount};
})(window);
