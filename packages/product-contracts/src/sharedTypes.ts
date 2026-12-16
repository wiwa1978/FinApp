export interface WeightedItem {
  name: string;
  symbol?: string;
  weightPct: number;
}

export interface InstrumentMetadataRecord {
  isin: string;
  sector: string | null;
  region: string | null;
  country: string | null;
  exchange: string | null;
  peRatio: number | null;
  ter: number | null;
  dividendYieldTtm: number | null;
  isBondMixed: boolean;
  holdings: WeightedItem[];
  sectors: WeightedItem[];
  regions: WeightedItem[];
  manualOverride: boolean;
  fetchedAt: string;
}

export type ChartTimeframe = "1D" | "1W" | "1M" | "1J" | "YTD" | "ALL";
export type ChartDisplayMode = "VALUE" | "PROFIT_LOSS" | "RETURN_PCT";
