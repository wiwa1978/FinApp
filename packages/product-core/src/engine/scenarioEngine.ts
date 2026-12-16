import {
  calculateTaxSummary,
  createEmptyTaxpayerYearSummary,
  type OpenHoldingPosition,
  type TaxEngineTaxpayer,
  type TaxEngineTaxProfile,
  type TaxEngineTransaction,
  type TaxpayerYearSummary,
} from "../engine/taxEngine";
import {
  estimateRoundTripFriction,
  estimateSingleLegFriction,
  runTaxGainHarvesting,
  type OptimizerAccount,
  type OptimizerInstrument,
} from "../engine/optimizer";

const EPSILON = 1e-9;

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

function clampHorizon(horizonYears: number): number {
  if (!Number.isFinite(horizonYears)) return 5;
  return Math.max(1, Math.min(20, Math.round(horizonYears)));
}

function resolveBasePrices(
  instruments: OptimizerInstrument[],
  transactions: TaxEngineTransaction[]
): {
  basePrices: Map<string, number>;
  missingPriceIsins: string[];
} {
  const lastTxPriceByIsin = new Map<string, { date: string; price: number }>();
  for (const tx of transactions) {
    if (tx.unitPriceEur > EPSILON) {
      const prev = lastTxPriceByIsin.get(tx.isin);
      if (!prev || tx.date >= prev.date) {
        lastTxPriceByIsin.set(tx.isin, {
          date: tx.date,
          price: tx.unitPriceEur,
        });
      }
    }
  }

  const basePrices = new Map<string, number>();
  const missingPriceSet = new Set<string>();

  for (const inst of instruments) {
    if (inst.currentPriceEur !== null && inst.currentPriceEur !== undefined && inst.currentPriceEur > EPSILON) {
      basePrices.set(inst.isin, inst.currentPriceEur);
    } else if (inst.snapshotPrice2025Eur !== null && inst.snapshotPrice2025Eur > EPSILON) {
      basePrices.set(inst.isin, inst.snapshotPrice2025Eur);
    } else {
      const fallback = lastTxPriceByIsin.get(inst.isin);
      if (fallback && fallback.price > EPSILON) {
        basePrices.set(inst.isin, fallback.price);
      } else {
        missingPriceSet.add(inst.isin);
      }
    }
  }

  return {
    basePrices,
    missingPriceIsins: Array.from(missingPriceSet).sort(),
  };
}

function getOwnershipShare(
  account: OptimizerAccount,
  taxpayerId: string
): number {
  const ownership = account.ownerships.find((o) => o.taxpayerId === taxpayerId);
  return ownership ? ownership.ownershipShare : 0;
}

function getProjectedInstruments(
  instruments: OptimizerInstrument[],
  basePrices: Map<string, number>,
  annualGrowthRate: number,
  yearOffset: number
): OptimizerInstrument[] {
  return instruments.map((inst) => {
    const basePrice = basePrices.get(inst.isin);
    const projected =
      basePrice !== undefined
        ? projectInstrumentPrice(basePrice, annualGrowthRate, yearOffset)
        : null;
    return {
      ...inst,
      currentPriceEur: projected,
    };
  });
}

function computeAttributedPortfolioValue(
  openHoldings: OpenHoldingPosition[],
  accountById: Map<string, OptimizerAccount>,
  projectedPriceByIsin: Map<string, number>,
  taxpayerId: string
): number {
  let total = 0;
  for (const holding of openHoldings) {
    if (holding.totalQuantity <= EPSILON) continue;
    const account = accountById.get(holding.accountId);
    if (!account) continue;
    const share = getOwnershipShare(account, taxpayerId);
    if (share <= EPSILON) continue;
    const price = projectedPriceByIsin.get(holding.isin);
    if (price === undefined || price <= EPSILON) continue;
    total += holding.totalQuantity * price * share;
  }
  return total;
}

