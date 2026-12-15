// All monetary calculations are in integer paise. The booking advance is
// counted toward the loading target once the bank credit is confirmed.
export function requirePlan(value) {
  if (value !== '90_10' && value !== '100') throw Error('Select a payment plan.');
  return value;
}

export function loadingTarget({total, paymentPlan = '90_10'}) {
  return requirePlan(paymentPlan) === '100' ? total : Math.floor((9 * total + 5) / 10);
}

export function paymentTerms(q, money) {
  const total = Math.round(q.total_amount * 100);
  const advance = Math.round(q.booking_advance * 100);
  const target = loadingTarget({total, paymentPlan: q.paymentPlan});
  const booking = 'Booking advance: ' + money(advance / 100) + '. ';
  const loading = 'At loading, pay ' + money((target - advance) / 100);
  const qr = ' Use the same QR after each payment is confirmed.';
  if (q.paymentPlan === '100') return [
    booking + loading + ' to reach 100%.',
    'No balance is due at unloading.' + qr
  ];
  const balance = (q.paymentPlan === undefined ? 'Final balance: ' : 'At unloading (10%): ');
  return [
    booking + (target > advance ? loading + ' to reach 90%.' : 'This covers 90%.'),
    balance + money((total - target) / 100) + '.' + qr
  ];
}
