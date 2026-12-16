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
const CARRY_FORWARD_ANNUAL_CAP = 1000;
const CARRY_FORWARD_MAX_TOTAL = 5000;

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

export const SAME_DAY_PRIORITY: Record<TransactionType, number> = {
  SPLIT: 0,
  BUY: 1,
  TRANSFER_OUT: 2,
  TRANSFER_IN: 3,
  SELL: 4,
};

export function parseYear(isoDate: string): number {
  const match = isoDate.match(/^(\d{4})/);
  if (!match) {
    throw new Error(`Invalid ISO date: ${isoDate}`);
  }
  return Number(match[1]);
}

export function normalizeDateKey(isoDate: string): string {
  // Compare by YYYY-MM-DD for same-day priority, preserving full timestamp ordering if needed
  return isoDate.slice(0, 10);
}

export function positionKey(accountId: string, isin: string): string {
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
