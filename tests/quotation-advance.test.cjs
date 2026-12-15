const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

for (const page of ['quotation-test-4.html', 'ai-quotations.html', 'ai.quotations.html']) {
  test(page + ' defaults to 10% of the final total and preserves edits until the total changes', () => {
    const html = fs.readFileSync(path.resolve(__dirname, '..', page), 'utf8');
    const field = html.match(/<input[^>]*id="booking_advance"[^>]*>/)[0];
    assert.doesNotMatch(field, /\s(?:value=|readonly|disabled)/);
    const fields = {};
    function getElementById(id) {
      return fields[id] ??= { value: '', dataset: {}, classList: { add() {} } };
    }
    const code = (a, b) => html.slice(html.indexOf(a), html.indexOf(b, html.indexOf(a)));
    const ctx = vm.createContext({
      document: { getElementById }, quotationRevisionContext: null,
      getItems: () => [], generateQuotationNumber: () => 'TEST',
      clearQuotationRevision() {}, setDefaultDates() {}
    });
    vm.runInContext(code('function calculateBaseAmount(', '// Update price preview') +
      code('function getEffectiveBaseAmount(', 'function instalmentTerms(') +
      code('function resetForm()', '// View navigation'), ctx);
    const advance = getElementById('booking_advance');
    const set = (id, value) => { getElementById(id).value = String(value); };
    const read = () => ctx.getFormData();
    assert.equal(read().booking_advance, 0);
    assert.equal(advance.value, '');
    set('manual_amount', 8500);
    assert.equal(read().booking_advance, 850);
    assert.equal(read().balance_amount, 7650);
    set('booking_advance', 1200);
    set('vehicle_type', 'Mini');
    assert.equal(read().booking_advance, 1200);
    assert.equal(read().balance_amount, 7300);
    set('manual_amount', 20000);
    assert.equal(read().booking_advance, 2000);
    set('electrification_required', 'yes');
    set('electrification_amount', 2000);
    set('transit_insurance', 1000);
    set('gst_percentage', 18);
    assert.equal(read().total_amount, 27140);
    assert.equal(read().booking_advance, 2714);
    set('booking_advance', 1800);
    if (page === 'quotation-test-4.html') {
      ctx.quotationRevisionContext = { isRevision: true };
      set('manual_amount', 22500);
      assert.equal(read().booking_advance, 1800);
      ctx.quotationRevisionContext = null;
    }
    getElementById('quotation-form').reset = () => { advance.value = ''; };
    ctx.resetForm();
    set('manual_amount', 20000);
    set('transit_insurance', 1000);
    assert.equal(read().booking_advance, 2714);
    set('electrification_required', 'no');
    set('transit_insurance', 0);
    set('gst_percentage', 0);
    set('distance_km', 100.1);
    set('manual_amount', '');
    assert.equal(read().booking_advance, 1240.34);
    assert.equal(ctx.syncBookingAdvance({ baseAmount: 999.95, totalAmount: 999.95 }), 100);
  });
}
