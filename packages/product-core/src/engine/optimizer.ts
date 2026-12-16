import type { BrokerFeeSchedule, BrokerType } from "@product/contracts";
import {
  evaluatePre2026BlockGain,
  type CostBasisType,
  type OpenHoldingPosition,
  type TaxEngineAccount,
  type TaxEngineInstrument,
  type TaxpayerYearSummary,
} from "../engine/taxEngine";

const EPSILON = 1e-9;
const STANDARD_TAX_RATE = 0.1;
const CARRY_FORWARD_ANNUAL_CAP = 1000;

export type OptimizerRequestMode = "TAX_OPTIMIZATION" | "CASH_NEED";

export type OptimizerActiveMode =
  | "TAX_GAIN_HARVESTING"
  | "TAX_LOSS_HARVESTING"
  | "CASH_NEED_LIQUIDATION";

export type OptimizerActionType = "SELL_AND_REBUY" | "SELL";

export interface OptimizerAccount extends TaxEngineAccount {
  feeSchedule: BrokerFeeSchedule;
}

export interface OptimizerInstrument extends TaxEngineInstrument {
  currency: string;
  tobRate: number;
  tobCapEur: number;
}

export interface FrictionEstimateParams {
  tradeValueEur: number;
  feeSchedule: BrokerFeeSchedule;
  tobRate: number;
  tobCapEur: number;
  currency: string;
}

export interface FrictionBreakdown {
  tobEur: number;
  brokerageEur: number;
  fxFeeEur: number;
  totalEur: number;
}

export interface OptimizerAction {
  rank: number;
  accountId: string;
  accountName: string;
  broker: BrokerType;
  isin: string;
  instrumentName: string;
  ticker: string | null;
  currency: string;
  source: "PRE_2026_BLOCK" | "LOT_2026_PLUS";
  lotId: string | null;
  costBasisType: CostBasisType;
  action: OptimizerActionType;
  ownershipShare: number;
  quantity: number;
  availableQuantity: number;
  isPartialLot: boolean;
  unitPriceEur: number;
  basisUnitPriceEur: number;
  /** Taxpayer-attributed gross sale proceeds (EUR). */
  proceedsEur: number;
  /** Taxpayer-attributed realized gain (positive) or loss (negative) in EUR. */
  harvestedGainEur: number;
  /**
   * Immediate or future 10% tax saved in EUR (Modes A & B),
   * or tax reduction (0 for Mode C unless offsetting already-taxable gain).
   */
  taxSavedEur: number;
  /** Immediate additional tax due in EUR (relevant for Mode C). */
  immediateTaxDueEur: number;
  /** Taxpayer-attributed Friction Cost (round-trip for SELL_AND_REBUY, single-leg for SELL). */
  frictionCostEur: number;
  frictionBreakdown: FrictionBreakdown;
  /** Mode A/B: taxSavedEur - frictionCostEur. Mode C: -(immediateTaxDueEur + frictionCostEur). */
  netProfitEur: number;
  /** Ranking efficiency ratio (e.g. netBenefit / |gain| for Modes A/B). */
  efficiencyRatio: number;
}

export type StrategicAlertType =
  | "HISTORICAL_BASIS_CLIFF_2030"
  | "CARRY_FORWARD_TRADE_OFF";

export interface HistoricalBasisCliffAlert {
  type: "HISTORICAL_BASIS_CLIFF_2030";
  severity: "warning";
  title: string;
  message: string;
  accountId: string;
  accountName: string;
  broker: BrokerType;
  isin: string;
  instrumentName: string;
  quantity: number;
  ownershipShare: number;
  weightedAvgOrigPriceEur: number;
  snapshotPrice2025Eur: number;
  currentPriceEur: number;
  /** Max potential extra tax if held past 2030-12-31 and sold at V_orig_avg. */
  maxExtraTaxExposureEur: number;
}

export interface CarryForwardTradeOffAlert {
  type: "CARRY_FORWARD_TRADE_OFF";
  severity: "warning";
  title: string;
  message: string;
  proposedHarvestGainEur: number;
  carryForwardForfeitedEur: number;
  estimatedFrictionEur: number;
}

export type StrategicAlert =
  | HistoricalBasisCliffAlert
  | CarryForwardTradeOffAlert;

