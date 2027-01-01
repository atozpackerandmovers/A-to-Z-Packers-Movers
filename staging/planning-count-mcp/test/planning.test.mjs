import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createRpc, countRows, dateKey, PROJECT, EXPECTED, TEST_DATE, validateProject} from '../core.mjs';
import {createHandler} from '../http.mjs';
import {authorizeClaims} from '../auth.mjs';
const rows = JSON.parse(await readFile(new URL('../fixtures.json', import.meta.url)));
const call = (name='count_planning_sheets', args={date:TEST_DATE}) => ({jsonrpc:'2.0', id:1, method:'tools/call', params:{name,arguments:args}});
test('predetermined unique count, neighboring dates and empty date', () => {
  assert.equal(countRows(rows, TEST_DATE).count, EXPECTED);
  assert.equal(countRows(rows, '2026-12-05').count, 1);
  assert.equal(countRows(rows, '2026-12-07').count, 1);
  assert.equal(countRows(rows, '2026-12-08').count, 0);
  assert.equal(countRows(rows, TEST_DATE).timezone, 'Asia/Kolkata');
});
test('calendar validation never substitutes today', () => {
  for (const v of ['2026-02-29', '2026-13-01', 'today', '06/12/2026', '', null, '2026-12-06T00:00:00Z']) assert.throws(()=>dateKey(v));
  assert.equal(dateKey('2028-02-29'), '2028-02-29');
});
test('wrong date, extra args, write tools and protocol writes cause no reads', async () => {
  let reads=0; const rpc=createRpc(async()=>{reads++;return rows;});
  for (const b of [call('delete_planning_sheet'),call('update_salary'),call('count_planning_sheets',{date:'2026-02-30'}),call('count_planning_sheets',{date:TEST_DATE,write:true}),{jsonrpc:'2.0',id:1,method:'resources/write'}]) assert((await rpc(b)).error);
  assert.equal(reads,0);
  assert.equal((await rpc(call())).result.structuredContent.count,EXPECTED);
});
test('unavailable, invalid or oversized source never returns successful zero', async () => {
  for(const load of [async()=>{throw Error('private');},async()=>Array(501).fill(rows[0]),async()=>[{...rows[0],synthetic:false}]]) {
    const result=await createRpc(load)(call());
    assert.equal(result.error.code,-32603); assert(!JSON.stringify(result).includes('private'));
  }
});
test('staging project isolation fails closed', () => {
  const env={STAGING_PROJECT_ID:PROJECT,GOOGLE_CLOUD_PROJECT:PROJECT,STAGING_ONLY:'true'};
  validateProject(env);
  for(const patch of [{GOOGLE_CLOUD_PROJECT:'az-packers-quotation'},{STAGING_ONLY:'false'},{FIREBASE_CONFIG:'{}'},{FIRESTORE_EMULATOR_HOST:'localhost:1'},{GOOGLE_APPLICATION_CREDENTIALS:'/tmp/key.json'}]) assert.throws(()=>validateProject({...env,...patch}));
  assert.throws(()=>validateProject({}));
});
test('authorization requires allowed subject and scope and expiry', () => {
  const claims={sub:'fictional-user',exp:99,iat:1,scope:'planning:read'};
  authorizeClaims(claims,['fictional-user']);
  for(const patch of [{sub:'other'},{scope:'planning:write'},{exp:undefined},{iat:undefined}]) assert.throws(()=>authorizeClaims({...claims,...patch},['fictional-user']));
});
test('HTTP auth blocks data; authenticated MCP count and negatives', async t => {
  let reads=0;
  const resource='https://fictional.invalid/mcp';
  const server=createServer(createHandler({resource,issuer:'https://issuer.invalid',verify:async token=>{if(token!=='unit-test-only')throw Error();},rpc:createRpc(async()=>{reads++;return rows;})}));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const url=`http://127.0.0.1:${server.address().port}`;
  const headers={'Content-Type':'application/json',Accept:'application/json, text/event-stream',Authorization:'Bearer unit-test-only'};
  for(const authorization of [undefined,'Bearer invalid','Basic bad']) {
    const h={...headers}; if(authorization)h.Authorization=authorization;else delete h.Authorization;
    const response=await fetch(url+'/mcp',{method:'POST',headers:h,body:JSON.stringify(call())});
    assert.equal(response.status,401);assert(!JSON.stringify(await response.json()).includes('count'));assert(response.headers.get('WWW-Authenticate'));
  }
  assert.equal(reads,0);
  const request=async body=>fetch(url+'/mcp',{method:'POST',headers,body:JSON.stringify(body)});
  const init=await request({jsonrpc:'2.0',id:2,method:'initialize',params:{protocolVersion:'2025-06-18'}});
  assert.equal((await init.json()).result.protocolVersion,'2025-06-18');
  const list=await request({jsonrpc:'2.0',id:3,method:'tools/list'});
  assert.deepEqual((await list.json()).result.tools.map(x=>x.name),['count_planning_sheets']);
  const good=await request(call());assert.equal((await good.json()).result.structuredContent.count,EXPECTED);
  for(const body of [call('delete_planning_sheet'),call('count_planning_sheets',{date:'2026-02-30'})])assert((await (await request(body)).json()).error);
  for(const method of ['GET','PUT','PATCH','DELETE'])assert.equal((await fetch(url+'/mcp',{method,headers})).status,405);
  assert.equal((await fetch(url+'/mcp',{method:'POST',headers:{...headers,Origin:'https://hostile.invalid'},body:JSON.stringify(call())})).status,403);
  assert.equal((await fetch(url+'/mcp',{method:'POST',headers,body:'{'})).status,400);
  assert.equal((await fetch(url+'/.well-known/oauth-protected-resource')).status,200);
  assert.equal(reads,1);
});
test('real JWT signatures, expiry, issuer and resource audience fail closed locally', async () => {
  const {generateKeyPair, SignJWT} = await import('jose');
  const {verifySignedToken} = await import('../auth.mjs');
  const {privateKey, publicKey}=await generateKeyPair('RS256');
  const other=await generateKeyPair('RS256');
  const config={issuer:'https://issuer.invalid',audience:'https://fictional.invalid/mcp',subjects:['fictional-user']};
  async function sign({issuer=config.issuer,audience=config.audience,expiry='5m',scope='planning:read',key=privateKey}={}) {
    return new SignJWT({scope}).setProtectedHeader({alg:'RS256'}).setSubject('fictional-user').setIssuer(issuer).setAudience(audience).setIssuedAt().setExpirationTime(expiry).sign(key);
  }
  await verifySignedToken(await sign(),publicKey,config);
  for(const patch of [{issuer:'https://wrong.invalid'},{audience:'https://other.invalid/mcp'},{expiry:'-1m'},{scope:'planning:write'},{key:other.privateKey}]) await assert.rejects(()=>sign(patch).then(token=>verifySignedToken(token,publicKey,config)));
});
