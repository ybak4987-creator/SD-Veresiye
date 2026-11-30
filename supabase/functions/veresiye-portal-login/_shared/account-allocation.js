/**
 * ProPOS provides one aggregate current customer balance, not a receipt-level
 * payment allocation. The portal therefore applies FIFO: oldest credit debt is
 * considered settled first and remaining debt stays on the newest purchases.
 *
 * All allocation arithmetic uses integer kuruş. Result order is preserved.
 */
function toKurus(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 0;
  return Math.round(number * 100);
}

export function allocateBalanceToPurchases(transactions, currentBalance) {
  let remainingKurus = toKurus(currentBalance);
  const allocations = new Map();

  const newestFirst = transactions
    .map((transaction, index) => ({ transaction, index }))
    .sort((left, right) => {
      const dateDifference = Number(right.transaction.createdAt || 0) - Number(left.transaction.createdAt || 0);
      return dateDifference || left.index - right.index;
    });

  for (const { transaction } of newestFirst) {
    const creditKurus = toKurus(transaction.creditAmount);
    const openKurus = Math.min(creditKurus, remainingKurus);
    allocations.set(transaction.id, {
      openAmount: openKurus / 100,
      paymentStatus: openKurus > 0 ? 'open' : 'paid',
    });
    remainingKurus -= openKurus;
  }

  return transactions.map((transaction) => ({
    ...transaction,
    ...(allocations.get(transaction.id) || { openAmount: 0, paymentStatus: 'paid' }),
  }));
}
