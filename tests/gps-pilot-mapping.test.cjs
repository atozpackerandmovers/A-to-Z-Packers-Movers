const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const driver=fs.readFileSync(path.join(__dirname,'../driver.html'),'utf8');
const execution=fs.readFileSync(path.join(__dirname,'../executions.html'),'utf8');
const evaluate=(source,match,name)=>{const text=source.match(match)?.[0];assert.ok(text,'Missing '+name);return JSON.parse(vm.runInNewContext(text+'\nJSON.stringify('+name+')'))};
const driverMap=evaluate(driver,/const azpProductionDrivers=\{[^\n]+/,'azpProductionDrivers');
const lists=[
 evaluate(execution,/const AZP_ETA_EXEC_DRIVER_MAP=\[[\s\S]*?\n    \];/,'AZP_ETA_EXEC_DRIVER_MAP'),
 evaluate(execution,/const PGM_LIMIT=60,[\s\S]*?PGM_DRIVERS=\[[\s\S]*?\];/,'PGM_DRIVERS'),
 evaluate(execution,/const DRIVERS=\[[\s\S]*?\n\];/,'DRIVERS')];
const desired=[['DRIVER_SANJAY_001','OD-05-BS-8855','Sanjay_Drv'],['DRIVER_SANTOSH_001','OD-02-BY-8855','Santosh']];
test('portal uses exact Sanjay_Drv login, not legacy duplicate Sanjay',()=>{assert.deepEqual(driverMap.sanjaydrv,{id:desired[0][0],vehicle:desired[0][1],pendingPilot:true});assert.equal(driverMap.sanjay,undefined);assert.deepEqual(driverMap.santosh,{id:desired[1][0],vehicle:desired[1][1],pendingPilot:true});assert.equal(driverMap.mahesh.vehicle,'OD-33-AR-8855')});
test('all three Execution maps contain distinct driver and vehicle bindings',()=>{for(const list of lists){assert.equal(new Set(list.map(x=>x.id)).size,list.length);assert.equal(new Set(list.map(x=>x.vehicle)).size,list.length);for(const [id,vehicle,name] of desired)assert.deepEqual(list.find(x=>x.id===id),{id,vehicle,name,pendingPilot:true})}});
test('review branch intentionally fails closed for unmapped UID or disabled pilot',()=>{assert.match(driver,/uidVerified:pilotReady&&!!profileUid/);assert.match(execution,/if\(d\.pendingPilot&&!expectedUids\[d\.id\]\)return/);assert.match(execution,/if\(d\.pendingPilot&&profile\?\.pilotEnabled!==true\)return/);assert.match(execution,/if\(AZP_ETA_EXEC_DRIVER_MAP\.some\(d=>d\.pendingPilot/);});
