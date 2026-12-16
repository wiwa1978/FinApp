import type { AssetType } from "@product/contracts";

export interface TickerSearchCandidate {
  symbol: string;
  exchange: string;
  quoteType?: string;
  shortName?: string;
  longName?: string;
  currency?: string;
  score?: number;
}

export interface HistoricalCloseQuote {
  date: string; // YYYY-MM-DD
  close: number;
  currency: string;
}

export interface LatestMarketQuote {
  price: number;
  currency: string;
  quotedAt?: string;
}

export interface EcbFxRateQuote {
  date: string; // YYYY-MM-DD (effective ECB reference date)
  currency: string; // 3-letter ISO code (e.g. USD, GBP)
  rateToEur: number; // EUR per 1 unit of foreign currency (amountEur = amountForeign * rateToEur)
}

/**
 * Single injectable seam for external market data (Yahoo Finance) and ECB FX rates.
 * Stubbed in tests so zero live network calls occur.
 */
export interface MarketDataProvider {
  searchByIsin(isin: string): Promise<TickerSearchCandidate[]>;
  getHistoricalClose(
    ticker: string,
    onOrBeforeDate: string
  ): Promise<HistoricalCloseQuote | null>;
  getLatestQuote(ticker: string): Promise<LatestMarketQuote | null>;
  getEcbRateToEur(
    date: string,
    currency: string
  ): Promise<EcbFxRateQuote | null>;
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

export interface InstrumentOverrideInput {
  ticker?: string | null;
  snapshotPrice2025Eur?: number | null;
  currentPriceEur?: number | null;
}

export interface PriceRefreshResult {
  updated: number;
  skippedManual: number;
  failed: Array<{ isin: string; reason: string }>;
}

export interface FxBackfillResult {
  updated: number;
  failed: Array<{ transactionId: string; reason: string }>;
}

export interface MarketDataSyncResult {
  tickersResolved: number;
  snapshotsFetched: number;
  currentPricesUpdated: number;
  fxRatesBackfilled: number;
  warnings: Array<{ isin?: string; transactionId?: string; message: string }>;
}