function findOpenQuantity(
  openHoldings: OpenHoldingPosition[],
  accountId: string,
  isin: string
): number {
  const holding = openHoldings.find(
    (h) => h.accountId === accountId && h.isin === isin
  );
  return holding ? holding.totalQuantity : 0;
}

function getYearSummaryOrDefault(
  taxpayerSummaries: Record<string, { years: Record<number, TaxpayerYearSummary> }>,
  taxpayerId: string,
  year: number,
  profile?: TaxEngineTaxProfile
): TaxpayerYearSummary {
  const summary = taxpayerSummaries[taxpayerId]?.years[year];
  if (summary) return summary;
  return createEmptyTaxpayerYearSummary(taxpayerId, year, profile);
}

/**
 * Runs a single multi-year scenario simulation on a cloned copy of the portfolio.
 * Never mutates input arrays.
 */
export function runScenario(
  input: ScenarioEngineInput,
  definition: ScenarioDefinition
): ScenarioResult {
  const horizonYears = clampHorizon(definition.horizonYears);
  const startYear = input.startYear;
  const endYear = startYear + horizonYears - 1;
  const normalizedDef: ScenarioDefinition = {
    ...definition,
    horizonYears,
  };

  const accountById = new Map(input.accounts.map((a) => [a.id, a]));
  const instrumentByIsin = new Map(input.instruments.map((i) => [i.isin, i]));
  const { basePrices, missingPriceIsins } = resolveBasePrices(
    input.instruments,
    input.transactions
  );

  // Clone base transactions so scenario simulation is completely non-destructive
  const simTransactions: TaxEngineTransaction[] = input.transactions.map((t) => ({
    ...t,
  }));

  const yearMetricsList: ScenarioYearMetrics[] = [];
  let cumulativeTradeCashEur = 0;
  let cumulativeAnnualTaxEur = 0;
  let cumulativeAnnualFrictionEur = 0;
  let synthCounter = 0;

  for (let offset = 0; offset < horizonYears; offset++) {
    const year = startYear + offset;
    const projectedInstruments = getProjectedInstruments(
      input.instruments,
      basePrices,
      normalizedDef.annualGrowthRate,
      offset
    );
    const projectedPriceByIsin = new Map<string, number>();
    for (const inst of projectedInstruments) {
      if (inst.currentPriceEur !== null && inst.currentPriceEur !== undefined) {
        projectedPriceByIsin.set(inst.isin, inst.currentPriceEur);
      }
    }

    // Evaluate portfolio state as of December of `year` BEFORE scenario trades in `year`
    const preTradeTax = calculateTaxSummary({
      taxpayers: input.taxpayers,
      taxProfiles: input.taxProfiles,
      accounts: input.accounts,
      instruments: projectedInstruments,
      transactions: simTransactions,
      targetYear: year,
      asOfYear: year,
    });

    const preYearSummary = getYearSummaryOrDefault(
      preTradeTax.taxpayerSummaries,
      input.taxpayerId,
      year
    );

    const executedTrades: ExecutedScenarioTrade[] = [];
    let yearFrictionEur = 0;

    // Determine trades to execute in `year` based on preset or custom plan.
    // For ANNUAL_HARVEST, skip endYear because terminal liquidation on `${endYear}-12-31`
    // already sells all remaining shares and utilizes endYear's Annual Exemption.
    const shouldRunHarvest =
      (normalizedDef.preset === "ANNUAL_HARVEST" && year < endYear) ||
      (normalizedDef.preset === "DO_NOTHING_2026_SELL_2027" &&
        year === startYear + 1);

    if (shouldRunHarvest) {
      const plan = runTaxGainHarvesting({
        taxpayerId: input.taxpayerId,
        taxYear: year,
        yearSummary: preYearSummary,
        openHoldings: preTradeTax.openHoldings,
        accounts: input.accounts,
        instruments: projectedInstruments,
      });

      for (const action of plan.actions) {
        if (action.quantity <= EPSILON) continue;

        // SELL on Dec 15, REBUY on Dec 16 so FIFO consumes old Pre-2026 Block / Lot first
        simTransactions.push({
          id: `sim-${normalizedDef.id}-${year}-sell-${++synthCounter}`,
          accountId: action.accountId,
          isin: action.isin,
          type: "SELL",
          date: `${year}-12-15`,
          quantity: action.quantity,
          unitPriceEur: action.unitPriceEur,
        });
        simTransactions.push({
          id: `sim-${normalizedDef.id}-${year}-buy-${++synthCounter}`,
          accountId: action.accountId,
          isin: action.isin,
          type: "BUY",
          date: `${year}-12-16`,
          quantity: action.quantity,
          unitPriceEur: action.unitPriceEur,
        });

        yearFrictionEur += action.frictionCostEur;
        executedTrades.push({
          year,
          accountId: action.accountId,
          accountName: action.accountName,
          isin: action.isin,
          instrumentName: action.instrumentName,
          action: "SELL_AND_REBUY",
          quantity: action.quantity,
          unitPriceEur: action.unitPriceEur,
          priceOverridden: false,
          ownershipShare: action.ownershipShare,
          grossValueEur: action.proceedsEur,
          frictionCostEur: action.frictionCostEur,
        });
      }
    } else if (normalizedDef.preset === "CUSTOM") {
      const plannedForYear = normalizedDef.plannedTrades.filter(
        (t) => t.year === year && t.quantity > EPSILON
      );

      // Track available open quantities dynamically across multiple planned trades in the same year
      const openQtyByKey = new Map<string, number>();
      for (const h of preTradeTax.openHoldings) {
        openQtyByKey.set(`${h.accountId}::${h.isin}`, h.totalQuantity);
      }

      for (const trade of plannedForYear) {
        const account = accountById.get(trade.accountId);
        const inst = instrumentByIsin.get(trade.isin);
        if (!account || !inst) continue;

        const ownershipShare = getOwnershipShare(account, input.taxpayerId);
        if (ownershipShare <= EPSILON) continue;

        const hasOverride =
          trade.overrideUnitPriceEur !== null &&
          trade.overrideUnitPriceEur !== undefined &&
          Number.isFinite(trade.overrideUnitPriceEur) &&
          trade.overrideUnitPriceEur > EPSILON;

        const projectedPrice = projectedPriceByIsin.get(trade.isin);
        const unitPriceEur = hasOverride
          ? (trade.overrideUnitPriceEur as number)
          : projectedPrice;

        if (unitPriceEur === undefined || unitPriceEur <= EPSILON) {
          continue;
        }

        const key = `${trade.accountId}::${trade.isin}`;
        const availableQty = openQtyByKey.get(key) ?? 0;

        if (trade.action === "SELL" || trade.action === "SELL_AND_REBUY") {
          const execQty = Math.min(trade.quantity, availableQty);
          if (execQty <= EPSILON) continue;

          const accountTradeValueEur = execQty * unitPriceEur;
          const grossValueEur = accountTradeValueEur * ownershipShare;

          if (trade.action === "SELL_AND_REBUY") {
            const roundTrip = estimateRoundTripFriction({
              tradeValueEur: accountTradeValueEur,
              feeSchedule: account.feeSchedule,
              tobRate: inst.tobRate,
              tobCapEur: inst.tobCapEur,
              currency: inst.currency,
            });
            const attributedFriction = roundTrip.totalEur * ownershipShare;
            yearFrictionEur += attributedFriction;

            simTransactions.push({
              id: `sim-${normalizedDef.id}-${year}-sell-${++synthCounter}`,
              accountId: trade.accountId,
              isin: trade.isin,
              type: "SELL",
              date: `${year}-12-15`,
              quantity: execQty,
              unitPriceEur,
            });
            simTransactions.push({
              id: `sim-${normalizedDef.id}-${year}-buy-${++synthCounter}`,
              accountId: trade.accountId,
              isin: trade.isin,
              type: "BUY",
              date: `${year}-12-16`,
              quantity: execQty,
              unitPriceEur,
            });

            // Quantity held unchanged after SELL_AND_REBUY, cashflow neutral (except friction)
            executedTrades.push({
              year,
              accountId: account.id,
              accountName: account.name,
              isin: inst.isin,
              instrumentName: inst.name,
              action: "SELL_AND_REBUY",
              quantity: execQty,
              unitPriceEur,
              priceOverridden: hasOverride,
              ownershipShare,
              grossValueEur,
              frictionCostEur: attributedFriction,
            });
          } else {
            const singleLeg = estimateSingleLegFriction({
              tradeValueEur: accountTradeValueEur,
              feeSchedule: account.feeSchedule,
              tobRate: inst.tobRate,
              tobCapEur: inst.tobCapEur,
              currency: inst.currency,
            });
            const attributedFriction = singleLeg.totalEur * ownershipShare;
            yearFrictionEur += attributedFriction;
            cumulativeTradeCashEur += grossValueEur;
            openQtyByKey.set(key, Math.max(0, availableQty - execQty));

            simTransactions.push({
              id: `sim-${normalizedDef.id}-${year}-sell-${++synthCounter}`,
              accountId: trade.accountId,
              isin: trade.isin,
              type: "SELL",
              date: `${year}-12-15`,
              quantity: execQty,
              unitPriceEur,
            });

            executedTrades.push({
              year,
              accountId: account.id,
              accountName: account.name,
              isin: inst.isin,
              instrumentName: inst.name,
              action: "SELL",
              quantity: execQty,
              unitPriceEur,
              priceOverridden: hasOverride,
              ownershipShare,
              grossValueEur,
              frictionCostEur: attributedFriction,
            });
          }
        } else if (trade.action === "BUY") {
          const execQty = trade.quantity;
          const accountTradeValueEur = execQty * unitPriceEur;
          const grossValueEur = accountTradeValueEur * ownershipShare;
          const singleLeg = estimateSingleLegFriction({
            tradeValueEur: accountTradeValueEur,
            feeSchedule: account.feeSchedule,
            tobRate: inst.tobRate,
            tobCapEur: inst.tobCapEur,
            currency: inst.currency,
          });
          const attributedFriction = singleLeg.totalEur * ownershipShare;
          yearFrictionEur += attributedFriction;
          cumulativeTradeCashEur -= grossValueEur;
          openQtyByKey.set(key, availableQty + execQty);

          simTransactions.push({
            id: `sim-${normalizedDef.id}-${year}-buy-${++synthCounter}`,
            accountId: trade.accountId,
            isin: trade.isin,
            type: "BUY",
            date: `${year}-12-15`,
            quantity: execQty,
            unitPriceEur,
          });

          executedTrades.push({
            year,
            accountId: account.id,
            accountName: account.name,
            isin: inst.isin,
            instrumentName: inst.name,
            action: "BUY",
            quantity: execQty,
            unitPriceEur,
            priceOverridden: hasOverride,
            ownershipShare,
            grossValueEur,
            frictionCostEur: attributedFriction,
          });
        }
      }
    }

    // Recompute tax summary after executing year's trades
    const postTradeTax =
      executedTrades.length > 0
        ? calculateTaxSummary({
            taxpayers: input.taxpayers,
            taxProfiles: input.taxProfiles,
            accounts: input.accounts,
            instruments: projectedInstruments,
            transactions: simTransactions,
            targetYear: year,
            asOfYear: year,
          })
        : preTradeTax;

    const postYearSummary = getYearSummaryOrDefault(
      postTradeTax.taxpayerSummaries,
      input.taxpayerId,
      year
    );

    cumulativeAnnualTaxEur += postYearSummary.taxDueEur;
    cumulativeAnnualFrictionEur += yearFrictionEur;

    const endOfYearPortfolioValueEur = computeAttributedPortfolioValue(
      postTradeTax.openHoldings,
      accountById,
      projectedPriceByIsin,
      input.taxpayerId
    );

    const endOfYearCashEur =
      cumulativeTradeCashEur -
      cumulativeAnnualTaxEur -
      cumulativeAnnualFrictionEur;

    yearMetricsList.push({
      year,
      baseExemptionEur: postYearSummary.baseExemptionEur,
      carryForwardStartEur: postYearSummary.carryForwardStartEur,
      totalExemptionEur: postYearSummary.totalExemptionEur,
      exemptionUsedEur: postYearSummary.exemptionUsedEur,
      remainingExemptionEur: postYearSummary.remainingExemptionEur,
      carryForwardEndEur: postYearSummary.carryForwardEndEur,
      realizedGainsEur: postYearSummary.realizedGainsEur,
      realizedLossesEur: postYearSummary.realizedLossesEur,
      netRealizedGainEur: postYearSummary.netRealizedGainEur,
      taxDueEur: postYearSummary.taxDueEur,
      frictionCostEur: yearFrictionEur,
      tradesExecutedCount: executedTrades.length,
      executedTrades,
      endOfYearPortfolioValueEur,
      endOfYearCashEur,
    });
  }

  // --- Terminal Liquidation at horizon end (`endYear-12-31`) ---
  const endOffset = horizonYears - 1;
  const endProjectedInstruments = getProjectedInstruments(
    input.instruments,
    basePrices,
    normalizedDef.annualGrowthRate,
    endOffset
  );
  const endProjectedPriceByIsin = new Map<string, number>();
  for (const inst of endProjectedInstruments) {
    if (inst.currentPriceEur !== null && inst.currentPriceEur !== undefined) {
      endProjectedPriceByIsin.set(inst.isin, inst.currentPriceEur);
    }
  }

  const preTerminalTax = calculateTaxSummary({
    taxpayers: input.taxpayers,
    taxProfiles: input.taxProfiles,
    accounts: input.accounts,
    instruments: endProjectedInstruments,
    transactions: simTransactions,
    targetYear: endYear,
    asOfYear: endYear,
  });

  const preTerminalEndSummary = getYearSummaryOrDefault(
    preTerminalTax.taxpayerSummaries,
    input.taxpayerId,
    endYear
  );

  const terminalTransactions: TaxEngineTransaction[] = [...simTransactions];
  let terminalGrossPortfolioValueEur = 0;
  let terminalLiquidationFrictionEur = 0;
  let hasTerminalSells = false;

  for (const holding of preTerminalTax.openHoldings) {
    if (holding.totalQuantity <= EPSILON) continue;
    const account = accountById.get(holding.accountId);
    const inst = instrumentByIsin.get(holding.isin);
    if (!account || !inst) continue;

    const ownershipShare = getOwnershipShare(account, input.taxpayerId);
    if (ownershipShare <= EPSILON) continue;

    const terminalPrice = endProjectedPriceByIsin.get(holding.isin);
    if (terminalPrice === undefined || terminalPrice <= EPSILON) continue;

    const accountTradeValueEur = holding.totalQuantity * terminalPrice;
    terminalGrossPortfolioValueEur += accountTradeValueEur * ownershipShare;

    const sellFriction = estimateSingleLegFriction({
      tradeValueEur: accountTradeValueEur,
      feeSchedule: account.feeSchedule,
      tobRate: inst.tobRate,
      tobCapEur: inst.tobCapEur,
      currency: inst.currency,
    });
    terminalLiquidationFrictionEur += sellFriction.totalEur * ownershipShare;

    terminalTransactions.push({
      id: `sim-${normalizedDef.id}-terminal-sell-${++synthCounter}`,
      accountId: holding.accountId,
      isin: holding.isin,
      type: "SELL",
      date: `${endYear}-12-31`,
      quantity: holding.totalQuantity,
      unitPriceEur: terminalPrice,
    });
    hasTerminalSells = true;
  }

  const postTerminalTax = hasTerminalSells
    ? calculateTaxSummary({
        taxpayers: input.taxpayers,
        taxProfiles: input.taxProfiles,
        accounts: input.accounts,
        instruments: endProjectedInstruments,
        transactions: terminalTransactions,
        targetYear: endYear,
        asOfYear: endYear,
      })
    : preTerminalTax;

  const postTerminalEndSummary = getYearSummaryOrDefault(
    postTerminalTax.taxpayerSummaries,
    input.taxpayerId,
    endYear
  );

  const terminalLiquidationTaxEur = Math.max(
    0,
    postTerminalEndSummary.taxDueEur - preTerminalEndSummary.taxDueEur
  );
  const terminalUnrealizedGainEur =
    postTerminalEndSummary.netRealizedGainEur -
    preTerminalEndSummary.netRealizedGainEur;

  const totalExemptionUsedEur = yearMetricsList.reduce(
    (sum, y) => sum + y.exemptionUsedEur,
    0
  );
  const endingCarryForwardEur =
    yearMetricsList.length > 0
      ? yearMetricsList[yearMetricsList.length - 1]!.carryForwardEndEur
      : 0;
  const totalLifetimeTaxEur = cumulativeAnnualTaxEur + terminalLiquidationTaxEur;
  const totalLifetimeFrictionEur =
    cumulativeAnnualFrictionEur + terminalLiquidationFrictionEur;
  const totalLifetimeCostEur = totalLifetimeTaxEur + totalLifetimeFrictionEur;
  const endingCashEur =
    cumulativeTradeCashEur -
    cumulativeAnnualTaxEur -
    cumulativeAnnualFrictionEur;

  const totalNetWealthEur =
    terminalGrossPortfolioValueEur +
    cumulativeTradeCashEur -
    totalLifetimeTaxEur -
    totalLifetimeFrictionEur;

  return {
    scenario: normalizedDef,
    startYear,
    endYear,
    years: yearMetricsList,
    terminal: {
      year: endYear,
      grossPortfolioValueEur: terminalGrossPortfolioValueEur,
      unrealizedGainEur: terminalUnrealizedGainEur,
      terminalLiquidationTaxEur,
      terminalLiquidationFrictionEur,
    },
    totals: {
      totalExemptionUsedEur,
      endingCarryForwardEur,
      totalAnnualTaxPaidEur: cumulativeAnnualTaxEur,
      totalAnnualFrictionPaidEur: cumulativeAnnualFrictionEur,
      terminalLiquidationTaxEur,
      terminalLiquidationFrictionEur,
      totalLifetimeTaxEur,
      totalLifetimeFrictionEur,
      totalLifetimeCostEur,
      endingCashEur,
      totalNetWealthEur,
    },
    missingPriceIsins,
  };
}

/**
 * Runs 1..N scenarios side-by-side on the same cloned portfolio and identifies
 * the strategy maximizing Total Net Wealth at horizon end.
 */
export function compareScenarios(
  input: ScenarioEngineInput,
  definitions: ScenarioDefinition[]
): ScenarioComparisonResult {
  const results = definitions.map((def) => runScenario(input, def));
  let bestScenarioId: string | null = null;
  let bestWealth = -Infinity;

  for (const res of results) {
    if (res.totals.totalNetWealthEur > bestWealth) {
      bestWealth = res.totals.totalNetWealthEur;
      bestScenarioId = res.scenario.id;
    }
  }

  return {
    taxpayerId: input.taxpayerId,
    startYear: input.startYear,
    scenarios: results,
    bestScenarioId,
  };
}

// Re-export helper for consumers checking open quantity
export { findOpenQuantity };
