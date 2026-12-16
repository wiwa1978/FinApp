import type { BrokerType, TaxRegime, TransactionType } from "@product/contracts";

export interface TaxEngineTaxpayer {
  id: string;
  name: string;
}

export interface TaxEngineTaxProfile {
  taxpayerId: string;
  startYear: number;
  baseExemptionEur: number;
  indexationRate: number;
  initialCarryForwardEur: number;
}

export interface TaxEngineAccountOwnership {
  taxpayerId: string;
  ownershipShare: number;
}

export interface TaxEngineAccountRegimeOverride {
  taxYear: number;
  taxRegime: TaxRegime;
}

export interface TaxEngineAccount {
  id: string;
  name: string;
  broker: BrokerType;
  defaultTaxRegime: TaxRegime;
  ownerships: TaxEngineAccountOwnership[];
  regimeHistory: TaxEngineAccountRegimeOverride[];
}

export interface TaxEngineInstrument {
  isin: string;
  name: string;
  ticker?: string | null;
  snapshotPrice2025Eur: number | null;
  currentPriceEur?: number | null;
}

export interface TaxEngineTransaction {
  id: string;
  accountId: string;
  isin: string;
  type: TransactionType;
  date: string; // ISO "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm:ss"
  quantity: number;
  unitPriceEur: number;
  feeEur?: number;
  tobEur?: number;
  fxFeeEur?: number;
  taxWithheldEur?: number | null;
  splitRatio?: number | null;
  transferGroupId?: string | null;
}

export interface TaxEngineInput {
  taxpayers: TaxEngineTaxpayer[];
  taxProfiles: TaxEngineTaxProfile[];
  accounts: TaxEngineAccount[];
  instruments: TaxEngineInstrument[];
  transactions: TaxEngineTransaction[];
  /**
   * Optional calendar year up to which per-year summaries are guaranteed to be generated.
   * Defaults to max(2026, latest transaction year).
   */
  targetYear?: number;
  /**
   * Optional year used to evaluate unrealized gains under Circulaire 2026/C/74 rules
   * (e.g., 2026-2030 Historical Cost Exception vs 2031+ strict Snapshot Price).
   * Defaults to targetYear (or 2026).
   */
  asOfYear?: number;
}

export interface Pre2026Block {
  accountId: string;
  isin: string;
  quantity: number;
  weightedAvgOrigPriceEur: number;
  snapshotPrice2025Eur: number | null;
  effectiveSnapshotPriceEur: number;
  missingSnapshotPrice: boolean;
}

export interface OpenLot {
  id: string;
  accountId: string;
  isin: string;
  acquisitionDate: string;
  quantity: number;
  unitPriceEur: number;
}

export type CostBasisType =
  | "SNAPSHOT_2025"
  | "HISTORICAL_COST_EXCEPTION"
  | "FIFO_LOT";

export interface RealizedLotMatch {
  source: "PRE_2026_BLOCK" | "LOT_2026_PLUS";
  lotId: string | null;
  acquisitionDate: string;
  quantity: number;
  costBasisType: CostBasisType;
  basisUnitPriceEur: number;
  saleUnitPriceEur: number;
  realizedGainEur: number;
  missingSnapshotPrice: boolean;
}

export interface RealizedSaleEvent {
  transactionId: string;
  date: string;
  taxYear: number;
  accountId: string;
  isin: string;
  quantity: number;
  saleUnitPriceEur: number;
  proceedsEur: number;
  realizedGainEur: number;
  taxRegime: TaxRegime;
  taxWithheldEur: number;
  withholdingEstimated: boolean;
  lotMatches: RealizedLotMatch[];
}

export interface TaxpayerRealizedSale extends RealizedSaleEvent {
  taxpayerId: string;
  ownershipShare: number;
  attributedQuantity: number;
  attributedProceedsEur: number;
  attributedRealizedGainEur: number;
  attributedTaxWithheldEur: number;
}

export interface OpenHoldingPosition {
  accountId: string;
  isin: string;
  totalQuantity: number;
  pre2026Block: Pre2026Block | null;
  lots: OpenLot[];
  /**
   * True historical FIFO cost basis across all open shares (pre-2026 + 2026+).
   * Used exclusively for portfolio P&L views (Overzicht, Beleggingen, Analyse, Dividend yield-on-cost).
   * Belgian capital gains tax views MUST use pre2026Block (weighted average / 2025-12-31 snapshot) + 2026+ lots.
   */
  fifoCostBasisEur?: number;
  currentPriceEur: number | null;
  currentValueEur: number | null;
  unrealizedGainEur: number | null;
}