export interface OptimizerSummary {
  totalProceedsEur: number;
  totalHarvestedGainEur: number;
  totalTaxSavedEur: number;
  totalImmediateTaxDueEur: number;
  totalFrictionCostEur: number;
  totalNetProfitEur: number;
  netRealizedGainBeforeEur: number;
  netRealizedGainAfterEur: number;
  remainingExemptionBeforeEur: number;
  remainingExemptionAfterEur: number;
  taxDueBeforeEur: number;
  taxDueAfterEur: number;
  targetCashEur: number | null;
  cashShortfallEur: number;
}

export interface OptimizerContext {
  taxpayerId: string;
  taxYear: number;
  yearSummary: TaxpayerYearSummary;
  openHoldings: OpenHoldingPosition[];
  accounts: OptimizerAccount[];
  instruments: OptimizerInstrument[];
}

export interface OptimizerInput extends OptimizerContext {
  mode: OptimizerRequestMode;
  targetCashEur?: number;
}

export interface OptimizerPlan {
  activeMode: OptimizerActiveMode;
  actions: OptimizerAction[];
  summary: OptimizerSummary;
  missingPriceIsins: string[];
}

export interface OptimizerResult extends OptimizerPlan {
  taxpayerId: string;
  taxYear: number;
  alerts: StrategicAlert[];
}

/**
 * Estimates single-leg non-deductible Friction Cost (TOB + brokerage + FX fee).
 */
export function estimateSingleLegFriction(
  params: FrictionEstimateParams
): FrictionBreakdown {
  const { tradeValueEur, feeSchedule, tobRate, tobCapEur, currency } = params;
  if (tradeValueEur <= EPSILON) {
    return { tobEur: 0, brokerageEur: 0, fxFeeEur: 0, totalEur: 0 };
  }

  const rawTob = tradeValueEur * Math.max(0, tobRate);
  const tobEur =
    tobCapEur > 0 ? Math.min(rawTob, tobCapEur) : Math.max(0, rawTob);

  const rawCommission =
    feeSchedule.commissionFixedEur +
    tradeValueEur * feeSchedule.commissionPercent;
  const minApplied = Math.max(feeSchedule.commissionMinEur, rawCommission);
  const cappedCommission =
    feeSchedule.commissionMaxEur !== null && feeSchedule.commissionMaxEur > 0
      ? Math.min(feeSchedule.commissionMaxEur, minApplied)
      : minApplied;
  const brokerageEur = cappedCommission + feeSchedule.handlingFeeEur;

  const isNonEur = currency.trim().toUpperCase() !== "EUR";
  const fxFeeEur = isNonEur ? tradeValueEur * feeSchedule.fxFeePercent : 0;

  return {
    tobEur,
    brokerageEur,
    fxFeeEur,
    totalEur: tobEur + brokerageEur + fxFeeEur,
  };
}

/**
 * Estimates round-trip (Sell & Rebuy) Friction Cost: 2x TOB + 2x brokerage + 2x FX fee.
 */
export function estimateRoundTripFriction(
  params: FrictionEstimateParams
): FrictionBreakdown {
  const leg = estimateSingleLegFriction(params);
  return {
    tobEur: leg.tobEur * 2,
    brokerageEur: leg.brokerageEur * 2,
    fxFeeEur: leg.fxFeeEur * 2,
    totalEur: leg.totalEur * 2,
  };
}

function scaleFriction(
  breakdown: FrictionBreakdown,
  factor: number
): FrictionBreakdown {
  return {
    tobEur: breakdown.tobEur * factor,
    brokerageEur: breakdown.brokerageEur * factor,
    fxFeeEur: breakdown.fxFeeEur * factor,
    totalEur: breakdown.totalEur * factor,
  };
}

