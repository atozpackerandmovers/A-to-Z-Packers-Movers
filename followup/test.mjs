import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
const sync=read('live/sync.js','utf8');
const part=(a,b)=>sync.slice(sync.indexOf(a),sync.indexOf(b,sync.indexOf(a)));
const test=Function('AGENT_ID','validUuid',part('const need=', '// Bolna')+part('function turns(', 'const yes=')+part('const phoneIN=', 'function confirmedPhone')+read('followup/evening.mjs','utf8').replaceAll('export function','function')+read('followup/aman.js','utf8')+';return followup')('demo',()=>true);
const run=(v,opt={})=>test({agent_id:'demo',status:'completed',created_at:'2026-12-23T05:00:00Z',telephony_data:{to_number:'9000000001',provider_call_id:'test',call_type:'outbound'},transcript:'Assistant: List?\nUser: '+v,...opt},'9000000002');
assert.equal(run('मैं शाम को भर दूँगा।').status,'pending');
assert.equal(run('कल शाम को 6 बजे कॉल करिए').status,'pending');
assert.equal(run('मुझे सर्विस नहीं चाहिए').status,'not_interested');
for(const v of ['पता नहीं','अभी नहीं','शाम को नहीं','हाँ सेव करिए','ठीक है\nAssistant: call me later'])assert.equal(run(v),undefined);
for(const opt of [{answered_by_voice_mail:true},{status:'no-answer'},{agent_id:'other'}])assert.equal(run('call me later',opt),undefined);
console.log('13 scenarios passed')

assert.equal(run('कॉल मत करना अभी').status,'not_interested');
assert.equal(run('कॉल मत करना\nAssistant: OK\nUser: call me later').status,'not_interested');
assert.equal(run('अभी'),undefined);
for(const line of ['अभी','शाम को','5 बजे','शाम को साढ़े पाँच बजे','मैं अभी भर देता हूँ','शाम को भरता हूँ'])assert.equal(run(line,{transcript:'Assistant: आप लिस्ट कब तक भर पाएँगे?\nUser: '+line+'\nAssistant: धन्यवाद\nUser: ठीक है'}).status,'pending',line);
