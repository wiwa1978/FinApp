import type {
  TaxEngineTaxpayer,
  TaxEngineTaxProfile,
  TaxEngineTransaction,
} from "../engine/taxEngine";
import type {
  OptimizerAccount,
  OptimizerInstrument,
} from "../engine/optimizer";

export type ScenarioPresetType =
  | "HOLD_BASELINE"
  | "ANNUAL_HARVEST"
  | "DO_NOTHING_2026_SELL_2027"
  | "CUSTOM";

export type ScenarioTradeAction = "SELL" | "BUY" | "SELL_AND_REBUY";

export interface ScenarioPlannedTrade {
  id: string;
  year: number;
  accountId: string;
  isin: string;
  action: ScenarioTradeAction;
  quantity: number;
  /** Optional per-trade price override in EUR. If omitted/null, uses projected price for `year`. */
  overrideUnitPriceEur?: number | null;
}

export interface ScenarioDefinition {
  id: string;
  name: string;
  preset: ScenarioPresetType;
  horizonYears: number;
  annualGrowthRate: number;
  plannedTrades: ScenarioPlannedTrade[];
}

export interface ScenarioEngineInput {
  taxpayerId: string;
  startYear: number;
  taxpayers: TaxEngineTaxpayer[];
  taxProfiles: TaxEngineTaxProfile[];
  accounts: OptimizerAccount[];
  instruments: OptimizerInstrument[];
  transactions: TaxEngineTransaction[];
}

export interface ExecutedScenarioTrade {
  year: number;
  accountId: string;
  accountName: string;
  isin: string;
  instrumentName: string;
  action: ScenarioTradeAction;
  quantity: number;
  unitPriceEur: number;
  priceOverridden: boolean;
  ownershipShare: number;
  /** Taxpayer-attributed gross proceeds (SELL or SELL_AND_REBUY) or cost (BUY). */
  grossValueEur: number;
  /** Taxpayer-attributed Friction Cost (round-trip for SELL_AND_REBUY, single-leg for SELL/BUY). */
  frictionCostEur: number;
}

export interface ScenarioYearMetrics {
  year: number;
  baseExemptionEur: number;
  carryForwardStartEur: number;
  totalExemptionEur: number;
  exemptionUsedEur: number;
  remainingExemptionEur: number;
  carryForwardEndEur: number;
  realizedGainsEur: number;
  realizedLossesEur: number;
  netRealizedGainEur: number;
  taxDueEur: number;
  frictionCostEur: number;
  tradesExecutedCount: number;
  executedTrades: ExecutedScenarioTrade[];
  endOfYearPortfolioValueEur: number;
  endOfYearCashEur: number;
}

export interface TerminalLiquidationSummary {
  year: number;
  grossPortfolioValueEur: number;
  unrealizedGainEur: number;
  terminalLiquidationTaxEur: number;
  terminalLiquidationFrictionEur: number;
}

export interface ScenarioTotals {
  totalExemptionUsedEur: number;
  endingCarryForwardEur: number;
  totalAnnualTaxPaidEur: number;
  totalAnnualFrictionPaidEur: number;
  terminalLiquidationTaxEur: number;
  terminalLiquidationFrictionEur: number;
  totalLifetimeTaxEur: number;
  totalLifetimeFrictionEur: number;
  totalLifetimeCostEur: number;
  endingCashEur: number;
  totalNetWealthEur: number;
}

export interface ScenarioResult {
  scenario: ScenarioDefinition;
  startYear: number;
  endYear: number;
  years: ScenarioYearMetrics[];
  terminal: TerminalLiquidationSummary;
  totals: ScenarioTotals;
  missingPriceIsins: string[];
}

export interface ScenarioComparisonResult {
  taxpayerId: string;
  startYear: number;
  scenarios: ScenarioResult[];
  bestScenarioId: string | null;
}

export function clampHorizon(horizonYears: number): number {
  if (!Number.isFinite(horizonYears)) return 5;
  return Math.max(1, Math.min(20, Math.round(horizonYears)));
}

/**
 * Projects an instrument's EUR price forward by `yearOffset` years at a compound annual return.
 * Year offset 0 corresponds to `startYear` (current market price).
 */
export function projectInstrumentPrice(
  basePriceEur: number,
  annualGrowthRate: number,
  yearOffset: number
): number {
  if (yearOffset <= 0) {
    return basePriceEur;
  }
  const factor = Math.pow(1 + annualGrowthRate, yearOffset);
  return Math.max(0, basePriceEur * factor);
}

/**
 * Returns the 3 built-in scenario presets configured with the given horizon and expected return.
 */
export function getBuiltInScenarioPresets(
  horizonYears = 5,
  annualGrowthRate = 0.07
): ScenarioDefinition[] {
  const clampedHorizon = clampHorizon(horizonYears);
  return [
    {
      id: "preset-hold-baseline",
      name: "Hold Until Final Year (Baseline)",
      preset: "HOLD_BASELINE",
      horizonYears: clampedHorizon,
      annualGrowthRate,
      plannedTrades: [],
    },
    {
      id: "preset-annual-harvest",
      name: "Annual Tax-Gain Harvesting",
      preset: "ANNUAL_HARVEST",
      horizonYears: clampedHorizon,
      annualGrowthRate,
      plannedTrades: [],
    },
    {
      id: "preset-do-nothing-2026-sell-2027",
      name: "Do Nothing in 2026, Sell in 2027",
      preset: "DO_NOTHING_2026_SELL_2027",
      horizonYears: clampedHorizon,
      annualGrowthRate,
      plannedTrades: [],
    },
  ];
}
