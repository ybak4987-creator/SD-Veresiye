const assert = require('node:assert/strict');

(async () => {
  const { allocateBalanceToPurchases } = await import('../supabase/functions/veresiye-portal-login/_shared/account-allocation.js');
  const purchases = [
    { id: 'old', createdAt: 100, creditAmount: 200 },
    { id: 'middle', createdAt: 200, creditAmount: 300 },
    { id: 'new', createdAt: 300, creditAmount: 400 },
  ];

  const partiallyOpen = allocateBalanceToPurchases(purchases, 450);
  assert.deepEqual(partiallyOpen.map(({ id, openAmount, paymentStatus }) => ({ id, openAmount, paymentStatus })), [
    { id: 'old', openAmount: 0, paymentStatus: 'paid' },
    { id: 'middle', openAmount: 50, paymentStatus: 'open' },
    { id: 'new', openAmount: 400, paymentStatus: 'open' },
  ]);

  for (const balance of [0, -12.35]) {
    const settled = allocateBalanceToPurchases(purchases, balance);
    assert.ok(settled.every((purchase) => purchase.openAmount === 0 && purchase.paymentStatus === 'paid'));
  }

  const allOpen = allocateBalanceToPurchases(purchases, 1200);
  assert.deepEqual(allOpen.map((purchase) => purchase.openAmount), [200, 300, 400]);
  assert.equal(1200 - allOpen.reduce((sum, purchase) => sum + purchase.openAmount, 0), 300);

  const fractional = allocateBalanceToPurchases(purchases, 10.55);
  assert.equal(fractional.reduce((sum, purchase) => sum + purchase.openAmount, 0), 10.55);
  assert.deepEqual(fractional.map((purchase) => purchase.id), ['old', 'middle', 'new']);

  const invalid = allocateBalanceToPurchases([
    { id: 'bad', createdAt: 1, creditAmount: Number.NaN },
    { id: 'ok', createdAt: 2, creditAmount: 10.1 },
  ], Number.NaN);
  assert.deepEqual(invalid.map((purchase) => purchase.openAmount), [0, 0]);

  console.log('PASS: FIFO allocation uses cent precision, preserves input order and never overstates a receipt balance.');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
