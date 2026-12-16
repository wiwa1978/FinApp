export type ScreenerGroup = "BEL20" | "GLOBAL" | "CUSTOM";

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

export interface ScreenerSearchResult {
  symbol: string;
  company: string;
  exchange: string;
  quoteType: string;
}
