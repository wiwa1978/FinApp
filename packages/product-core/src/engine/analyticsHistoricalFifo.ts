import type { BrokerType } from "@product/contracts";
import {
  round2,
  round3,
  type FeePartialRow,
  type FeePerInstrumentRow,
  type HistoricalFifoTxInput,
} from "./analyticsTypes";

interface StoredPartialFill {
  quantity: number;
  unitPriceEur: number;
  feeEur?: number;
  tobEur?: number;
  fxFeeEur?: number;
}

function parseStoredPartialFills(
  notes: string | null | undefined
): StoredPartialFill[] | null {
  if (!notes || !notes.includes("partialFills")) return null;
  try {
    const parsed = JSON.parse(notes) as { partialFills?: unknown };
    if (!Array.isArray(parsed?.partialFills) || parsed.partialFills.length <= 1) {
      return null;
    }
    const valid = parsed.partialFills.filter(
      (f): f is StoredPartialFill =>
        Boolean(f) &&
        typeof (f as StoredPartialFill).quantity === "number" &&
        typeof (f as StoredPartialFill).unitPriceEur === "number"
    );
    return valid.length > 1 ? valid : null;
  } catch {
    return null;
  }
}

/**
 * Computes all-time realized P&L (including pre-2026 sales), remaining
 * historical FIFO cost basis per ISIN, and FIFO-accurate fee rows per active
 * position and per sold event (including expandable partial fills / FIFO lots).
 * Never mixes Belgian 2025 snapshot basis.
 */
