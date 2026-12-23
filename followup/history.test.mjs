import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const page=readFileSync('item-lists.html','utf8');
const block=page.slice(page.indexOf('function showAmanCalls('),page.indexOf('let historyFirebaseRows ='));
const rows=['pending','not_interested'].map((status,i)=>({status,contact_number:'+91900000000'+i,reply:'<test>',called_at:'2026-12-23T09:00:00Z'}));
const element=()=>({children:[],style:{},append(x){this.children.push(x)},replaceChildren(){this.children=[]}});
const list=element(),meta=element(),empty=element();
function run(status,q=''){
 const render=Function('getHistorySearchValue','amanCalls','historyFirebaseRows','document',block+';return showAmanCalls')(()=>q,rows,[{contact_number:'9000000000',created_at:'2026-12-23T10:00:00Z'}],{createElement:element});
 render(status,list,meta,empty);
 return list.children.flatMap(c=>c.children.map(l=>l.textContent)).join(' ');
}
assert.match(run('pending'),/List received.*9000000000.*<test>.*newer list/);
assert.match(run('not_interested'),/Do not call.*9000000001/);
assert.equal(run('pending','00001'),'');
assert.equal(run('pending','00000').includes('Do not call'),true);
console.log('4 History tests passed');