export function getHoldingPortfolioCostBasisEur(
  holding: Pick<OpenHoldingPosition, "fifoCostBasisEur" | "pre2026Block" | "lots">
): number {
  if (typeof holding.fifoCostBasisEur === "number") {
    return holding.fifoCostBasisEur;
  }
  const preCost = holding.pre2026Block
    ? holding.pre2026Block.quantity * holding.pre2026Block.weightedAvgOrigPriceEur
    : 0;
  const postCost = holding.lots.reduce(
    (sum, lot) => sum + lot.quantity * lot.unitPriceEur,
    0
  );
  return preCost + postCost;
}

export interface TaxpayerYearSummary {
  taxpayerId: string;
  taxYear: number;
  realizedGainsEur: number;
  realizedLossesEur: number;
  netRealizedGainEur: number;
  baseExemptionEur: number;
  carryForwardStartEur: number;
  totalExemptionEur: number;
  exemptionUsedEur: number;
  remainingExemptionEur: number;
  carryForwardUsedEur: number;
  carryForwardEndEur: number;
  taxableGainEur: number;
  taxDueEur: number;
  taxWithheldEur: number;
  netTaxPayableEur: number;
  sales: TaxpayerRealizedSale[];
}

export interface TaxpayerTaxSummary {
  taxpayerId: string;
  years: Record<number, TaxpayerYearSummary>;
}

export interface TaxEngineResult {
  openHoldings: OpenHoldingPosition[];
  realizedSales: RealizedSaleEvent[];
  taxpayerSummaries: Record<string, TaxpayerTaxSummary>;
  yearsComputed: number[];
}

export interface SimulatedSaleInput {
  accountId: string;
  isin: string;
  date: string;
  quantity: number;
  unitPriceEur: number;
  taxWithheldEur?: number | null;
}

export interface SimulationDelta {
  taxpayerId: string;
  taxYear: number;
  additionalRealizedGainEur: number;
  additionalTaxDueEur: number;
  additionalTaxWithheldEur: number;
  remainingExemptionBeforeEur: number;
  remainingExemptionAfterEur: number;
}

export interface SimulationResult {
  before: TaxEngineResult;
  after: TaxEngineResult;
  deltas: Record<string, SimulationDelta>;
}

const EPSILON = 1e-9;
const STANDARD_TAX_RATE = 0.1;
const CARRY_FORWARD_ANNUAL_CAP = 1000;
const CARRY_FORWARD_MAX_TOTAL = 5000;
const OPT_IN_TRANSITION_END_DATE = "2026-06-01";

/**
 * Builds a zero-activity TaxpayerYearSummary fallback for a given year,
 * honoring the Taxpayer's TaxProfile exemption & Carry-Forward parameters if provided.
 */
export function createEmptyTaxpayerYearSummary(
  taxpayerId: string,
  year: number,
  profile?: TaxEngineTaxProfile
): TaxpayerYearSummary {
  const startYear = profile?.startYear ?? 2026;
  const baseStart = profile?.baseExemptionEur ?? 10_000;
  const indexationRate = profile?.indexationRate ?? 0;
  const yearsElapsed = Math.max(0, year - startYear);
  const baseExemptionEur =
    baseStart * Math.pow(1 + indexationRate, yearsElapsed);
  const carryForwardStartEur = Math.min(
    CARRY_FORWARD_MAX_TOTAL,
    Math.max(0, profile?.initialCarryForwardEur ?? 0)
  );
  const totalExemptionEur = baseExemptionEur + carryForwardStartEur;
  const carryForwardEndEur = Math.min(
    CARRY_FORWARD_MAX_TOTAL,
    carryForwardStartEur + CARRY_FORWARD_ANNUAL_CAP
  );

  return {
    taxpayerId,
    taxYear: year,
    realizedGainsEur: 0,
    realizedLossesEur: 0,
    netRealizedGainEur: 0,
    baseExemptionEur,
    carryForwardStartEur,
    totalExemptionEur,
    exemptionUsedEur: 0,
    remainingExemptionEur: totalExemptionEur,
    carryForwardUsedEur: 0,
    carryForwardEndEur,
    taxableGainEur: 0,
    taxDueEur: 0,
    taxWithheldEur: 0,
    netTaxPayableEur: 0,
    sales: [],
  };
}

const SAME_DAY_PRIORITY: Record<TransactionType, number> = {
  SPLIT: 0,
  BUY: 1,
  TRANSFER_OUT: 2,
  TRANSFER_IN: 3,
  SELL: 4,
};

