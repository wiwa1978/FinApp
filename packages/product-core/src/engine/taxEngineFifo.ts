import {
  positionKey,
  type TaxEngineTransaction,
} from "./taxEngineTypes";

const EPSILON = 1e-9;

/**
 * Computes true historical FIFO cost basis per (accountId, isin) across all open shares.
 */
export function computeFifoCostBasisByPosition(
  sortedTxs: TaxEngineTransaction[]
): Map<string, number> {
  type FifoLot = { quantity: number; unitPriceEur: number };
  const queues = new Map<string, FifoLot[]>();
  const pendingTransfers = new Map<string, FifoLot[]>();

  function getQueue(accountId: string, isin: string): FifoLot[] {
    const key = positionKey(accountId, isin);
    let q = queues.get(key);
    if (!q) {
      q = [];
      queues.set(key, q);
    }
    return q;
  }

  for (const tx of sortedTxs) {
    const q = getQueue(tx.accountId, tx.isin);

    if (tx.type === "BUY") {
      if (tx.quantity > EPSILON) {
        q.push({ quantity: tx.quantity, unitPriceEur: tx.unitPriceEur });
      }
    } else if (tx.type === "SELL") {
      let remaining = tx.quantity;
      while (remaining > EPSILON && q.length > 0) {
        const front = q[0]!;
        if (front.quantity <= remaining + EPSILON) {
          remaining -= front.quantity;
          q.shift();
        } else {
          front.quantity -= remaining;
          remaining = 0;
        }
      }
    } else if (tx.type === "SPLIT") {
      const ratio = tx.splitRatio ?? 1;
      if (ratio > 0) {
        for (const lot of q) {
          lot.quantity *= ratio;
          lot.unitPriceEur /= ratio;
        }
      }
    } else if (tx.type === "TRANSFER_OUT") {
      let remaining = tx.quantity;
      const moved: FifoLot[] = [];
      while (remaining > EPSILON && q.length > 0) {
        const front = q[0]!;
        if (front.quantity <= remaining + EPSILON) {
          moved.push({ quantity: front.quantity, unitPriceEur: front.unitPriceEur });
          remaining -= front.quantity;
          q.shift();
        } else {
          moved.push({ quantity: remaining, unitPriceEur: front.unitPriceEur });
          front.quantity -= remaining;
          remaining = 0;
        }
      }
      if (tx.transferGroupId && moved.length > 0) {
        pendingTransfers.set(`${tx.transferGroupId}::${tx.isin}`, moved);
      }
    } else if (tx.type === "TRANSFER_IN") {
      const tKey = tx.transferGroupId
        ? `${tx.transferGroupId}::${tx.isin}`
        : null;
      const incoming = tKey ? pendingTransfers.get(tKey) : undefined;
      if (tKey && incoming) {
        pendingTransfers.delete(tKey);
        for (const lot of incoming) {
          q.push({ quantity: lot.quantity, unitPriceEur: lot.unitPriceEur });
        }
      } else if (tx.quantity > EPSILON) {
        q.push({ quantity: tx.quantity, unitPriceEur: tx.unitPriceEur });
      }
    }
  }

  const costByPosition = new Map<string, number>();
  for (const [key, q] of queues.entries()) {
    const cost = q.reduce((sum, lot) => sum + lot.quantity * lot.unitPriceEur, 0);
    costByPosition.set(key, cost);
  }
  return costByPosition;
}