interface InternalLotSlice {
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

interface InternalPositionQueue {
  key: string;
  lotSlices: InternalLotSlice[];
}

function buildPositionQueues(context: OptimizerContext): {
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

function getHeadLotSlice(queue: InternalPositionQueue): InternalLotSlice | null {
  for (const t of queue.lotSlices) {
    if (t.remainingQuantity > EPSILON) {
      return t;
    }
  }
  return null;
}

function buildSummary(params: {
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

/**
 * Mode A — Annual Tax-Gain Harvesting (€0 cash needed).
 * Evaluates profitable open Pre-2026 Blocks and FIFO Lots, computes
 * netBenefit = (gain * 0.10) - roundTripFriction, filters netBenefit <= 0,
 * ranks by netBenefit / gain descending, and greedily fills remaining
 * tax-free headroom (splitting the final lot if needed).
 *
 * Exported standalone so #8 Multi-Year Scenario Planner can invoke it each December.
 */
export function runTaxGainHarvesting(context: OptimizerContext): OptimizerPlan {
  const { queues, missingPriceIsins } = buildPositionQueues(context);
  // Tax-free gain headroom includes remaining Annual Exemption plus any net realized losses this year
  let remainingHeadroomEur = Math.max(
    0,
    context.yearSummary.totalExemptionEur -
      context.yearSummary.netRealizedGainEur
  );

  const actions: OptimizerAction[] = [];

  while (remainingHeadroomEur > EPSILON) {
    let best: {
      lotSlice: InternalLotSlice;
      quantity: number;
      isPartial: boolean;
      proceedsEur: number;
      harvestedGainEur: number;
      taxSavedEur: number;
      frictionBreakdown: FrictionBreakdown;
      netBenefitEur: number;
      efficiencyRatio: number;
    } | null = null;

    for (const queue of queues) {
      const lotSlice = getHeadLotSlice(queue);
      if (!lotSlice) continue;
      if (lotSlice.unitGainEur <= EPSILON) continue;

      const attributedUnitGainEur = lotSlice.unitGainEur * lotSlice.ownershipShare;
      const maxGainFromLotSlice =
        lotSlice.remainingQuantity * attributedUnitGainEur;

      const isPartial = maxGainFromLotSlice > remainingHeadroomEur + EPSILON;
      const quantity = isPartial
        ? remainingHeadroomEur / attributedUnitGainEur
        : lotSlice.remainingQuantity;

      if (quantity <= EPSILON) continue;

      const accountTradeValueEur = quantity * lotSlice.currentPriceEur;
      const accountFriction = estimateRoundTripFriction({
        tradeValueEur: accountTradeValueEur,
        feeSchedule: lotSlice.feeSchedule,
        tobRate: lotSlice.tobRate,
        tobCapEur: lotSlice.tobCapEur,
        currency: lotSlice.currency,
      });
      const frictionBreakdown = scaleFriction(
        accountFriction,
        lotSlice.ownershipShare
      );

      const harvestedGainEur = quantity * attributedUnitGainEur;
      const taxSavedEur = harvestedGainEur * STANDARD_TAX_RATE;
      const netBenefitEur = taxSavedEur - frictionBreakdown.totalEur;

      if (netBenefitEur <= EPSILON) continue;

      const efficiencyRatio = netBenefitEur / harvestedGainEur;

      if (
        !best ||
        efficiencyRatio > best.efficiencyRatio + EPSILON ||
        (Math.abs(efficiencyRatio - best.efficiencyRatio) <= EPSILON &&
          netBenefitEur > best.netBenefitEur)
      ) {
        best = {
          lotSlice,
          quantity,
          isPartial,
          proceedsEur: accountTradeValueEur * lotSlice.ownershipShare,
          harvestedGainEur,
          taxSavedEur,
          frictionBreakdown,
          netBenefitEur,
          efficiencyRatio,
        };
      }
    }

    if (!best) break;

    best.lotSlice.remainingQuantity = Math.max(
      0,
      best.lotSlice.remainingQuantity - best.quantity
    );
    remainingHeadroomEur = Math.max(
      0,
      remainingHeadroomEur - best.harvestedGainEur
    );

    actions.push({
      rank: actions.length + 1,
      accountId: best.lotSlice.accountId,
      accountName: best.lotSlice.accountName,
      broker: best.lotSlice.broker,
      isin: best.lotSlice.isin,
      instrumentName: best.lotSlice.instrumentName,
      ticker: best.lotSlice.ticker,
      currency: best.lotSlice.currency,
      source: best.lotSlice.source,
      lotId: best.lotSlice.lotId,
      costBasisType: best.lotSlice.costBasisType,
      action: "SELL_AND_REBUY",
      ownershipShare: best.lotSlice.ownershipShare,
      quantity: best.quantity,
      availableQuantity: best.lotSlice.availableQuantity,
      isPartialLot: best.isPartial,
      unitPriceEur: best.lotSlice.currentPriceEur,
      basisUnitPriceEur: best.lotSlice.basisUnitPriceEur,
      proceedsEur: best.proceedsEur,
      harvestedGainEur: best.harvestedGainEur,
      taxSavedEur: best.taxSavedEur,
      immediateTaxDueEur: 0,
      frictionCostEur: best.frictionBreakdown.totalEur,
      frictionBreakdown: best.frictionBreakdown,
      netProfitEur: best.netBenefitEur,
      efficiencyRatio: best.efficiencyRatio,
    });
  }

  return {
    activeMode: "TAX_GAIN_HARVESTING",
    actions,
    summary: buildSummary({
      yearSummary: context.yearSummary,
      actions,
      targetCashEur: null,
    }),
    missingPriceIsins,
  };
}

/**
 * Mode B — Same-Year Tax-Loss Harvesting (€0 cash needed).
 * Activates when netRealizedGain > totalExemptionEur.
 * Recommends post-2025 losing lotSlices (2026+ FIFO lots below cost, or Pre-2026 Blocks
 * below Snapshot Price) to offset taxable gains down to the Annual Exemption,
 * displaying immediate 10% tax saved vs. round-trip Friction Cost.
 */
export function runTaxLossHarvesting(context: OptimizerContext): OptimizerPlan {
  const { queues, missingPriceIsins } = buildPositionQueues(context);
  let remainingLossTargetEur = Math.max(
    0,
    context.yearSummary.netRealizedGainEur -
      context.yearSummary.totalExemptionEur
  );

  const actions: OptimizerAction[] = [];

  while (remainingLossTargetEur > EPSILON) {
    let best: {
      lotSlice: InternalLotSlice;
      quantity: number;
      isPartial: boolean;
      proceedsEur: number;
      lossAmountEur: number;
      taxSavedEur: number;
      frictionBreakdown: FrictionBreakdown;
      netBenefitEur: number;
      efficiencyRatio: number;
    } | null = null;

    for (const queue of queues) {
      const lotSlice = getHeadLotSlice(queue);
      if (!lotSlice) continue;
      if (lotSlice.unitGainEur >= -EPSILON) continue;

      const attributedUnitLossEur =
        Math.abs(lotSlice.unitGainEur) * lotSlice.ownershipShare;
      const maxLossFromLotSlice =
        lotSlice.remainingQuantity * attributedUnitLossEur;

      const isPartial = maxLossFromLotSlice > remainingLossTargetEur + EPSILON;
      const quantity = isPartial
        ? remainingLossTargetEur / attributedUnitLossEur
        : lotSlice.remainingQuantity;

      if (quantity <= EPSILON) continue;

      const accountTradeValueEur = quantity * lotSlice.currentPriceEur;
      const accountFriction = estimateRoundTripFriction({
        tradeValueEur: accountTradeValueEur,
        feeSchedule: lotSlice.feeSchedule,
        tobRate: lotSlice.tobRate,
        tobCapEur: lotSlice.tobCapEur,
        currency: lotSlice.currency,
      });
      const frictionBreakdown = scaleFriction(
        accountFriction,
        lotSlice.ownershipShare
      );

      const lossAmountEur = quantity * attributedUnitLossEur;
      const taxSavedEur = lossAmountEur * STANDARD_TAX_RATE;
      const netBenefitEur = taxSavedEur - frictionBreakdown.totalEur;

      if (netBenefitEur <= EPSILON) continue;

      const efficiencyRatio = netBenefitEur / lossAmountEur;

      if (
        !best ||
        efficiencyRatio > best.efficiencyRatio + EPSILON ||
        (Math.abs(efficiencyRatio - best.efficiencyRatio) <= EPSILON &&
          netBenefitEur > best.netBenefitEur)
      ) {
        best = {
          lotSlice,
          quantity,
          isPartial,
          proceedsEur: accountTradeValueEur * lotSlice.ownershipShare,
          lossAmountEur,
          taxSavedEur,
          frictionBreakdown,
          netBenefitEur,
          efficiencyRatio,
        };
      }
    }

    if (!best) break;

    best.lotSlice.remainingQuantity = Math.max(
      0,
      best.lotSlice.remainingQuantity - best.quantity
    );
    remainingLossTargetEur = Math.max(
      0,
      remainingLossTargetEur - best.lossAmountEur
    );

    actions.push({
      rank: actions.length + 1,
      accountId: best.lotSlice.accountId,
      accountName: best.lotSlice.accountName,
      broker: best.lotSlice.broker,
      isin: best.lotSlice.isin,
      instrumentName: best.lotSlice.instrumentName,
      ticker: best.lotSlice.ticker,
      currency: best.lotSlice.currency,
      source: best.lotSlice.source,
      lotId: best.lotSlice.lotId,
      costBasisType: best.lotSlice.costBasisType,
      action: "SELL_AND_REBUY",
      ownershipShare: best.lotSlice.ownershipShare,
      quantity: best.quantity,
      availableQuantity: best.lotSlice.availableQuantity,
      isPartialLot: best.isPartial,
      unitPriceEur: best.lotSlice.currentPriceEur,
      basisUnitPriceEur: best.lotSlice.basisUnitPriceEur,
      proceedsEur: best.proceedsEur,
      harvestedGainEur: -best.lossAmountEur,
      taxSavedEur: best.taxSavedEur,
      immediateTaxDueEur: 0,
      frictionCostEur: best.frictionBreakdown.totalEur,
      frictionBreakdown: best.frictionBreakdown,
      netProfitEur: best.netBenefitEur,
      efficiencyRatio: best.efficiencyRatio,
    });
  }

  return {
    activeMode: "TAX_LOSS_HARVESTING",
    actions,
    summary: buildSummary({
      yearSummary: context.yearSummary,
      actions,
      targetCashEur: null,
    }),
    missingPriceIsins,
  };
}

/**
 * Mode C — Cash-Need Liquidation (€X target).
 * Selects open Pre-2026 Blocks and FIFO Lots across all Accounts to raise targetCashEur
 * while minimizing immediate (taxDue + sellFriction), prioritizing post-2025 losses,
 * Historical Cost Exception buffers, and lowest-gain lots.
 */
export function runCashNeedLiquidation(
  context: OptimizerContext,
  targetCashEur: number
): OptimizerPlan {
  const { queues, missingPriceIsins } = buildPositionQueues(context);
  let remainingCashNeededEur = Math.max(0, targetCashEur);
  let runningNetGainEur = context.yearSummary.netRealizedGainEur;
  const totalExemptionEur = context.yearSummary.totalExemptionEur;

  const actions: OptimizerAction[] = [];

  while (remainingCashNeededEur > EPSILON) {
    let best: {
      lotSlice: InternalLotSlice;
      quantity: number;
      isPartial: boolean;
      proceedsEur: number;
      harvestedGainEur: number;
      immediateTaxDeltaEur: number;
      frictionBreakdown: FrictionBreakdown;
      scorePerCashEur: number;
    } | null = null;

    const taxBeforeRunning =
      Math.max(0, runningNetGainEur - totalExemptionEur) * STANDARD_TAX_RATE;

    for (const queue of queues) {
      const lotSlice = getHeadLotSlice(queue);
      if (!lotSlice) continue;

      const attributedUnitProceedsEur =
        lotSlice.currentPriceEur * lotSlice.ownershipShare;
      if (attributedUnitProceedsEur <= EPSILON) continue;

      const maxProceedsEur =
        lotSlice.remainingQuantity * attributedUnitProceedsEur;
      const isPartial = maxProceedsEur > remainingCashNeededEur + EPSILON;
      const quantity = isPartial
        ? remainingCashNeededEur / attributedUnitProceedsEur
        : lotSlice.remainingQuantity;

      if (quantity <= EPSILON) continue;

      const accountTradeValueEur = quantity * lotSlice.currentPriceEur;
      const accountFriction = estimateSingleLegFriction({
        tradeValueEur: accountTradeValueEur,
        feeSchedule: lotSlice.feeSchedule,
        tobRate: lotSlice.tobRate,
        tobCapEur: lotSlice.tobCapEur,
        currency: lotSlice.currency,
      });
      const frictionBreakdown = scaleFriction(
        accountFriction,
        lotSlice.ownershipShare
      );

      const proceedsEur = accountTradeValueEur * lotSlice.ownershipShare;
      const harvestedGainEur =
        quantity * lotSlice.unitGainEur * lotSlice.ownershipShare;

      const taxAfterRunning =
        Math.max(
          0,
          runningNetGainEur + harvestedGainEur - totalExemptionEur
        ) * STANDARD_TAX_RATE;
      const immediateTaxDeltaEur = taxAfterRunning - taxBeforeRunning;

      // Shadow-price gain/loss at 10% + sell friction per EUR cash raised.
      // Naturally ranks: (1) post-2025 losses (< 0), (2) HCE zero-gain buffers (~0),
      // (3) lowest-gain + lowest-friction lots, minimizing taxDue + sellFriction.
      const scorePerCashEur =
        (harvestedGainEur * STANDARD_TAX_RATE + frictionBreakdown.totalEur) /
        proceedsEur;

      if (
        !best ||
        scorePerCashEur < best.scorePerCashEur - EPSILON ||
        (Math.abs(scorePerCashEur - best.scorePerCashEur) <= EPSILON &&
          frictionBreakdown.totalEur / proceedsEur <
            best.frictionBreakdown.totalEur / best.proceedsEur)
      ) {
        best = {
          lotSlice,
          quantity,
          isPartial,
          proceedsEur,
          harvestedGainEur,
          immediateTaxDeltaEur,
          frictionBreakdown,
          scorePerCashEur,
        };
      }
    }

    if (!best) break;

    best.lotSlice.remainingQuantity = Math.max(
      0,
      best.lotSlice.remainingQuantity - best.quantity
    );
    remainingCashNeededEur = Math.max(
      0,
      remainingCashNeededEur - best.proceedsEur
    );
    runningNetGainEur += best.harvestedGainEur;

    const immediateTaxDueEur = Math.max(0, best.immediateTaxDeltaEur);
    const taxSavedEur = Math.max(0, -best.immediateTaxDeltaEur);
    const netProfitEur =
      taxSavedEur - immediateTaxDueEur - best.frictionBreakdown.totalEur;

    actions.push({
      rank: actions.length + 1,
      accountId: best.lotSlice.accountId,
      accountName: best.lotSlice.accountName,
      broker: best.lotSlice.broker,
      isin: best.lotSlice.isin,
      instrumentName: best.lotSlice.instrumentName,
      ticker: best.lotSlice.ticker,
      currency: best.lotSlice.currency,
      source: best.lotSlice.source,
      lotId: best.lotSlice.lotId,
      costBasisType: best.lotSlice.costBasisType,
      action: "SELL",
      ownershipShare: best.lotSlice.ownershipShare,
      quantity: best.quantity,
      availableQuantity: best.lotSlice.availableQuantity,
      isPartialLot: best.isPartial,
      unitPriceEur: best.lotSlice.currentPriceEur,
      basisUnitPriceEur: best.lotSlice.basisUnitPriceEur,
      proceedsEur: best.proceedsEur,
      harvestedGainEur: best.harvestedGainEur,
      taxSavedEur,
      immediateTaxDueEur,
      frictionCostEur: best.frictionBreakdown.totalEur,
      frictionBreakdown: best.frictionBreakdown,
      netProfitEur,
      efficiencyRatio: best.scorePerCashEur,
    });
  }

  return {
    activeMode: "CASH_NEED_LIQUIDATION",
    actions,
    summary: buildSummary({
      yearSummary: context.yearSummary,
      actions,
      targetCashEur,
    }),
    missingPriceIsins,
  };
}

/**
 * Detects Strategic Alerts for the active Taxpayer and Tax Year:
 * 1. 2030 Historical Basis Cliff: Pre-2026 Blocks with V_orig_avg > V_snap and currentPrice < V_orig_avg (while taxYear <= 2030).
 * 2. Carry-Forward Trade-Off: Proposed Mode A harvest > €0 and < €1,000.
 */
export function detectStrategicAlerts(
  context: OptimizerContext,
  plan?: OptimizerPlan
): StrategicAlert[] {
  const alerts: StrategicAlert[] = [];
  const accountById = new Map(context.accounts.map((a) => [a.id, a]));
  const instrumentByIsin = new Map(context.instruments.map((i) => [i.isin, i]));

  // 1. 2030 Historical Basis Cliff (only relevant while Historical Cost Exception is active: <= 2030)
  if (context.taxYear <= 2030) {
    for (const holding of context.openHoldings) {
      const pre = holding.pre2026Block;
      if (!pre || pre.quantity <= EPSILON) continue;

      const account = accountById.get(holding.accountId);
      if (!account) continue;

      const ownership = account.ownerships.find(
        (o) => o.taxpayerId === context.taxpayerId
      );
      if (!ownership || ownership.ownershipShare <= EPSILON) continue;

      const inst = instrumentByIsin.get(holding.isin);
      const currentPriceEur =
        holding.currentPriceEur ?? inst?.currentPriceEur ?? null;
      if (currentPriceEur === null || currentPriceEur <= EPSILON) continue;

      const vOrig = pre.weightedAvgOrigPriceEur;
      const vSnap = pre.effectiveSnapshotPriceEur;

      if (vOrig > vSnap + EPSILON && currentPriceEur < vOrig - EPSILON) {
        const maxExtraTaxExposureEur =
          (vOrig - vSnap) *
          pre.quantity *
          ownership.ownershipShare *
          STANDARD_TAX_RATE;
        const instrumentName = inst?.name ?? holding.isin;

        alerts.push({
          type: "HISTORICAL_BASIS_CLIFF_2030",
          severity: "warning",
          title: `2030 Historical Basis Cliff: ${instrumentName}`,
          message: `Pre-2026 Block in ${account.name} has historical weighted average cost €${vOrig.toFixed(2)} above 2025-12-31 Snapshot Price €${vSnap.toFixed(2)}, while current price is €${currentPriceEur.toFixed(2)}. After 2030-12-31, the Historical Cost Exception expires and cost basis reverts to €${vSnap.toFixed(2)}, creating up to €${maxExtraTaxExposureEur.toFixed(2)} in future extra tax exposure if the price recovers.`,
          accountId: account.id,
          accountName: account.name,
          broker: account.broker,
          isin: holding.isin,
          instrumentName,
          quantity: pre.quantity,
          ownershipShare: ownership.ownershipShare,
          weightedAvgOrigPriceEur: vOrig,
          snapshotPrice2025Eur: vSnap,
          currentPriceEur,
          maxExtraTaxExposureEur,
        });
      }
    }
  }

  // 2. Carry-Forward Trade-Off (< €1,000 proposed Mode A harvest)
  if (
    plan &&
    plan.activeMode === "TAX_GAIN_HARVESTING" &&
    plan.summary.totalHarvestedGainEur > EPSILON &&
    plan.summary.totalHarvestedGainEur < CARRY_FORWARD_ANNUAL_CAP - EPSILON
  ) {
    const proposedHarvestGainEur = plan.summary.totalHarvestedGainEur;
    const netBefore = Math.max(0, context.yearSummary.netRealizedGainEur);
    const netAfter = Math.max(
      0,
      context.yearSummary.netRealizedGainEur + proposedHarvestGainEur
    );
    const cfEarnedBefore = Math.max(0, CARRY_FORWARD_ANNUAL_CAP - netBefore);
    const cfEarnedAfter = Math.max(0, CARRY_FORWARD_ANNUAL_CAP - netAfter);
    const carryForwardForfeitedEur = Math.max(
      0,
      cfEarnedBefore - cfEarnedAfter
    );

    alerts.push({
      type: "CARRY_FORWARD_TRADE_OFF",
      severity: "warning",
      title: "Carry-Forward Trade-Off (< €1,000 harvest)",
      message: `Proposed Tax-Gain Harvest of €${proposedHarvestGainEur.toFixed(2)} is under €1,000. Skipping this harvest avoids €${plan.summary.totalFrictionCostEur.toFixed(2)} in Friction Cost now and preserves €${carryForwardForfeitedEur.toFixed(2)} in Carry-Forward exemption (up to €1,000/yr, capped at €5,000) for a future year with larger gains.`,
      proposedHarvestGainEur,
      carryForwardForfeitedEur,
      estimatedFrictionEur: plan.summary.totalFrictionCostEur,
    });
  }

  return alerts;
}

/**
 * Top-level Optimizer orchestrator.
 */
export function runOptimizer(input: OptimizerInput): OptimizerResult {
  let plan: OptimizerPlan;
  if (input.mode === "CASH_NEED") {
    plan = runCashNeedLiquidation(input, Math.max(0, input.targetCashEur ?? 0));
  } else {
    const isOverExemption =
      input.yearSummary.netRealizedGainEur >
      input.yearSummary.totalExemptionEur + EPSILON;
    plan = isOverExemption
      ? runTaxLossHarvesting(input)
      : runTaxGainHarvesting(input);
  }

  const alerts = detectStrategicAlerts(input, plan);

  return {
    ...plan,
    taxpayerId: input.taxpayerId,
    taxYear: input.taxYear,
    alerts,
  };
}
