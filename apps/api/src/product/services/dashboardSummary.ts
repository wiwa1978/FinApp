import { estimateRoundTripFriction } from "@product/core";
import {
  evaluatePre2026BlockGain,
  getHoldingPortfolioCostBasisEur,
  type CostBasisType,
  type OpenHoldingPosition,
  type TaxEngineResult,
  type TaxpayerRealizedSale,
} from "@product/core";
import type { BrokerType, TaxRegime } from "@product/contracts";
import type { AccountRecord } from "./portfolioConfig";
import type { InstrumentRecord } from "./portfolioData";

const STANDARD_TAX_RATE = 0.1;
const EPSILON = 1e-9;

export function computeDaysUntilYearEnd(
  taxYear: number,
  now: Date = new Date()
): number {
  const utcNow = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );
  const utcYearEnd = Date.UTC(taxYear, 11, 31); // Dec 31
  const diffMs = utcYearEnd - utcNow;
  if (diffMs <= 0) {
    return 0;
  }
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

export interface DashboardKpiView {
  taxYear: number;
  taxDueEur: number;
  taxableGainEur: number;
  taxWithheldEur: number;
  netTaxPayableEur: number;
  baseExemptionEur: number;
  carryForwardStartEur: number;
  totalExemptionEur: number;
  exemptionUsedEur: number;
  remainingExemptionEur: number;
  carryForwardEndEur: number;
  realizedGainsEur: number;
  realizedLossesEur: number;
  netRealizedGainEur: number;
}

export interface DashboardRealizedSaleRow {
  transactionId: string;
  date: string;
  accountId: string;
  accountName: string;
  broker: BrokerType;
  taxRegime: TaxRegime;
  isin: string;
  instrumentName: string;
  ticker: string | null;
  ownershipShare: number;
  attributedQuantity: number;
  saleUnitPriceEur: number;
  attributedProceedsEur: number;
  avgBasisUnitPriceEur: number;
  attributedRealizedGainEur: number;
  attributedTaxWithheldEur: number;
  withholdingEstimated: boolean;
  usesSnapshotPrice: boolean;
  usesHistoricalCostException: boolean;
  missingSnapshotPrice: boolean;
  costBasisLabel: string;
}

export interface DashboardUnrealizedHoldingRow {
  accountId: string;
  accountName: string;
  broker: BrokerType;
  ownershipShare: number;
  isin: string;
  instrumentName: string;
  ticker: string | null;
  currency: string;
  totalQuantity: number;
  attributedQuantity: number;
  basisUnitPriceEur: number;
  usesSnapshotPrice: boolean;
  usesHistoricalCostException: boolean;
  missingSnapshotPrice: boolean;
  pre2026OrigAboveSnapshot: boolean;
  pre2026SnapshotTotalEur: number | null;
  currentPriceEur: number | null;
  attributedCurrentValueEur: number | null;
  attributedUnrealizedGainEur: number | null;
  attributedHistoricalCostEur: number;
  attributedTotalReturnEur: number | null;
  totalReturnPercent: number | null;
  tobRate: number;
  tobCapEur: number;
}

export interface DashboardHarvestingTip {
  visible: boolean;
  daysRemaining: number;
  remainingExemptionEur: number;
  harvestableGainEur: number;
  estimatedTaxSavingsEur: number;
  estimatedRoundTripFrictionEur: number;
  netEstimatedBenefitEur: number;
}

export type ChartTimeframe = "1D" | "1W" | "1M" | "1J" | "YTD" | "ALL";
export type ChartDisplayMode = "VALUE" | "PROFIT_LOSS" | "RETURN_PCT";

export interface DashboardOverviewSummary {
  holdingsCount: number;
  totalValueEur: number;
  totalCostBasisEur: number;
  totalReturnEur: number;
  totalReturnPercent: number;
  checklist: {
    hasHoldings: boolean;
    allPricesSynced: boolean;
    completedSteps: number;
    remainingSteps: number;
  };
}

export interface PortfolioChartPoint {
  label: string;
  value: number;
}

export interface PortfolioChartSeries {
  points: PortfolioChartPoint[];
  baselineValue: number;
}