function parseYear(isoDate: string): number {
  const match = isoDate.match(/^(\d{4})/);
  if (!match) {
    throw new Error(`Invalid ISO date: ${isoDate}`);
  }
  return Number(match[1]);
}

function normalizeDateKey(isoDate: string): string {
  // Compare by YYYY-MM-DD for same-day priority, preserving full timestamp ordering if needed
  return isoDate.slice(0, 10);
}

function positionKey(accountId: string, isin: string): string {
  return `${accountId}::${isin}`;
}

export function resolveAccountTaxRegime(
  account: Pick<TaxEngineAccount, "defaultTaxRegime" | "regimeHistory">,
  taxYear: number
): TaxRegime {
  const override = account.regimeHistory.find((r) => r.taxYear === taxYear);
  return override ? override.taxRegime : account.defaultTaxRegime;
}

/**
 * Computes realized gain for a Pre-2026 Block slice under Belgian Circulaire 2026/C/74 (ADR 0002).
 */
export function evaluatePre2026BlockGain(params: {
  quantity: number;
  saleUnitPriceEur: number;
  weightedAvgOrigPriceEur: number;
  snapshotPrice2025Eur: number | null;
  saleYear: number;
}): {
  realizedGainEur: number;
  costBasisType: CostBasisType;
  basisUnitPriceEur: number;
  missingSnapshotPrice: boolean;
} {
  const {
    quantity,
    saleUnitPriceEur,
    weightedAvgOrigPriceEur,
    snapshotPrice2025Eur,
    saleYear,
  } = params;
  const missingSnapshotPrice = snapshotPrice2025Eur === null;
  const vSnap = snapshotPrice2025Eur ?? weightedAvgOrigPriceEur;
  const vOrig = weightedAvgOrigPriceEur;

  if (saleYear <= 2030) {
    if (saleUnitPriceEur < vSnap) {
      return {
        realizedGainEur: (saleUnitPriceEur - vSnap) * quantity,
        costBasisType: "SNAPSHOT_2025",
        basisUnitPriceEur: vSnap,
        missingSnapshotPrice,
      };
    }
    if (saleUnitPriceEur > vSnap && vOrig > vSnap) {
      return {
        realizedGainEur: Math.max(0, (saleUnitPriceEur - vOrig) * quantity),
        costBasisType: "HISTORICAL_COST_EXCEPTION",
        basisUnitPriceEur: vOrig,
        missingSnapshotPrice,
      };
    }
    return {
      realizedGainEur: (saleUnitPriceEur - vSnap) * quantity,
      costBasisType: "SNAPSHOT_2025",
      basisUnitPriceEur: vSnap,
      missingSnapshotPrice,
    };
  }

  // From 2031-01-01 onward, V_snap is strictly mandatory
  return {
    realizedGainEur: (saleUnitPriceEur - vSnap) * quantity,
    costBasisType: "SNAPSHOT_2025",
    basisUnitPriceEur: vSnap,
    missingSnapshotPrice,
  };
}

interface InternalPre2026Pool {
  accountId: string;
  isin: string;
  quantity: number;
  weightedAvgOrigPriceEur: number;
}

interface InternalPositionState {
  accountId: string;
  isin: string;
  pre2026Block: Pre2026Block | null;
  lots: OpenLot[];
}

interface TransferredPayload {
  pre2026Slice: {
    quantity: number;
    weightedAvgOrigPriceEur: number;
    snapshotPrice2025Eur: number | null;
    effectiveSnapshotPriceEur: number;
    missingSnapshotPrice: boolean;
  } | null;
  lotSlices: OpenLot[];
}

