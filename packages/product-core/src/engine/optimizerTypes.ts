import type { BrokerFeeSchedule, BrokerType } from "@product/contracts";
import type {
  CostBasisType,
  OpenHoldingPosition,
  TaxEngineAccount,
  TaxEngineInstrument,
  TaxpayerYearSummary,
} from "../engine/taxEngine";

const EPSILON = 1e-9;
const STANDARD_TAX_RATE = 0.1;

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

export function scaleFriction(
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
