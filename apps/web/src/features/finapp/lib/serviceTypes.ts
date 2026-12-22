export type {
  ChartDisplayMode,
  ChartTimeframe,
  InstrumentMetadataRecord,
} from "@product/contracts";

import type {
  AssetType,
  BrokerFeeSchedule,
  BrokerType,
  ChartDisplayMode,
  ChartTimeframe,
  ColorThemeId,
  TaxRegime,
  TransactionType,
} from "@product/contracts";
import type {
  FrictionBreakdown,
  ParsedTransaction,
  ScenarioDefinition,
  SimulationDelta,
  TaxEngineResult,
} from "@product/core";

export type OtherWealthCategory =
  | "PENSION_SAVINGS"
  | "SAVINGS_ACCOUNT"
  | "BONDS"
  | "COMMODITIES"
  | "REAL_ESTATE"
  | "OTHER";

export interface TaxpayerRecord {
  id: string;
  name: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TaxProfileRecord {
  taxpayerId: string;
  startYear: number;
  baseExemptionEur: number;
  indexationRate: number;
  initialCarryForwardEur: number;
  updatedAt: string;
}

export interface AccountOwnershipRecord {
  id: string;
  taxpayerId: string;
  ownershipShare: number;
}

export interface AccountRegimeHistoryRecord {
  id: string;
  taxYear: number;
  taxRegime: TaxRegime;
}

export interface AccountRecord {
  id: string;
  name: string;
  broker: BrokerType;
  defaultTaxRegime: TaxRegime;
  withholdsTob: boolean;
  cashBalanceEur: number;
  feeSchedule: BrokerFeeSchedule;
  ownerships: AccountOwnershipRecord[];
  regimeHistory: AccountRegimeHistoryRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface InstrumentRecord {
  isin: string;
  ticker: string | null;
  name: string;
  assetType: AssetType;
  currency: string;
  tobRate: number;
  tobCapEur: number;
  snapshotPrice2025Eur: number | null;
  snapshotPriceManual: boolean;
  currentPriceEur: number | null;
  currentPriceManual: boolean;
  currentPriceUpdatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionRecord {
  id: string;
  accountId: string;
  isin: string;
  type: TransactionType;
  date: string;
  quantity: number;
  unitPriceEur: number;
  originalCurrency: string;
  originalUnitPrice: number | null;
  fxRateToEur: number | null;
  feeEur: number;
  tobEur: number;
  fxFeeEur: number;
  taxWithheldEur: number | null;
  splitRatio: number | null;
  transferGroupId: string | null;
  externalId: string | null;
  notes: string | null;
  createdAt: string;
}

export interface InstrumentMarketView {
  isin: string;
  ticker: string | null;
  name: string;
  assetType: AssetType;
  currency: string;
  tobRate: number;
  tobCapEur: number;
  snapshotPrice2025Eur: number | null;
  snapshotPriceManual: boolean;
  currentPriceEur: number | null;
  previousCloseEur?: number | null;
  currentPriceManual: boolean;
  currentPriceUpdatedAt: string | null;
  hasPre2026Holding: boolean;
  missingSnapshot: boolean;
  missingTicker: boolean;
}

export interface PriceRefreshResult {
  updated: number;
  skippedManual: number;
  failed: Array<{ isin: string; reason: string }>;
}

export interface MarketDataSyncResult {
  tickersResolved: number;
  snapshotsFetched: number;
  currentPricesUpdated: number;
  fxRatesBackfilled: number;
  warnings: Array<{ isin?: string; transactionId?: string; message: string }>;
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

export type ColorThemePreference = ColorThemeId;
export type ThemePreference = "system" | "light" | "dark";

export interface AppPreferences {
  language: "nl" | "en";
  theme: ThemePreference;
  colorTheme: ColorThemeId;
  privacyMask: boolean;
  sidebarCollapsed: boolean;
  activeAccountId: string | null;
  notifications: {
    priceMoveThresholdPct: 3 | 5 | 10;
    enablePriceAlerts: boolean;
    enableEarningsAlerts: boolean;
    enableOtherWealthReminders: boolean;
  };
  benchmarks?: {
    showMsciWorld?: boolean;
    showSp500?: boolean;
    showBel20?: boolean;
  };
}

export type AppPreferencesPatch = Partial<
  Omit<AppPreferences, "notifications" | "benchmarks">
> & {
  notifications?: Partial<AppPreferences["notifications"]>;
  benchmarks?: Partial<NonNullable<AppPreferences["benchmarks"]>>;
};

export const DEFAULT_APP_PREFERENCES: AppPreferences = {
  language: "nl",
  theme: "system",
  colorTheme: "talvo",
  privacyMask: false,
  sidebarCollapsed: false,
  activeAccountId: null,
  notifications: {
    priceMoveThresholdPct: 5,
    enablePriceAlerts: true,
    enableEarningsAlerts: true,
    enableOtherWealthReminders: true,
  },
  benchmarks: {
    showMsciWorld: true,
    showSp500: false,
    showBel20: false,
  },
};

export interface AppNotification {
  id: string;
  type: "PRICE_MOVE" | "OTHER_WEALTH_REMINDER";
  titleNl: string;
  titleEn: string;
  detailNl: string;
  detailEn: string;
  href: string;
}

export interface OtherWealthRecord {
  id: string;
  taxpayerId: string;
  ownershipShare: number;
  category: OtherWealthCategory;
  name: string;
  currentValueEur: number;
  totalContributedEur: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WatchlistItemView {
  id: string;
  isin: string;
  ticker: string | null;
  name: string;
  addedAt: string;
  addedPriceEur: number | null;
  exchange: string | null;
  isOwned: boolean;
  currentPriceEur: number | null;
  dailyChangePct: number | null;
  sinceAddedPct: number | null;
  currency: string | null;
}

export interface SavedScenarioRecord extends ScenarioDefinition {
  taxpayerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface SimulatedSaleFriction extends FrictionBreakdown {
  accountId: string;
  isin: string;
  quantity: number;
  unitPriceEur: number;
  tradeValueEur: number;
}

export interface PortfolioSimulationResponse {
  targetYear: number;
  before: TaxEngineResult;
  after: TaxEngineResult;
  deltas: Record<string, SimulationDelta>;
  frictionCosts: SimulatedSaleFriction[];
  totalFrictionCostEur: number;
}

export type AcquisitionEra = "PRE_2026" | "POST_2026";

export interface ImportPreviewPositionRow {
  id: string;
  selected: boolean;
  isin: string;
  ticker?: string | null;
  instrumentName: string;
  assetType: AssetType;
  era: AcquisitionEra;
  quantity: number;
  unitPriceEur: number;
  originalCurrency: string;
  displayUnitPrice: number;
  fxRateToEur: number | null;
  date: string;
  totalCostEur: number;
  feeEur: number;
  tobEur: number;
  fxFeeEur: number;
  edited: boolean;
  sourceTransactions: ParsedTransaction[];
}

export interface OrphanSellDiagnostic {
  isin: string;
  instrumentName: string;
  rowNumber: number;
}

export interface ImportPreviewModel {
  positions: ImportPreviewPositionRow[];
  sells: ParsedTransaction[];
  otherTransactions: ParsedTransaction[];
  newPositionsCount: number;
  sellsCount: number;
  skippedRowsCount: number;
  orphanSells: OrphanSellDiagnostic[];
}

export interface DatabaseTableCounts {
  taxpayers: number;
  accounts: number;
  accountOwnerships: number;
  accountRegimeHistory: number;
  instruments: number;
  transactions: number;
  fxRatesCache: number;
  taxProfiles: number;
  scenarios: number;
}

export interface RestoreBackupSummary {
  schemaVersion: number;
  exportedAt: string;
  counts: DatabaseTableCounts;
}

export interface ResetDatabaseSummary {
  counts: DatabaseTableCounts;
}

export interface PortfolioChartPoint {
  label: string;
  value: number;
}

export interface PortfolioChartSeries {
  points: PortfolioChartPoint[];
  baselineValue: number;
}

const CHART_EPSILON = 1e-9;

const TIMEFRAME_LABELS_BY_LOCALE: Record<
  "nl" | "en",
  Record<ChartTimeframe, string[]>
> = {
  nl: {
    "1D": ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "13:00", "13:30", "14:00", "14:30", "15:00", "15:30", "16:00", "16:30"],
    "1W": ["Ma", "Di", "Wo", "Do", "Vr", "Za", "Zo", "Nu"],
    "1M": ["W1", "W1+", "W2", "W2+", "W3", "W3+", "W4", "Nu"],
    "1J": ["Jan", "Feb", "Mrt", "Apr", "Mei", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dec"],
    YTD: ["Jan", "Feb", "Mrt", "Apr", "Mei", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dec"],
    ALL: ["2021", "2022", "2023", "2024", "2025", "H1 '26", "H2 '26", "Nu"],
  },
  en: {
    "1D": ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "13:00", "13:30", "14:00", "14:30", "15:00", "15:30", "16:00", "16:30"],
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
    totalCostBasisEur > CHART_EPSILON ? (totalPnl / totalCostBasisEur) * 100 : 0;

  const startValue =
    timeframe === "1D"
      ? totalValueEur - totalPnl * 0.04
      : timeframe === "1W"
        ? totalValueEur - totalPnl * 0.15
        : timeframe === "1M"
          ? totalValueEur - totalPnl * 0.35
          : totalCostBasisEur > CHART_EPSILON
            ? totalCostBasisEur
            : totalValueEur;

  const points: PortfolioChartPoint[] = labels.map((label, idx) => {
    const progress = labels.length > 1 ? idx / (labels.length - 1) : 1;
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
        : totalCostBasisEur > CHART_EPSILON
          ? ((interpolatedValue - totalCostBasisEur) / totalCostBasisEur) * 100
          : 0;
    return { label, value: Number(pct.toFixed(2)) };
  });

  const baselineValue = mode === "VALUE" ? Number(startValue.toFixed(2)) : 0;
  return { points, baselineValue };
}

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