function computeFifoCostBasisByPosition(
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

export function calculateTaxSummary(input: TaxEngineInput): TaxEngineResult {
  const accountById = new Map(input.accounts.map((a) => [a.id, a]));
  const instrumentByIsin = new Map(input.instruments.map((i) => [i.isin, i]));
  const profileByTaxpayerId = new Map(
    input.taxProfiles.map((p) => [p.taxpayerId, p])
  );

  // Deterministic chronological sort
  const sortedTxs = input.transactions
    .map((tx, index) => ({ tx, index }))
    .sort((a, b) => {
      const dateA = normalizeDateKey(a.tx.date);
      const dateB = normalizeDateKey(b.tx.date);
      if (dateA !== dateB) {
        return dateA < dateB ? -1 : 1;
      }
      const prioDiff =
        SAME_DAY_PRIORITY[a.tx.type] - SAME_DAY_PRIORITY[b.tx.type];
      if (prioDiff !== 0) {
        return prioDiff;
      }
      if (a.tx.date !== b.tx.date) {
        return a.tx.date < b.tx.date ? -1 : 1;
      }
      return a.index - b.index;
    })
    .map((item) => item.tx);

  const pre2026Txs: TaxEngineTransaction[] = [];
  const post2025Txs: TaxEngineTransaction[] = [];
  let maxTxYear = 2026;

  for (const tx of sortedTxs) {
    const yr = parseYear(tx.date);
    if (yr > maxTxYear) {
      maxTxYear = yr;
    }
    if (yr < 2026) {
      pre2026Txs.push(tx);
    } else {
      post2025Txs.push(tx);
    }
  }

  // Stage 1: Replay pre-2026 transactions through 2025-12-31 into weighted-average pools
  const prePools = new Map<string, InternalPre2026Pool>();
  const pendingPreTransfers = new Map<
    string,
    { quantity: number; weightedAvgOrigPriceEur: number }
  >();

  function getOrCreatePrePool(
    accountId: string,
    isin: string
  ): InternalPre2026Pool {
    const key = positionKey(accountId, isin);
    let pool = prePools.get(key);
    if (!pool) {
      pool = {
        accountId,
        isin,
        quantity: 0,
        weightedAvgOrigPriceEur: 0,
      };
      prePools.set(key, pool);
    }
    return pool;
  }

  for (const tx of pre2026Txs) {
    const pool = getOrCreatePrePool(tx.accountId, tx.isin);

    if (tx.type === "BUY") {
      const nextQty = pool.quantity + tx.quantity;
      if (nextQty > EPSILON) {
        pool.weightedAvgOrigPriceEur =
          (pool.quantity * pool.weightedAvgOrigPriceEur +
            tx.quantity * tx.unitPriceEur) /
          nextQty;
        pool.quantity = nextQty;
      }
    } else if (tx.type === "SELL") {
      pool.quantity = Math.max(0, pool.quantity - tx.quantity);
      if (pool.quantity <= EPSILON) {
        pool.quantity = 0;
      }
    } else if (tx.type === "SPLIT") {
      const ratio = tx.splitRatio ?? 1;
      if (ratio > 0 && pool.quantity > EPSILON) {
        pool.quantity *= ratio;
        pool.weightedAvgOrigPriceEur /= ratio;
      }
    } else if (tx.type === "TRANSFER_OUT") {
      const movedQty = Math.min(pool.quantity, tx.quantity);
      const movedAvg = pool.weightedAvgOrigPriceEur;
      pool.quantity = Math.max(0, pool.quantity - movedQty);
      if (pool.quantity <= EPSILON) {
        pool.quantity = 0;
      }
      if (tx.transferGroupId && movedQty > EPSILON) {
        const tKey = `${tx.transferGroupId}::${tx.isin}`;
        pendingPreTransfers.set(tKey, {
          quantity: movedQty,
          weightedAvgOrigPriceEur: movedAvg,
        });
      }
    } else if (tx.type === "TRANSFER_IN") {
      const tKey = tx.transferGroupId
        ? `${tx.transferGroupId}::${tx.isin}`
        : null;
      const incoming = tKey ? pendingPreTransfers.get(tKey) : undefined;
      const addQty = incoming ? incoming.quantity : tx.quantity;
      const addAvg = incoming ? incoming.weightedAvgOrigPriceEur : tx.unitPriceEur;
      if (tKey && incoming) {
        pendingPreTransfers.delete(tKey);
      }
      const nextQty = pool.quantity + addQty;
      if (nextQty > EPSILON) {
        pool.weightedAvgOrigPriceEur =
          (pool.quantity * pool.weightedAvgOrigPriceEur + addQty * addAvg) /
          nextQty;
        pool.quantity = nextQty;
      }
    }
  }

  // Convert remaining pre-2026 pools at 2025-12-31 23:59 into Pre-2026 Blocks
  const positions = new Map<string, InternalPositionState>();

  function getOrCreatePosition(
    accountId: string,
    isin: string
  ): InternalPositionState {
    const key = positionKey(accountId, isin);
    let pos = positions.get(key);
    if (!pos) {
      pos = {
        accountId,
        isin,
        pre2026Block: null,
        lots: [],
      };
      positions.set(key, pos);
    }
    return pos;
  }

  for (const pool of prePools.values()) {
    if (pool.quantity <= EPSILON) {
      continue;
    }
    const inst = instrumentByIsin.get(pool.isin);
    const snap = inst?.snapshotPrice2025Eur ?? null;
    const pos = getOrCreatePosition(pool.accountId, pool.isin);
    pos.pre2026Block = {
      accountId: pool.accountId,
      isin: pool.isin,
      quantity: pool.quantity,
      weightedAvgOrigPriceEur: pool.weightedAvgOrigPriceEur,
      snapshotPrice2025Eur: snap,
      effectiveSnapshotPriceEur: snap ?? pool.weightedAvgOrigPriceEur,
      missingSnapshotPrice: snap === null,
    };
  }

  // Stage 2: Replay 2026+ transactions
  const realizedSales: RealizedSaleEvent[] = [];
  const pendingPostTransfers = new Map<string, TransferredPayload>();

  for (const tx of post2025Txs) {
    const pos = getOrCreatePosition(tx.accountId, tx.isin);
    const txYear = parseYear(tx.date);

    if (tx.type === "BUY") {
      pos.lots.push({
        id: tx.id,
        accountId: tx.accountId,
        isin: tx.isin,
        acquisitionDate: tx.date,
        quantity: tx.quantity,
        unitPriceEur: tx.unitPriceEur,
      });
    } else if (tx.type === "SPLIT") {
      const ratio = tx.splitRatio ?? 1;
      if (ratio > 0) {
        if (pos.pre2026Block && pos.pre2026Block.quantity > EPSILON) {
          pos.pre2026Block.quantity *= ratio;
          pos.pre2026Block.weightedAvgOrigPriceEur /= ratio;
          if (pos.pre2026Block.snapshotPrice2025Eur !== null) {
            pos.pre2026Block.snapshotPrice2025Eur /= ratio;
          }
          pos.pre2026Block.effectiveSnapshotPriceEur /= ratio;
        }
        for (const lot of pos.lots) {
          lot.quantity *= ratio;
          lot.unitPriceEur /= ratio;
        }
      }
    } else if (tx.type === "TRANSFER_OUT") {
      let remaining = tx.quantity;
      let pre2026Slice: TransferredPayload["pre2026Slice"] = null;
      const lotSlices: OpenLot[] = [];

      if (
        remaining > EPSILON &&
        pos.pre2026Block &&
        pos.pre2026Block.quantity > EPSILON
      ) {
        const take = Math.min(remaining, pos.pre2026Block.quantity);
        pre2026Slice = {
          quantity: take,
          weightedAvgOrigPriceEur: pos.pre2026Block.weightedAvgOrigPriceEur,
          snapshotPrice2025Eur: pos.pre2026Block.snapshotPrice2025Eur,
          effectiveSnapshotPriceEur: pos.pre2026Block.effectiveSnapshotPriceEur,
          missingSnapshotPrice: pos.pre2026Block.missingSnapshotPrice,
        };
        pos.pre2026Block.quantity -= take;
        if (pos.pre2026Block.quantity <= EPSILON) {
          pos.pre2026Block = null;
        }
        remaining -= take;
      }

      while (remaining > EPSILON && pos.lots.length > 0) {
        const lot = pos.lots[0];
        if (!lot) break;
        const take = Math.min(remaining, lot.quantity);
        lotSlices.push({
          ...lot,
          quantity: take,
        });
        lot.quantity -= take;
        if (lot.quantity <= EPSILON) {
          pos.lots.shift();
        }
        remaining -= take;
      }

      if (tx.transferGroupId) {
        const tKey = `${tx.transferGroupId}::${tx.isin}`;
        pendingPostTransfers.set(tKey, { pre2026Slice, lotSlices });
      }
    } else if (tx.type === "TRANSFER_IN") {
      const tKey = tx.transferGroupId
        ? `${tx.transferGroupId}::${tx.isin}`
        : null;
      const payload = tKey ? pendingPostTransfers.get(tKey) : undefined;

      if (payload && tKey) {
        pendingPostTransfers.delete(tKey);

        if (payload.pre2026Slice && payload.pre2026Slice.quantity > EPSILON) {
          const slice = payload.pre2026Slice;
          if (!pos.pre2026Block) {
            pos.pre2026Block = {
              accountId: tx.accountId,
              isin: tx.isin,
              quantity: slice.quantity,
              weightedAvgOrigPriceEur: slice.weightedAvgOrigPriceEur,
              snapshotPrice2025Eur: slice.snapshotPrice2025Eur,
              effectiveSnapshotPriceEur: slice.effectiveSnapshotPriceEur,
              missingSnapshotPrice: slice.missingSnapshotPrice,
            };
          } else {
            const nextQty = pos.pre2026Block.quantity + slice.quantity;
            pos.pre2026Block.weightedAvgOrigPriceEur =
              (pos.pre2026Block.quantity *
                pos.pre2026Block.weightedAvgOrigPriceEur +
                slice.quantity * slice.weightedAvgOrigPriceEur) /
              nextQty;
            pos.pre2026Block.quantity = nextQty;
          }
        }

        for (const movedLot of payload.lotSlices) {
          pos.lots.push({
            ...movedLot,
            accountId: tx.accountId,
          });
        }
        // Keep FIFO queue ordered by original acquisitionDate ascending
        pos.lots.sort((a, b) =>
          a.acquisitionDate < b.acquisitionDate
            ? -1
            : a.acquisitionDate > b.acquisitionDate
              ? 1
              : 0
        );
      } else {
        // Standalone TRANSFER_IN (gift, inheritance, or external untracked account)
        pos.lots.push({
          id: tx.id,
          accountId: tx.accountId,
          isin: tx.isin,
          acquisitionDate: tx.date,
          quantity: tx.quantity,
          unitPriceEur: tx.unitPriceEur,
        });
        pos.lots.sort((a, b) =>
          a.acquisitionDate < b.acquisitionDate
            ? -1
            : a.acquisitionDate > b.acquisitionDate
              ? 1
              : 0
        );
      }
    } else if (tx.type === "SELL") {
      let remaining = tx.quantity;
      const lotMatches: RealizedLotMatch[] = [];

      // 1. Consume Pre-2026 Block first
      if (
        remaining > EPSILON &&
        pos.pre2026Block &&
        pos.pre2026Block.quantity > EPSILON
      ) {
        const take = Math.min(remaining, pos.pre2026Block.quantity);
        const evalResult = evaluatePre2026BlockGain({
          quantity: take,
          saleUnitPriceEur: tx.unitPriceEur,
          weightedAvgOrigPriceEur: pos.pre2026Block.weightedAvgOrigPriceEur,
          snapshotPrice2025Eur: pos.pre2026Block.snapshotPrice2025Eur,
          saleYear: txYear,
        });

        lotMatches.push({
          source: "PRE_2026_BLOCK",
          lotId: null,
          acquisitionDate: "2025-12-31",
          quantity: take,
          costBasisType: evalResult.costBasisType,
          basisUnitPriceEur: evalResult.basisUnitPriceEur,
          saleUnitPriceEur: tx.unitPriceEur,
          realizedGainEur: evalResult.realizedGainEur,
          missingSnapshotPrice: evalResult.missingSnapshotPrice,
        });

        pos.pre2026Block.quantity -= take;
        if (pos.pre2026Block.quantity <= EPSILON) {
          pos.pre2026Block = null;
        }
        remaining -= take;
      }

      // 2. Consume 2026+ Lots strictly FIFO
      while (remaining > EPSILON && pos.lots.length > 0) {
        const lot = pos.lots[0];
        if (!lot) break;
        const take = Math.min(remaining, lot.quantity);
        const gain = (tx.unitPriceEur - lot.unitPriceEur) * take;

        lotMatches.push({
          source: "LOT_2026_PLUS",
          lotId: lot.id,
          acquisitionDate: lot.acquisitionDate,
          quantity: take,
          costBasisType: "FIFO_LOT",
          basisUnitPriceEur: lot.unitPriceEur,
          saleUnitPriceEur: tx.unitPriceEur,
          realizedGainEur: gain,
          missingSnapshotPrice: false,
        });

        lot.quantity -= take;
        if (lot.quantity <= EPSILON) {
          pos.lots.shift();
        }
        remaining -= take;
      }

      const realizedGainEur = lotMatches.reduce(
        (sum, m) => sum + m.realizedGainEur,
        0
      );
      const account = accountById.get(tx.accountId);
      const taxRegime: TaxRegime = account
        ? resolveAccountTaxRegime(account, txYear)
        : "FOREIGN";

      let taxWithheldEur = 0;
      let withholdingEstimated = false;

      if (tx.taxWithheldEur !== null && tx.taxWithheldEur !== undefined) {
        taxWithheldEur = tx.taxWithheldEur;
        withholdingEstimated = false;
      } else if (taxRegime === "OPT_IN") {
        withholdingEstimated = true;
        const saleDateKey = normalizeDateKey(tx.date);
        if (saleDateKey >= OPT_IN_TRANSITION_END_DATE && realizedGainEur > 0) {
          taxWithheldEur = realizedGainEur * STANDARD_TAX_RATE;
        } else {
          taxWithheldEur = 0;
        }
      }

      realizedSales.push({
        transactionId: tx.id,
        date: tx.date,
        taxYear: txYear,
        accountId: tx.accountId,
        isin: tx.isin,
        quantity: tx.quantity,
        saleUnitPriceEur: tx.unitPriceEur,
        proceedsEur: tx.quantity * tx.unitPriceEur,
        realizedGainEur,
        taxRegime,
        taxWithheldEur,
        withholdingEstimated,
        lotMatches,
      });
    }
  }

  // Determine year range
  const minStartYear = input.taxProfiles.reduce(
    (min, p) => Math.min(min, p.startYear),
    2026
  );
  const endYear = Math.max(2026, maxTxYear, input.targetYear ?? 2026);
  const yearsComputed: number[] = [];
  for (let y = minStartYear; y <= endYear; y++) {
    yearsComputed.push(y);
  }

  const asOfYear = input.asOfYear ?? input.targetYear ?? endYear;
  const fifoCostByPosition = computeFifoCostBasisByPosition(sortedTxs);

  // Build Open Holdings with unrealized gain evaluation
  const openHoldings: OpenHoldingPosition[] = [];
  for (const pos of positions.values()) {
    const preQty = pos.pre2026Block?.quantity ?? 0;
    const lotsQty = pos.lots.reduce((sum, l) => sum + l.quantity, 0);
    const totalQuantity = preQty + lotsQty;
    if (totalQuantity <= EPSILON) {
      continue;
    }

    const inst = instrumentByIsin.get(pos.isin);
    const currentPriceEur = inst?.currentPriceEur ?? null;
    let currentValueEur: number | null = null;
    let unrealizedGainEur: number | null = null;

    if (currentPriceEur !== null) {
      currentValueEur = totalQuantity * currentPriceEur;
      let gainSum = 0;
      if (pos.pre2026Block && pos.pre2026Block.quantity > EPSILON) {
        gainSum += evaluatePre2026BlockGain({
          quantity: pos.pre2026Block.quantity,
          saleUnitPriceEur: currentPriceEur,
          weightedAvgOrigPriceEur: pos.pre2026Block.weightedAvgOrigPriceEur,
          snapshotPrice2025Eur: pos.pre2026Block.snapshotPrice2025Eur,
          saleYear: asOfYear,
        }).realizedGainEur;
      }
      for (const lot of pos.lots) {
        gainSum += (currentPriceEur - lot.unitPriceEur) * lot.quantity;
      }
      unrealizedGainEur = gainSum;
    }

    openHoldings.push({
      accountId: pos.accountId,
      isin: pos.isin,
      totalQuantity,
      pre2026Block: pos.pre2026Block ? { ...pos.pre2026Block } : null,
      lots: pos.lots.map((l) => ({ ...l })),
      fifoCostBasisEur:
        fifoCostByPosition.get(positionKey(pos.accountId, pos.isin)) ?? 0,
      currentPriceEur,
      currentValueEur,
      unrealizedGainEur,
    });
  }

  // Stage 3: Attribute realized sales to Taxpayers via Ownership Shares & compute annual summaries
  const taxpayerSummaries: Record<string, TaxpayerTaxSummary> = {};

  for (const tp of input.taxpayers) {
    const profile: TaxEngineTaxProfile = profileByTaxpayerId.get(tp.id) ?? {
      taxpayerId: tp.id,
      startYear: 2026,
      baseExemptionEur: 10000,
      indexationRate: 0,
      initialCarryForwardEur: 0,
    };

    const salesByYear = new Map<number, TaxpayerRealizedSale[]>();
    for (const sale of realizedSales) {
      const account = accountById.get(sale.accountId);
      const ownership = account?.ownerships.find((o) => o.taxpayerId === tp.id);
      if (!ownership || ownership.ownershipShare <= 0) {
        continue;
      }
      const share = ownership.ownershipShare;
      const attributedSale: TaxpayerRealizedSale = {
        ...sale,
        taxpayerId: tp.id,
        ownershipShare: share,
        attributedQuantity: sale.quantity * share,
        attributedProceedsEur: sale.proceedsEur * share,
        attributedRealizedGainEur: sale.realizedGainEur * share,
        attributedTaxWithheldEur: sale.taxWithheldEur * share,
      };
      const list = salesByYear.get(sale.taxYear) ?? [];
      list.push(attributedSale);
      salesByYear.set(sale.taxYear, list);
    }

    const years: Record<number, TaxpayerYearSummary> = {};
    let carryForward = Math.min(
      CARRY_FORWARD_MAX_TOTAL,
      Math.max(0, profile.initialCarryForwardEur)
    );

    for (let y = profile.startYear; y <= endYear; y++) {
      const yearSales = salesByYear.get(y) ?? [];
      let realizedGainsEur = 0;
      let realizedLossesEur = 0;
      let taxWithheldEur = 0;

      for (const s of yearSales) {
        taxWithheldEur += s.attributedTaxWithheldEur;
        for (const match of s.lotMatches) {
          const attributedMatchGain = match.realizedGainEur * s.ownershipShare;
          if (attributedMatchGain >= 0) {
            realizedGainsEur += attributedMatchGain;
          } else {
            realizedLossesEur += Math.abs(attributedMatchGain);
          }
        }
      }

      const netRealizedGainEur = realizedGainsEur - realizedLossesEur;
      const baseExemptionEur =
        profile.baseExemptionEur *
        Math.pow(1 + profile.indexationRate, y - profile.startYear);
      const carryForwardStartEur = carryForward;
      const totalExemptionEur = baseExemptionEur + carryForwardStartEur;

      const positiveNetGain = Math.max(0, netRealizedGainEur);
      const exemptionUsedEur = Math.min(totalExemptionEur, positiveNetGain);
      const remainingExemptionEur = Math.max(
        0,
        totalExemptionEur - positiveNetGain
      );
      const carryForwardUsedEur = Math.min(
        carryForwardStartEur,
        Math.max(0, positiveNetGain - baseExemptionEur)
      );
      const unusedFirstThousand = Math.max(
        0,
        CARRY_FORWARD_ANNUAL_CAP - positiveNetGain
      );
      const carryForwardEndEur = Math.min(
        CARRY_FORWARD_MAX_TOTAL,
        carryForwardStartEur - carryForwardUsedEur + unusedFirstThousand
      );

      const taxableGainEur = Math.max(0, netRealizedGainEur - totalExemptionEur);
      const taxDueEur = taxableGainEur * STANDARD_TAX_RATE;
      const netTaxPayableEur = taxDueEur - taxWithheldEur;

      years[y] = {
        taxpayerId: tp.id,
        taxYear: y,
        realizedGainsEur,
        realizedLossesEur,
        netRealizedGainEur,
        baseExemptionEur,
        carryForwardStartEur,
        totalExemptionEur,
        exemptionUsedEur,
        remainingExemptionEur,
        carryForwardUsedEur,
        carryForwardEndEur,
        taxableGainEur,
        taxDueEur,
        taxWithheldEur,
        netTaxPayableEur,
        sales: yearSales,
      };

      carryForward = carryForwardEndEur;
    }

    taxpayerSummaries[tp.id] = {
      taxpayerId: tp.id,
      years,
    };
  }

  return {
    openHoldings,
    realizedSales,
    taxpayerSummaries,
    yearsComputed,
  };
}

/**
 * Non-destructive "What-If" sale simulation helper.
 * Appends virtual SELL transactions and returns before/after TaxEngineResults and per-taxpayer deltas.
 */
export function simulateSales(
  input: TaxEngineInput,
  simulatedSales: SimulatedSaleInput[]
): SimulationResult {
  const virtualTxs: TaxEngineTransaction[] = simulatedSales.map((s, idx) => ({
    id: `sim-sell-${idx}-${s.accountId}-${s.isin}`,
    accountId: s.accountId,
    isin: s.isin,
    type: "SELL",
    date: s.date,
    quantity: s.quantity,
    unitPriceEur: s.unitPriceEur,
    taxWithheldEur: s.taxWithheldEur ?? null,
  }));

  const maxSimYear = simulatedSales.reduce(
    (max, s) => Math.max(max, parseYear(s.date)),
    input.targetYear ?? 2026
  );
  const targetYear = Math.max(input.targetYear ?? 2026, maxSimYear);

  const before = calculateTaxSummary({
    ...input,
    targetYear,
  });

  const after = calculateTaxSummary({
    ...input,
    transactions: [...input.transactions, ...virtualTxs],
    targetYear,
  });

  const deltas: Record<string, SimulationDelta> = {};
  for (const tp of input.taxpayers) {
    const beforeYear = before.taxpayerSummaries[tp.id]?.years[targetYear];
    const afterYear = after.taxpayerSummaries[tp.id]?.years[targetYear];
    if (beforeYear && afterYear) {
      deltas[tp.id] = {
        taxpayerId: tp.id,
        taxYear: targetYear,
        additionalRealizedGainEur:
          afterYear.netRealizedGainEur - beforeYear.netRealizedGainEur,
        additionalTaxDueEur: afterYear.taxDueEur - beforeYear.taxDueEur,
        additionalTaxWithheldEur:
          afterYear.taxWithheldEur - beforeYear.taxWithheldEur,
        remainingExemptionBeforeEur: beforeYear.remainingExemptionEur,
        remainingExemptionAfterEur: afterYear.remainingExemptionEur,
      };
    }
  }

  return { before, after, deltas };
}