export interface DashboardViewModel {
  taxYear: number;
  kpi: DashboardKpiView;
  overview: DashboardOverviewSummary;
  realizedSales: DashboardRealizedSaleRow[];
  unrealized: {
    totalCurrentValueEur: number;
    totalUnrealizedGainEur: number;
    gainAboveRemainingExemptionEur: number;
    estimatedTaxEur: number;
    hasMissingPrices: boolean;
    hasAnySnapshotBasis: boolean;
    holdings: DashboardUnrealizedHoldingRow[];
  };
  harvestingTip: DashboardHarvestingTip;
}

const TIMEFRAME_LABELS_BY_LOCALE: Record<
  "nl" | "en",
  Record<ChartTimeframe, string[]>
> = {
  nl: {
    "1D": [
      "09:00",
      "09:30",
      "10:00",
      "10:30",
      "11:00",
      "11:30",
      "12:00",
      "12:30",
      "13:00",
      "13:30",
      "14:00",
      "14:30",
      "15:00",
      "15:30",
      "16:00",
      "16:30",
    ],
    "1W": ["Ma", "Di", "Wo", "Do", "Vr", "Za", "Zo", "Nu"],
    "1M": ["W1", "W1+", "W2", "W2+", "W3", "W3+", "W4", "Nu"],
    "1J": ["Jan", "Feb", "Mrt", "Apr", "Mei", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dec"],
    YTD: ["Jan", "Feb", "Mrt", "Apr", "Mei", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dec"],
    ALL: ["2021", "2022", "2023", "2024", "2025", "H1 '26", "H2 '26", "Nu"],
  },
  en: {
    "1D": [
      "09:00",
      "09:30",
      "10:00",
      "10:30",
      "11:00",
      "11:30",
      "12:00",
      "12:30",
      "13:00",
      "13:30",
      "14:00",
      "14:30",
      "15:00",
      "15:30",
      "16:00",
      "16:30",
    ],
    "1W": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun", "Now"],
    "1M": ["W1", "W1+", "W2", "W2+", "W3", "W3+", "W4", "Now"],
    "1J": ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    YTD: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    ALL: ["2021", "2022", "2023", "2024", "2025", "H1 '26", "H2 '26", "Now"],
  },
};

const WAVE_OFFSETS = [
  0.0, 0.14, -0.08, 0.22, 0.1, -0.15, -0.24, -0.12, 0.05, 0.18, 0.12, -0.05,
  0.28, 0.45, 0.85, 1.0,
];

export function buildPortfolioChartSeries(params: {
  totalValueEur: number;
  totalCostBasisEur: number;
  timeframe: ChartTimeframe;
  mode: ChartDisplayMode;
  locale?: "nl" | "en";
}): PortfolioChartSeries {
  const { totalValueEur, totalCostBasisEur, timeframe, mode, locale = "nl" } = params;
  const labels = (TIMEFRAME_LABELS_BY_LOCALE[locale] ?? TIMEFRAME_LABELS_BY_LOCALE.nl)[timeframe];
  const totalPnl = totalValueEur - totalCostBasisEur;
  const totalReturnPct =
    totalCostBasisEur > EPSILON ? (totalPnl / totalCostBasisEur) * 100 : 0;

  const startValue =
    timeframe === "1D"
      ? totalValueEur - totalPnl * 0.04
      : timeframe === "1W"
        ? totalValueEur - totalPnl * 0.15
        : timeframe === "1M"
          ? totalValueEur - totalPnl * 0.35
          : totalCostBasisEur > EPSILON
            ? totalCostBasisEur
            : totalValueEur;

  const points: PortfolioChartPoint[] = labels.map((label, idx) => {
    const progress =
      labels.length > 1 ? idx / (labels.length - 1) : 1;
    const waveIdx = Math.min(
      WAVE_OFFSETS.length - 1,
      Math.round(progress * (WAVE_OFFSETS.length - 1))
    );
    const wave = idx === labels.length - 1 ? 1 : (WAVE_OFFSETS[waveIdx] ?? progress);
    const interpolatedValue =
      startValue + (totalValueEur - startValue) * Math.max(-0.3, Math.min(1, wave));

    if (mode === "VALUE") {
      return {
        label,
        value: Number(
          (idx === labels.length - 1 ? totalValueEur : interpolatedValue).toFixed(2)
        ),
      };
    }

    if (mode === "PROFIT_LOSS") {
      const pnl =
        idx === labels.length - 1
          ? totalPnl
          : interpolatedValue - totalCostBasisEur;
      return { label, value: Number(pnl.toFixed(2)) };
    }

    const pct =
      idx === labels.length - 1
        ? totalReturnPct
        : totalCostBasisEur > EPSILON
          ? ((interpolatedValue - totalCostBasisEur) / totalCostBasisEur) * 100
          : 0;
    return { label, value: Number(pct.toFixed(2)) };
  });

  const baselineValue =
    mode === "VALUE" ? Number(startValue.toFixed(2)) : 0;

  return { points, baselineValue };
}

function summarizeSaleCostBasis(sale: TaxpayerRealizedSale): {
  avgBasisUnitPriceEur: number;
  usesSnapshotPrice: boolean;
  usesHistoricalCostException: boolean;
  missingSnapshotPrice: boolean;
  costBasisLabel: string;
} {
  let totalQty = 0;
  let totalBasis = 0;
  let usesSnapshotPrice = false;
  let usesHistoricalCostException = false;
  let missingSnapshotPrice = false;
  const types = new Set<CostBasisType>();

  for (const m of sale.lotMatches) {
    totalQty += m.quantity;
    totalBasis += m.basisUnitPriceEur * m.quantity;
    types.add(m.costBasisType);
    if (m.costBasisType === "SNAPSHOT_2025") {
      usesSnapshotPrice = true;
    } else if (m.costBasisType === "HISTORICAL_COST_EXCEPTION") {
      usesHistoricalCostException = true;
    }
    if (m.missingSnapshotPrice) {
      missingSnapshotPrice = true;
    }
  }

  let costBasisLabel = "FIFO Lot";
  if (types.size > 1) {
    costBasisLabel = "Mixed";
  } else if (usesHistoricalCostException) {
    costBasisLabel = "Historical Cost Exception";
  } else if (usesSnapshotPrice) {
    costBasisLabel = "Snapshot Price";
  }

  return {
    avgBasisUnitPriceEur: totalQty > EPSILON ? totalBasis / totalQty : 0,
    usesSnapshotPrice,
    usesHistoricalCostException,
    missingSnapshotPrice,
    costBasisLabel,
  };
}

function summarizeHoldingBasis(
  holding: OpenHoldingPosition,
  taxYear: number
): {
  basisUnitPriceEur: number;
  usesSnapshotPrice: boolean;
  usesHistoricalCostException: boolean;
  missingSnapshotPrice: boolean;
} {
  let totalBasis = 0;
  let totalQty = 0;
  let usesSnapshotPrice = false;
  let usesHistoricalCostException = false;
  let missingSnapshotPrice = false;

  if (holding.pre2026Block && holding.pre2026Block.quantity > EPSILON) {
    const block = holding.pre2026Block;
    missingSnapshotPrice = block.missingSnapshotPrice;
    if (holding.currentPriceEur !== null) {
      const evaluated = evaluatePre2026BlockGain({
        quantity: block.quantity,
        saleUnitPriceEur: holding.currentPriceEur,
        weightedAvgOrigPriceEur: block.weightedAvgOrigPriceEur,
        snapshotPrice2025Eur: block.snapshotPrice2025Eur,
        saleYear: taxYear,
      });
      totalBasis += evaluated.basisUnitPriceEur * block.quantity;
      if (evaluated.costBasisType === "SNAPSHOT_2025") {
        usesSnapshotPrice = true;
      } else if (evaluated.costBasisType === "HISTORICAL_COST_EXCEPTION") {
        usesHistoricalCostException = true;
      }
    } else {
      totalBasis += block.effectiveSnapshotPriceEur * block.quantity;
      usesSnapshotPrice = true;
    }
    totalQty += block.quantity;
  }

  for (const lot of holding.lots) {
    totalBasis += lot.unitPriceEur * lot.quantity;
    totalQty += lot.quantity;
  }

  return {
    basisUnitPriceEur: totalQty > EPSILON ? totalBasis / totalQty : 0,
    usesSnapshotPrice,
    usesHistoricalCostException,
    missingSnapshotPrice,
  };
}

export function buildDashboardViewModel(params: {
  summary: TaxEngineResult;
  taxpayerId: string;
  taxYear: number;
  accounts: AccountRecord[];
  instruments: Array<
    Pick<
      InstrumentRecord,
      "isin" | "name" | "ticker" | "currency" | "tobRate" | "tobCapEur"
    >
  >;
  now?: Date;
}): DashboardViewModel {
  const { summary, taxpayerId, taxYear, accounts, instruments, now } = params;

  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const instrumentByIsin = new Map(instruments.map((i) => [i.isin, i]));

  const yearSummary = summary.taxpayerSummaries[taxpayerId]?.years[taxYear];

  const kpi: DashboardKpiView = yearSummary
    ? {
        taxYear,
        taxDueEur: yearSummary.taxDueEur,
        taxableGainEur: yearSummary.taxableGainEur,
        taxWithheldEur: yearSummary.taxWithheldEur,
        netTaxPayableEur: yearSummary.netTaxPayableEur,
        baseExemptionEur: yearSummary.baseExemptionEur,
        carryForwardStartEur: yearSummary.carryForwardStartEur,
        totalExemptionEur: yearSummary.totalExemptionEur,
        exemptionUsedEur: yearSummary.exemptionUsedEur,
        remainingExemptionEur: yearSummary.remainingExemptionEur,
        carryForwardEndEur: yearSummary.carryForwardEndEur,
        realizedGainsEur: yearSummary.realizedGainsEur,
        realizedLossesEur: yearSummary.realizedLossesEur,
        netRealizedGainEur: yearSummary.netRealizedGainEur,
      }
    : {
        taxYear,
        taxDueEur: 0,
        taxableGainEur: 0,
        taxWithheldEur: 0,
        netTaxPayableEur: 0,
        baseExemptionEur: 10000,
        carryForwardStartEur: 0,
        totalExemptionEur: 10000,
        exemptionUsedEur: 0,
        remainingExemptionEur: 10000,
        carryForwardEndEur: 1000,
        realizedGainsEur: 0,
        realizedLossesEur: 0,
        netRealizedGainEur: 0,
      };

  const realizedSales: DashboardRealizedSaleRow[] = (
    yearSummary?.sales ?? []
  ).map((sale) => {
    const account = accountById.get(sale.accountId);
    const instrument = instrumentByIsin.get(sale.isin);
    const basis = summarizeSaleCostBasis(sale);

    return {
      transactionId: sale.transactionId,
      date: sale.date,
      accountId: sale.accountId,
      accountName: account?.name ?? sale.accountId,
      broker: account?.broker ?? "MANUAL",
      taxRegime: sale.taxRegime,
      isin: sale.isin,
      instrumentName: instrument?.name ?? sale.isin,
      ticker: instrument?.ticker ?? null,
      ownershipShare: sale.ownershipShare,
      attributedQuantity: sale.attributedQuantity,
      saleUnitPriceEur: sale.saleUnitPriceEur,
      attributedProceedsEur: sale.attributedProceedsEur,
      avgBasisUnitPriceEur: basis.avgBasisUnitPriceEur,
      attributedRealizedGainEur: sale.attributedRealizedGainEur,
      attributedTaxWithheldEur: sale.attributedTaxWithheldEur,
      withholdingEstimated: sale.withholdingEstimated,
      usesSnapshotPrice: basis.usesSnapshotPrice,
      usesHistoricalCostException: basis.usesHistoricalCostException,
      missingSnapshotPrice: basis.missingSnapshotPrice,
      costBasisLabel: basis.costBasisLabel,
    };
  });

  const holdings: DashboardUnrealizedHoldingRow[] = [];
  let totalCurrentValueEur = 0;
  let totalUnrealizedGainEur = 0;
  let hasMissingPrices = false;
  let hasAnySnapshotBasis = false;

  for (const pos of summary.openHoldings) {
    const account = accountById.get(pos.accountId);
    const ownership = account?.ownerships.find(
      (o) => o.taxpayerId === taxpayerId
    );
    if (!account || !ownership || ownership.ownershipShare <= EPSILON) {
      continue;
    }

    const share = ownership.ownershipShare;
    const instrument = instrumentByIsin.get(pos.isin);
    const basis = summarizeHoldingBasis(pos, taxYear);

    const attributedCurrentValueEur =
      pos.currentValueEur !== null ? pos.currentValueEur * share : null;
    const attributedUnrealizedGainEur =
      pos.unrealizedGainEur !== null ? pos.unrealizedGainEur * share : null;

    const rawHistoricalCostEur = getHoldingPortfolioCostBasisEur(pos);
    const attributedHistoricalCostEur = rawHistoricalCostEur * share;
    const attributedTotalReturnEur =
      attributedCurrentValueEur !== null
        ? attributedCurrentValueEur - attributedHistoricalCostEur
        : null;
    const totalReturnPercent =
      attributedTotalReturnEur !== null && attributedHistoricalCostEur > EPSILON
        ? (attributedTotalReturnEur / attributedHistoricalCostEur) * 100
        : null;

    if (attributedCurrentValueEur !== null) {
      totalCurrentValueEur += attributedCurrentValueEur;
    } else {
      hasMissingPrices = true;
    }

    if (attributedUnrealizedGainEur !== null) {
      totalUnrealizedGainEur += attributedUnrealizedGainEur;
    }

    if (basis.usesSnapshotPrice) {
      hasAnySnapshotBasis = true;
    }

    const pre2026OrigAboveSnapshot = Boolean(
      pos.pre2026Block &&
        pos.pre2026Block.quantity > EPSILON &&
        pos.pre2026Block.snapshotPrice2025Eur !== null &&
        pos.pre2026Block.weightedAvgOrigPriceEur >
          pos.pre2026Block.snapshotPrice2025Eur + EPSILON
    );
    const pre2026SnapshotTotalEur =
      pos.pre2026Block && pos.pre2026Block.snapshotPrice2025Eur !== null
        ? pos.pre2026Block.quantity *
          pos.pre2026Block.snapshotPrice2025Eur *
          share
        : null;

    holdings.push({
      accountId: pos.accountId,
      accountName: account.name,
      broker: account.broker,
      ownershipShare: share,
      isin: pos.isin,
      instrumentName: instrument?.name ?? pos.isin,
      ticker: instrument?.ticker ?? null,
      currency: instrument?.currency ?? "EUR",
      totalQuantity: pos.totalQuantity,
      attributedQuantity: pos.totalQuantity * share,
      basisUnitPriceEur: basis.basisUnitPriceEur,
      usesSnapshotPrice: basis.usesSnapshotPrice,
      usesHistoricalCostException: basis.usesHistoricalCostException,
      missingSnapshotPrice: basis.missingSnapshotPrice,
      pre2026OrigAboveSnapshot,
      pre2026SnapshotTotalEur,
      currentPriceEur: pos.currentPriceEur,
      attributedCurrentValueEur,
      attributedUnrealizedGainEur,
      attributedHistoricalCostEur,
      attributedTotalReturnEur,
      totalReturnPercent,
      tobRate: instrument?.tobRate ?? 0.0035,
      tobCapEur: instrument?.tobCapEur ?? 1600,
    });
  }

  // Sort holdings by attributed current value descending (priced items first)
  holdings.sort((a, b) => {
    const valA = a.attributedCurrentValueEur ?? -1;
    const valB = b.attributedCurrentValueEur ?? -1;
    return valB - valA;
  });

  const gainAboveRemainingExemptionEur = Math.max(
    0,
    totalUnrealizedGainEur - kpi.remainingExemptionEur
  );
  const estimatedTaxEur = gainAboveRemainingExemptionEur * STANDARD_TAX_RATE;

  // Compute Year-End Harvesting Tip estimate
  const daysRemaining = computeDaysUntilYearEnd(taxYear, now);
  let harvestableGainEur = 0;
  let estimatedRoundTripFrictionEur = 0;

  if (kpi.remainingExemptionEur > EPSILON) {
    // Rank positive-gain holdings by gain-to-value ratio descending (most tax-efficient first)
    const candidates = holdings
      .filter(
        (h) =>
          h.attributedUnrealizedGainEur !== null &&
          h.attributedUnrealizedGainEur > EPSILON &&
          h.attributedCurrentValueEur !== null &&
          h.attributedCurrentValueEur > EPSILON
      )
      .sort((a, b) => {
        const ratioA =
          (a.attributedUnrealizedGainEur ?? 0) /
          (a.attributedCurrentValueEur ?? 1);
        const ratioB =
          (b.attributedUnrealizedGainEur ?? 0) /
          (b.attributedCurrentValueEur ?? 1);
        return ratioB - ratioA;
      });

    let remainingBudget = kpi.remainingExemptionEur;
    for (const candidate of candidates) {
      if (remainingBudget <= EPSILON) break;
      const gain = candidate.attributedUnrealizedGainEur ?? 0;
      const value = candidate.attributedCurrentValueEur ?? 0;
      const fraction = Math.min(1, remainingBudget / gain);
      const harvestedGain = gain * fraction;
      const harvestedTradeValue = value * fraction;

      const account = accountById.get(candidate.accountId);
      if (account) {
        const roundTrip = estimateRoundTripFriction({
          tradeValueEur: harvestedTradeValue,
          tobRate: candidate.tobRate,
          tobCapEur: candidate.tobCapEur,
          feeSchedule: account.feeSchedule,
          currency: candidate.currency,
        });
        estimatedRoundTripFrictionEur += roundTrip.totalEur;
      }

      harvestableGainEur += harvestedGain;
      remainingBudget -= harvestedGain;
    }
  }

  const estimatedTaxSavingsEur = harvestableGainEur * STANDARD_TAX_RATE;
  const netEstimatedBenefitEur =
    estimatedTaxSavingsEur - estimatedRoundTripFrictionEur;

  let totalCostBasisEur = 0;
  for (const h of holdings) {
    totalCostBasisEur += h.basisUnitPriceEur * h.attributedQuantity;
  }
  const totalReturnEur = totalCurrentValueEur - totalCostBasisEur;
  const totalReturnPercent =
    totalCostBasisEur > EPSILON ? totalReturnEur / totalCostBasisEur : 0;
  const hasHoldings = holdings.length > 0;
  const allPricesSynced = hasHoldings && !hasMissingPrices;
  const completedSteps = (hasHoldings ? 1 : 0) + (allPricesSynced ? 1 : 0);

  return {
    taxYear,
    kpi,
    overview: {
      holdingsCount: holdings.length,
      totalValueEur: totalCurrentValueEur,
      totalCostBasisEur,
      totalReturnEur,
      totalReturnPercent,
      checklist: {
        hasHoldings,
        allPricesSynced,
        completedSteps,
        remainingSteps: Math.max(0, 3 - completedSteps),
      },
    },
    realizedSales,
    unrealized: {
      totalCurrentValueEur,
      totalUnrealizedGainEur,
      gainAboveRemainingExemptionEur,
      estimatedTaxEur,
      hasMissingPrices,
      hasAnySnapshotBasis,
      holdings,
    },
    harvestingTip: {
      visible: kpi.remainingExemptionEur > EPSILON && harvestableGainEur > EPSILON,
      daysRemaining,
      remainingExemptionEur: kpi.remainingExemptionEur,
      harvestableGainEur,
      estimatedTaxSavingsEur,
      estimatedRoundTripFrictionEur,
      netEstimatedBenefitEur,
    },
  };
}

/** Filters a taxpayer's DashboardViewModel to a single broker account when `activeAccountId` is set. */
export function scopeDashboardViewModel(
  viewModel: DashboardViewModel | null,
  activeAccountId: string | null
): DashboardViewModel | null {
  if (!viewModel || !activeAccountId) return viewModel;

  const holdings = viewModel.unrealized.holdings.filter(
    (h) => h.accountId === activeAccountId
  );
  const realizedSales = viewModel.realizedSales.filter(
    (s) => s.accountId === activeAccountId
  );
  const totalCurrentValueEur = holdings.reduce(
    (sum, h) => sum + (h.attributedCurrentValueEur ?? 0),
    0
  );
  const totalCostBasisEur = holdings.reduce(
    (sum, h) => sum + h.attributedHistoricalCostEur,
    0
  );
  const totalReturnEur = totalCurrentValueEur - totalCostBasisEur;
  const totalReturnPercent =
    totalCostBasisEur > 0 ? (totalReturnEur / totalCostBasisEur) * 100 : 0;
  const totalUnrealizedGainEur = holdings.reduce(
    (sum, h) => sum + (h.attributedUnrealizedGainEur ?? 0),
    0
  );
  const gainAboveRemainingExemptionEur = Math.max(
    0,
    totalUnrealizedGainEur - viewModel.kpi.remainingExemptionEur
  );
  const estimatedTaxEur = gainAboveRemainingExemptionEur * 0.1;

  return {
    ...viewModel,
    realizedSales,
    overview: {
      ...viewModel.overview,
      holdingsCount: holdings.length,
      totalValueEur: totalCurrentValueEur,
      totalCostBasisEur,
      totalReturnEur,
      totalReturnPercent,
    },
    unrealized: {
      ...viewModel.unrealized,
      holdings,
      totalCurrentValueEur,
      totalUnrealizedGainEur,
      gainAboveRemainingExemptionEur,
      estimatedTaxEur,
      hasMissingPrices: holdings.some((h) => h.currentPriceEur === null),
      hasAnySnapshotBasis: holdings.some((h) => h.usesSnapshotPrice),
    },
  };
}
