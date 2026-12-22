export type ScreenerGroup = "BEL20" | "EUROPE" | "GLOBAL" | "CUSTOM";
export type EtfScreenerCategory =
  | "WORLD"
  | "US"
  | "EUROPE"
  | "EM"
  | "THEMATIC"
  | "BONDS"
  | "COMMODITIES"
  | "CUSTOM";

export type ScreenerChartRange =
  | "1D"
  | "1W"
  | "1M"
  | "3M"
  | "6M"
  | "YTD"
  | "1YR"
  | "5YR"
  | "10YR"
  | "ALL";

export interface ScreenerStockItem {
  symbol: string;
  company: string;
  group: ScreenerGroup;
  currency: string;
  oneYearHigh: number | null;
  allTimeHigh: number | null;
  closePrice: number | null;
  closeDate: string | null;
  belowOneYearHighPct: number | null;
  belowAllTimeHighPct: number | null;
  isCustom: boolean;
}

export interface ScreenerResponse {
  items: ScreenerStockItem[];
  updatedAt: string;
}

export interface EtfScreenerItem {
  symbol: string;
  name: string;
  category: EtfScreenerCategory;
  currency: string;
  oneYearHigh: number | null;
  allTimeHigh: number | null;
  closePrice: number | null;
  closeDate: string | null;
  belowOneYearHighPct: number | null;
  belowAllTimeHighPct: number | null;
  isCustom: boolean;
}

export interface EtfScreenerResponse {
  items: EtfScreenerItem[];
  updatedAt: string;
}

export interface EtfWeightBreakdownItem {
  name: string;
  weightPct: number;
}

export interface EtfTopHoldingItem {
  symbol: string;
  name: string;
  weightPct: number;
}

export interface EtfDiversityProfile {
  symbol: string;
  name: string;
  currency: string;
  family: string | null;
  expenseRatioPct: number | null;
  constituentCount: number | null;
  sectors: EtfWeightBreakdownItem[];
  countries: EtfWeightBreakdownItem[];
  regions: EtfWeightBreakdownItem[];
  currencies: EtfWeightBreakdownItem[];
  topHoldings: EtfTopHoldingItem[];
}

export interface EtfDiversityResponse {
  etfs: EtfDiversityProfile[];
}

export interface ScreenerSearchResult {
  symbol: string;
  company: string;
  exchange: string;
  quoteType: string;
}

export interface ScreenerChartPoint {
  timestamp: string;
  label: string;
  close: number;
  open: number | null;
  high: number | null;
  low: number | null;
  volume: number | null;
}

export interface ScreenerSplitEvent {
  date: string;
  splitRatio: string;
  numerator: number;
  denominator: number;
}

export interface ScreenerChartResponse {
  symbol: string;
  range: ScreenerChartRange;
  currency: string;
  referencePrice: number | null;
  points: ScreenerChartPoint[];
  splits: ScreenerSplitEvent[];
}

export interface ScreenerAnnualFinancial {
  year: string;
  revenue: number | null;
  operatingIncome: number | null;
  netIncome: number | null;
  operatingCashFlow: number | null;
  freeCashFlow: number | null;
  cash: number | null;
  debt: number | null;
}

export interface ScreenerAnalystConsensus {
  targetLow: number | null;
  targetMean: number | null;
  targetHigh: number | null;
  recommendationKey: string | null;
  numberOfAnalysts: number | null;
  strongBuy: number;
  buy: number;
  hold: number;
  sell: number;
  strongSell: number;
}

export interface ScreenerInsiderTransaction {
  filerName: string;
  filerRelation: string | null;
  date: string | null;
  shares: number | null;
  value: number | null;
  transactionText: string;
}

export interface ScreenerOwnership {
  insidersPct: number | null;
  institutionsPct: number | null;
  institutionsCount: number | null;
}

export interface ScreenerStockDetail {
  symbol: string;
  company: string;
  exchange: string | null;
  currency: string;
  price: number | null;
  previousClose: number | null;
  dayChange: number | null;
  dayChangePct: number | null;
  marketTime: string | null;
  oneYearHigh: number | null;
  oneYearLow: number | null;
  allTimeHigh: number | null;
  belowOneYearHighPct: number | null;
  belowAllTimeHighPct: number | null;
  fiftyDayAverage: number | null;
  twoHundredDayAverage: number | null;
  marketCap: number | null;
  trailingPE: number | null;
  forwardPE: number | null;
  dividendYieldPct: number | null;
  beta: number | null;
  volume: number | null;
  avgVolume: number | null;
  sector: string | null;
  industry: string | null;
  country: string | null;
  website: string | null;
  description: string | null;
  splits: ScreenerSplitEvent[];
  profitMarginsPct: number | null;
  operatingMarginsPct: number | null;
  returnOnEquityPct: number | null;
  debtToEquity: number | null;
  currentRatio: number | null;
  freeCashflow: number | null;
  totalCash: number | null;
  totalDebt: number | null;
  revenueGrowthPct: number | null;
  earningsGrowthPct: number | null;
  analystConsensus: ScreenerAnalystConsensus | null;
  ownership: ScreenerOwnership | null;
  insiderTransactions: ScreenerInsiderTransaction[];
  annualFinancials: ScreenerAnnualFinancial[];
}
