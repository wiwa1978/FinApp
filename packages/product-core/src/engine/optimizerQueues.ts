import type { BrokerFeeSchedule, BrokerType } from "@product/contracts";
import {
  evaluatePre2026BlockGain,
  type CostBasisType,
  type TaxpayerYearSummary,
} from "../engine/taxEngine";
import {
  type OptimizerAction,
  type OptimizerContext,
  type OptimizerSummary,
} from "./optimizerTypes";

const EPSILON = 1e-9;
const STANDARD_TAX_RATE = 0.1;

export interface InternalLotSlice {
  accountId: string;
  accountName: string;
  broker: BrokerType;
  feeSchedule: BrokerFeeSchedule;
  ownershipShare: number;
  isin: string;
  instrumentName: string;
  ticker: string | null;
  currency: string;
  tobRate: number;
  tobCapEur: number;
  currentPriceEur: number;
  source: "PRE_2026_BLOCK" | "LOT_2026_PLUS";
  lotId: string | null;
  costBasisType: CostBasisType;
  basisUnitPriceEur: number;
  availableQuantity: number;
  remainingQuantity: number;
  /** Account-level realized gain per 1 unit sold at currentPriceEur. */
  unitGainEur: number;
}

export interface InternalPositionQueue {
  key: string;
  lotSlices: InternalLotSlice[];
}

export function buildPositionQueues(context: OptimizerContext): {
  queues: InternalPositionQueue[];
  missingPriceIsins: string[];
} {
  const accountById = new Map(context.accounts.map((a) => [a.id, a]));
  const instrumentByIsin = new Map(context.instruments.map((i) => [i.isin, i]));
  const missingPriceSet = new Set<string>();
  const queues: InternalPositionQueue[] = [];

  for (const holding of context.openHoldings) {
    const account = accountById.get(holding.accountId);
    if (!account) continue;

    const ownership = account.ownerships.find(
      (o) => o.taxpayerId === context.taxpayerId
    );
    if (!ownership || ownership.ownershipShare <= EPSILON) {
      continue;
    }

    const inst = instrumentByIsin.get(holding.isin);
    const currentPriceEur =
      holding.currentPriceEur ?? inst?.currentPriceEur ?? null;

    if (currentPriceEur === null || currentPriceEur <= EPSILON) {
      missingPriceSet.add(holding.isin);
      continue;
    }

    const currency = inst?.currency ?? "EUR";
    const tobRate = inst?.tobRate ?? 0;
    const tobCapEur = inst?.tobCapEur ?? 0;
    const instrumentName = inst?.name ?? holding.isin;
    const ticker = inst?.ticker ?? null;

    const lotSlices: InternalLotSlice[] = [];

    if (holding.pre2026Block && holding.pre2026Block.quantity > EPSILON) {
      const pre = holding.pre2026Block;
      const evalUnit = evaluatePre2026BlockGain({
        quantity: 1,
        saleUnitPriceEur: currentPriceEur,
        weightedAvgOrigPriceEur: pre.weightedAvgOrigPriceEur,
        snapshotPrice2025Eur: pre.snapshotPrice2025Eur,
        saleYear: context.taxYear,
      });

      lotSlices.push({
        accountId: account.id,
        accountName: account.name,
        broker: account.broker,
        feeSchedule: account.feeSchedule,
        ownershipShare: ownership.ownershipShare,
        isin: holding.isin,
        instrumentName,
        ticker,
        currency,
        tobRate,
        tobCapEur,
        currentPriceEur,
        source: "PRE_2026_BLOCK",
        lotId: null,
        costBasisType: evalUnit.costBasisType,
        basisUnitPriceEur: evalUnit.basisUnitPriceEur,
        availableQuantity: pre.quantity,
        remainingQuantity: pre.quantity,
        unitGainEur: evalUnit.realizedGainEur,
      });
    }

    for (const lot of holding.lots) {
      if (lot.quantity <= EPSILON) continue;
      lotSlices.push({
        accountId: account.id,
        accountName: account.name,
        broker: account.broker,
        feeSchedule: account.feeSchedule,
        ownershipShare: ownership.ownershipShare,
        isin: holding.isin,
        instrumentName,
        ticker,
        currency,
        tobRate,
        tobCapEur,
        currentPriceEur,
        source: "LOT_2026_PLUS",
        lotId: lot.id,
        costBasisType: "FIFO_LOT",
        basisUnitPriceEur: lot.unitPriceEur,
        availableQuantity: lot.quantity,
        remainingQuantity: lot.quantity,
        unitGainEur: currentPriceEur - lot.unitPriceEur,
      });
    }

    if (lotSlices.length > 0) {
      queues.push({
        key: `${account.id}::${holding.isin}`,
        lotSlices,
      });
    }
  }

  return {
    queues,
    missingPriceIsins: Array.from(missingPriceSet).sort(),
  };
}

export function getHeadLotSlice(
  queue: InternalPositionQueue
): InternalLotSlice | null {
  for (const t of queue.lotSlices) {
    if (t.remainingQuantity > EPSILON) {
      return t;
    }
  }
  return null;
}

export function buildSummary(params: {
  yearSummary: TaxpayerYearSummary;
  actions: OptimizerAction[];
  targetCashEur: number | null;
}): OptimizerSummary {
  const { yearSummary, actions, targetCashEur } = params;
  const totalProceedsEur = actions.reduce((s, a) => s + a.proceedsEur, 0);
  const totalHarvestedGainEur = actions.reduce(
    (s, a) => s + a.harvestedGainEur,
    0
  );
  const totalTaxSavedEur = actions.reduce((s, a) => s + a.taxSavedEur, 0);
  const totalImmediateTaxDueEur = actions.reduce(
    (s, a) => s + a.immediateTaxDueEur,
    0
  );
  const totalFrictionCostEur = actions.reduce(
    (s, a) => s + a.frictionCostEur,
    0
  );
  const totalNetProfitEur = actions.reduce((s, a) => s + a.netProfitEur, 0);

  const netRealizedGainBeforeEur = yearSummary.netRealizedGainEur;
  const netRealizedGainAfterEur =
    netRealizedGainBeforeEur + totalHarvestedGainEur;

  const remainingExemptionBeforeEur = Math.max(
    0,
    yearSummary.totalExemptionEur - Math.max(0, netRealizedGainBeforeEur)
  );
  const remainingExemptionAfterEur = Math.max(
    0,
    yearSummary.totalExemptionEur - Math.max(0, netRealizedGainAfterEur)
  );

  const taxDueBeforeEur =
    Math.max(0, netRealizedGainBeforeEur - yearSummary.totalExemptionEur) *
    STANDARD_TAX_RATE;
  const taxDueAfterEur =
    Math.max(0, netRealizedGainAfterEur - yearSummary.totalExemptionEur) *
    STANDARD_TAX_RATE;

  const cashShortfallEur =
    targetCashEur !== null
      ? Math.max(0, targetCashEur - totalProceedsEur)
      : 0;

  return {
    totalProceedsEur,
    totalHarvestedGainEur,
    totalTaxSavedEur,
    totalImmediateTaxDueEur,
    totalFrictionCostEur,
    totalNetProfitEur,
    netRealizedGainBeforeEur,
    netRealizedGainAfterEur,
    remainingExemptionBeforeEur,
    remainingExemptionAfterEur,
    taxDueBeforeEur,
    taxDueAfterEur,
    targetCashEur,
    cashShortfallEur,
  };
}
