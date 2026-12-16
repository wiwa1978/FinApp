import type { AssetType, BrokerType } from "@product/contracts";

export interface AnalyticsHoldingInput {
  isin: string;
  name: string;
  ticker: string | null;
  assetType: AssetType;
  currency: string;
  quantity: number;
  currentPriceEur: number | null;
  costBasisEur: number;
  marketValueEur: number;
  unrealizedGainEur: number;
}

export interface AnalyticsTransactionFeeInput {
  isin: string;
  name: string;
  ticker?: string | null;
  broker?: BrokerType;
  isActiveHolding: boolean;
  feeEur: number;
  tobEur: number;
  fxFeeEur: number;
  investedEur: number;
}

export type RiskTier = "DEFENSIEF" | "NEUTRAAL" | "OFFENSIEF" | "SPECULATIEF";

export interface AllocationRow {
  name: string;
  valueEur: number;
  weightPct: number;
}

export interface DailyMoverItem {
  isin: string;
  name: string;
  ticker: string | null;
  changePct: number;
  changeEur: number;
}

export interface EtfXrayCompanyRow {
  name: string;
  symbol: string | null;
  totalWeightPct: number;
  sources: string[];
  contributions: Array<{ source: string; weightPct: number }>;
}

export interface FeePartialRow {
  key: string;
  date: string;
  quantity: number;
  unitPriceEur: number;
  investedEur: number;
  feesEur: number;
  feePct: number;
}

export interface FeePerInstrumentRow {
  key: string;
  isin: string;
  name: string;
  ticker: string | null;
  broker: BrokerType;
  isActive: boolean;
  investedEur: number;
  feesEur: number;
  feePct: number;
  transactionCount: number;
  partialsKind?: "fills" | "lots";
  partials?: FeePartialRow[];
}

export interface AnalyticsResult {
  summary: {
    totalMarketValueEur: number;
    totalCostBasisEur: number;
    unrealizedPnlEur: number;
    realizedPnlEur: number;
    netDividendsEur: number;
    dividendsThisYearEur: number;
    ytdReturnPct: number | null;
    totalPnlEur: number;
    totalPnlPct: number;
  };
  riskProfile: {
    annualizedVolatilityPct: number | null;
    betaVsMsciWorld: number | null;
    shockDrop10PctEstimate: number | null;
    riskTier: RiskTier;
    perHolding: Array<{
      isin: string;
      name: string;
      weightPct: number;
      volatilityPct: number | null;
      beta: number | null;
    }>;
  };
  dailyMovers: {
    gainers: DailyMoverItem[];
    losers: DailyMoverItem[];
  };
  allocation: {
    byType: AllocationRow[];
    bySector: AllocationRow[];
    byRegion: AllocationRow[];
    byCurrency: AllocationRow[];
  };
  concentration: {
    topPosition: {
      name: string;
      ticker: string | null;
      isEtf: boolean;
      weightPct: number;
    } | null;
    topCompany: {
      name: string;
      symbol: string | null;
      weightPct: number;
    } | null;
    topSector: {
      name: string;
      weightPct: number;
    } | null;
    topRegion: {
      name: string;
      weightPct: number;
    } | null;
    emergingAsiaWeightPct: number;
  };
  concentrationWarnings: Array<{
    code: string;
    severity: "info" | "warning";
    messageNl: string;
    messageEn: string;
  }>;
  etfXray: {
    etfCount: number;
    estimatedCompanyCount: number;
    weightedTerPct: number;
    estimatedAnnualTerEur: number;
    lastUpdatedAt: string | null;
    topUnderlyingCompanies: EtfXrayCompanyRow[];
    missingMetadataIsins: string[];
  };
  fees: {
    totalBrokerFeesEur: number;
    totalTobEur: number;
    totalFxFeesEur: number;
    totalAllFeesEur: number;
    feesPctOfInvested: number;
    activeFeesEur: number;
    soldFeesEur: number;
    activeTransactionCount: number;
    soldTransactionCount: number;
    totalTransactionCount: number;
    perInstrument: FeePerInstrumentRow[];
  };
}

export interface HistoricalFifoTxInput {
  id?: string;
  date: string;
  isin: string;
  name?: string;
  ticker?: string | null;
  broker?: BrokerType;
  type: "BUY" | "SELL" | "SPLIT" | "TRANSFER_IN" | "TRANSFER_OUT";
  quantity: number;
  unitPriceEur: number;
  feeEur?: number;
  tobEur?: number;
  fxFeeEur?: number;
  splitRatio?: number | null;
  notes?: string | null;
  ownershipShare: number;
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function round3(n: number): number {
  return Math.round((n + Number.EPSILON) * 1000) / 1000;
}