export function computeHistoricalFifoRealizedPnl(
  txs: HistoricalFifoTxInput[]
): {
  realizedPnlEur: number;
  openCostBasisByIsin: Map<string, number>;
  feePositionRows: FeePerInstrumentRow[];
} {
  const sorted = [...txs].sort((a, b) => a.date.localeCompare(b.date));
  const lotsByIsin = new Map<
    string,
    Array<{
      date: string;
      qty: number;
      price: number;
      feePerUnit: number;
      broker: BrokerType;
      name: string;
      ticker: string | null;
    }>
  >();
  let realizedPnlEur = 0;
  const soldRows: FeePerInstrumentRow[] = [];
  let sellIdx = 0;

  function consumeFifo(
    lots: Array<{
      date: string;
      qty: number;
      price: number;
      feePerUnit: number;
    }>,
    qtyToConsume: number
  ): {
    costSold: number;
    buyFeesConsumed: number;
    consumed: Array<{
      date: string;
      qty: number;
      price: number;
      cost: number;
      fees: number;
    }>;
  } {
    let rem = qtyToConsume;
    let costSold = 0;
    let buyFeesConsumed = 0;
    const consumed: Array<{
      date: string;
      qty: number;
      price: number;
      cost: number;
      fees: number;
    }> = [];
    while (rem > 1e-9 && lots.length > 0) {
      const lot = lots[0]!;
      const take = Math.min(rem, lot.qty);
      const cost = take * lot.price;
      const fees = take * lot.feePerUnit;
      costSold += cost;
      buyFeesConsumed += fees;
      consumed.push({
        date: lot.date,
        qty: take,
        price: lot.price,
        cost,
        fees,
      });
      lot.qty -= take;
      rem -= take;
      if (lot.qty <= 1e-9) lots.shift();
    }
    return { costSold, buyFeesConsumed, consumed };
  }

  for (const tx of sorted) {
    const share = tx.ownershipShare;
    if (share <= 0) continue;
    let lots = lotsByIsin.get(tx.isin);
    if (!lots) {
      lots = [];
      lotsByIsin.set(tx.isin, lots);
    }

    const txFees =
      ((tx.feeEur ?? 0) + (tx.tobEur ?? 0) + (tx.fxFeeEur ?? 0)) * share;
    const broker: BrokerType = tx.broker ?? "MANUAL";
    const name = tx.name ?? tx.isin;
    const ticker = tx.ticker ?? null;

    if (tx.type === "BUY" || tx.type === "TRANSFER_IN") {
      const qty = tx.quantity * share;
      lots.push({
        date: tx.date,
        qty,
        price: tx.unitPriceEur,
        feePerUnit: qty > 0 ? txFees / qty : 0,
        broker,
        name,
        ticker,
      });
    } else if (tx.type === "SPLIT" && tx.splitRatio && tx.splitRatio > 0) {
      for (const lot of lots) {
        lot.qty *= tx.splitRatio;
        lot.price /= tx.splitRatio;
        lot.feePerUnit /= tx.splitRatio;
      }
    } else if (tx.type === "SELL" || tx.type === "TRANSFER_OUT") {
      const storedFills =
        tx.type === "SELL" ? parseStoredPartialFills(tx.notes) : null;

      if (tx.type === "SELL" && storedFills) {
        let totalCostSold = 0;
        let totalBuyFees = 0;
        const partialRows: FeePartialRow[] = [];

        storedFills.forEach((fill, idx) => {
          const fillQty = fill.quantity * share;
          const fillFees =
            ((fill.feeEur ?? 0) + (fill.tobEur ?? 0) + (fill.fxFeeEur ?? 0)) *
            share;
          const { costSold, buyFeesConsumed } = consumeFifo(lots!, fillQty);
          totalCostSold += costSold;
          totalBuyFees += buyFeesConsumed;
          const investedEur = round2(costSold);
          const feesEur = round2(buyFeesConsumed + fillFees);
          partialRows.push({
            key: `fill-${idx + 1}`,
            date: tx.date,
            quantity: round2(fillQty),
            unitPriceEur: fill.unitPriceEur,
            investedEur,
            feesEur,
            feePct:
              investedEur > 0 ? round3((feesEur / investedEur) * 100) : 0,
          });
        });

        const proceeds = tx.quantity * share * tx.unitPriceEur;
        realizedPnlEur += proceeds - totalCostSold - txFees;
        const investedEur = round2(totalCostSold);
        const totalRowFees = round2(totalBuyFees + txFees);
        sellIdx += 1;
        soldRows.push({
          key: `${tx.isin}::${broker}::SOLD::${tx.id ?? `${tx.date}-${sellIdx}`}`,
          isin: tx.isin,
          name,
          ticker,
          broker,
          isActive: false,
          investedEur,
          feesEur: totalRowFees,
          feePct:
            investedEur > 0 ? round3((totalRowFees / investedEur) * 100) : 0,
          transactionCount: storedFills.length,
          partialsKind: "fills",
          partials: partialRows,
        });
      } else {
        const { costSold, buyFeesConsumed, consumed } = consumeFifo(
          lots,
          tx.quantity * share
        );
        if (tx.type === "SELL") {
          const proceeds = tx.quantity * share * tx.unitPriceEur;
          realizedPnlEur += proceeds - costSold - txFees;
          const investedEur = round2(costSold);
          const totalRowFees = round2(buyFeesConsumed + txFees);
          const totalQty = tx.quantity * share;
          const lotPartials: FeePartialRow[] | undefined =
            consumed.length > 1
              ? consumed.map((c, idx) => {
                  const lotInvested = round2(c.cost);
                  const allocSellFee =
                    totalQty > 0 ? (c.qty / totalQty) * txFees : 0;
                  const lotFees = round2(c.fees + allocSellFee);
                  return {
                    key: `lot-${idx + 1}`,
                    date: c.date,
                    quantity: round2(c.qty),
                    unitPriceEur: c.price,
                    investedEur: lotInvested,
                    feesEur: lotFees,
                    feePct:
                      lotInvested > 0
                        ? round3((lotFees / lotInvested) * 100)
                        : 0,
                  };
                })
              : undefined;
          sellIdx += 1;
          soldRows.push({
            key: `${tx.isin}::${broker}::SOLD::${tx.id ?? `${tx.date}-${sellIdx}`}`,
            isin: tx.isin,
            name,
            ticker,
            broker,
            isActive: false,
            investedEur,
            feesEur: totalRowFees,
            feePct:
              investedEur > 0 ? round3((totalRowFees / investedEur) * 100) : 0,
            transactionCount: 1,
            partialsKind: lotPartials ? "lots" : undefined,
            partials: lotPartials,
          });
        }
      }
    }
  }

  const openCostBasisByIsin = new Map<string, number>();
  const activeRows: FeePerInstrumentRow[] = [];

  for (const [isin, lots] of lotsByIsin.entries()) {
    const cost = lots.reduce((s, l) => s + l.qty * l.price, 0);
    if (cost > 1e-9) {
      openCostBasisByIsin.set(isin, cost);
      const openFees = round2(
        lots.reduce((s, l) => s + l.qty * l.feePerUnit, 0)
      );
      const investedEur = round2(cost);
      const first = lots[0]!;
      activeRows.push({
        key: `${isin}::${first.broker}::ACTIVE`,
        isin,
        name: first.name,
        ticker: first.ticker,
        broker: first.broker,
        isActive: true,
        investedEur,
        feesEur: openFees,
        feePct: investedEur > 0 ? round3((openFees / investedEur) * 100) : 0,
        transactionCount: lots.length,
      });
    }
  }

  const feePositionRows = [...activeRows, ...soldRows].sort((a, b) => {
    if (b.feesEur !== a.feesEur) return b.feesEur - a.feesEur;
    return b.investedEur - a.investedEur;
  });

  return {
    realizedPnlEur: round2(realizedPnlEur),
    openCostBasisByIsin,
    feePositionRows,
  };
}
