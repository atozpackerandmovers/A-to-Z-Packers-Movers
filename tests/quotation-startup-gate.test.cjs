const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const html = readFileSync(join(__dirname, '../quotation-test-4.html'), 'utf8');
const gate = html.match(/<script id="azp-quote-startup-gate">([\s\S]*?)<\/script>/)[1];
function forUrl(search) {
  const window = { location: { search } };
  vm.runInNewContext(gate, { window, URLSearchParams, console: { error() {} } });
  return window;
}
test('legacy URL still starts background services immediately', () => {
  const w = forUrl('');
  let count = 0;
  w.azpDeferQuoteBackground(() => count++);
  w.azpStartQuoteBackground('history');
  assert.equal(count, 1);
});
test('quick entry defers background work through form and preview', () => {
  const w = forUrl('?quoteEntry=1');
  const log = [];
  w.azpDeferQuoteBackground(() => log.push('history'));
  w.azpDeferQuoteBackground(() => { throw Error('one service unavailable'); });
  w.azpDeferQuoteBackground(() => log.push('today work'));
  w.azpStartQuoteBackground('form');
  w.azpStartQuoteBackground('preview');
  assert.deepEqual(log, []);
  w.azpStartQuoteBackground('history');
  w.azpStartQuoteBackground('sales');
  assert.deepEqual(log, ['history','today work']);
  w.azpDeferQuoteBackground(() => log.push('late'));
  assert.deepEqual(log, ['history','today work','late']);
});

test('real history startup registers five broader listeners only on demand in quick mode', () => {
  const core = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .map(v => v[1]).find(src => src.includes('window.forceFirebaseHistoryRefresh = refreshGlobalHistoryFromFirebase;'))
    .replace(/^\s*import\s*\{[^}]*\}\s*from\s*['"][^'"]+['"];?/gm,'');
  for (const search of ['', '?quoteEntry=1']) {
    const w = forUrl(search), observers = [], timers = [];
    vm.runInNewContext(core, {
      window: w, initializeApp: () => ({}), getFirestore: () => ({}),
      collection: (_db, name) => name, onSnapshot: (name) => { observers.push(name); },
      setTimeout: (_fn, ms) => { timers.push(ms); }, console: { error() {} }
    });
    const expected = ['quotations', 'salesBills', 'planningSheets', 'itemLists', 'agreements'];
    if (search) {
      assert.deepEqual(observers, []);
      assert.deepEqual(timers, []);
      assert.equal(typeof w.saveQuotationToFirebase, 'function');
      w.azpStartQuoteBackground('preview');
      assert.deepEqual(observers, []);
      w.azpStartQuoteBackground('history');
      w.azpStartQuoteBackground('sales');
    }
    assert.deepEqual(observers, expected);
    assert.deepEqual(timers,[3000,12000]);
  }
});

test('History matches a complete Indian phone across saved formatting and fields', () => {
  const start = html.indexOf('    function azpHistoryPhoneKey(');
  const end = html.indexOf('    // Render history', start);
  const history = { value: '+91 00000-00002' };
  const ctx = vm.createContext({
    document: { getElementById: () => history },
    azpNormalizeSearchText: s => String(s || '').toLowerCase().trim(),
    azpGetQuotationSortDate: () => 0,
    quotations: [
      { quotation_number:'A', party_mobile:'0000000002' },
      { quotation_number:'B', partyMobile:'(+91) 00000 00002' },
      { quotation_number:'C', party_mobile:'0000000003', customer_name:'0000000002 test name' },
    ],
  });
  vm.runInContext(html.slice(start,end),ctx);
  const query = () => JSON.parse(vm.runInContext('JSON.stringify(getFilteredQuotations().map(q=>q.quotation_number))',ctx));
  assert.deepEqual(query(), ['A','B']);
  history.value = '0000000003'; assert.deepEqual(query(), ['C']);
  history.value = 'test name'; assert.deepEqual(query(), ['C']);
});

test('only a server-backed snapshot lets empty History look authoritative', () => {
  const core = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .map(v => v[1]).find(src => src.includes('window.forceFirebaseHistoryRefresh = refreshGlobalHistoryFromFirebase;'))
    .replace(/^\s*import\s*\{[^}]*\}\s*from\s*['"][^'"]+['"];?/gm,'');
  const w = forUrl('?quoteEntry=1');
  let callback, error, options;
  const ctx = vm.createContext({
    window:w, initializeApp:()=>({}),getFirestore:()=>({}),
    collection:(_db,name)=>name,
    onSnapshot:(name,...args)=>{if(name==='quotations')[options,callback,error]=args;},
    setTimeout(){}, console:{error(){},log(){}}
  });
  vm.runInContext(core,ctx);
  const start = html.indexOf('    function azpHistorySyncNotice(');
  const end = html.indexOf('    function renderHistory(',start);
  vm.runInContext(html.slice(start,end),ctx);
  const notice = () => vm.runInContext('azpHistorySyncNotice()',ctx);
  assert.match(notice(), /incomplete/);
  w.azpStartQuoteBackground('history');
  assert.equal(options.includeMetadataChanges,true);
  callback({docs:[],metadata:{fromCache:true,hasPendingWrites:false}});
  assert.match(notice(), /incomplete/);
  callback({docs:[],metadata:{fromCache:false,hasPendingWrites:true}});
  assert.match(notice(), /incomplete/);
  callback({docs:[],metadata:{fromCache:false,hasPendingWrites:false}});
  assert.equal(notice(),'');
  error(Error('offline'));
  assert.match(notice(), /Do not treat no matches/);
});
