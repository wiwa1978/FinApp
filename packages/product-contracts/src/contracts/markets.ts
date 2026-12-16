export type MarketRegion = "BE" | "NA" | "EU" | "APAC";
export type MarketCategory = "stocks" | "etfs" | "bonds" | "commodities";
export type FlagCode =
  | "BE"
  | "NL"
  | "FR"
  | "DE"
  | "EU"
  | "GB"
  | "US"
  | "CA"
  | "JP"
  | "HK"
  | "AU"
  | "KR"
  | "CN"
  | "GLOBAL";

export interface MarketQuoteItem {
  region?: MarketRegion;
  category?: MarketCategory;
  symbol: string;
  name: string;
  flag: FlagCode;
  price: number | null;
  changePct: number | null;
  currency: string;
  sparkline: number[];
}

export interface MarketNewsItem {
  title: string;
  link: string;
  source: string;
  pubDate: string;
  snippet: string;
}
