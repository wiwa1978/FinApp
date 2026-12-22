import type { AssetType, TransactionType } from "@product/contracts";

export type DetectedBroker = "DEGIRO" | "SAXO" | "BOLERO" | "FIDELITY" | "GENERIC";

export interface ParsedTransaction {
  date: string; // YYYY-MM-DD
  isin: string;
  ticker?: string | null;
  instrumentName: string;
  assetType: AssetType;
  type: TransactionType;
  quantity: number;
  unitPriceEur: number;
  originalCurrency: string;
  originalUnitPrice: number | null;
  fxRateToEur: number | null;
  feeEur: number;
  tobEur: number;
  fxFeeEur: number;
  taxWithheldEur: number | null;
  externalId: string | null;
  notes: string | null;
  rowNumber: number;
}

export interface ParseWarning {
  rowNumber: number;
  message: string;
}

export interface InstrumentPreviewDefault {
  isin: string;
  ticker?: string | null;
  name: string;
  assetType: AssetType;
  currency: string;
  tobRate: number;
  tobCapEur: number;
}

export interface ParsedDividend {
  payDate: string; // YYYY-MM-DD
  isin: string;
  instrumentName: string;
  grossEur: number;
  foreignWithholdingEur: number;
  belgianRvEur: number;
  netEur: number;
  externalId: string | null;
  notes: string | null;
  rowNumber: number;
}

export interface ParseResult {
  detectedBroker: DetectedBroker;
  headers: string[];
  sampleRows: Record<string, string>[];
  transactions: ParsedTransaction[];
  dividends?: ParsedDividend[];
  instruments: InstrumentPreviewDefault[];
  warnings: ParseWarning[];
  needsManualMapping: boolean;
  skippedRowsCount?: number;
  cashBalanceEur?: number | null;
}

export interface GenericColumnMapping {
  date: string;
  isin: string;
  instrumentName?: string;
  type: string;
  quantity: string;
  unitPrice: string;
  currency?: string;
  fxRate?: string;
  fee?: string;
  tob?: string;
  fxFee?: string;
  externalId?: string;
  assetType?: string;
}

export interface ParseBrokerFileInput {
  fileName: string;
  content: string | ArrayBuffer | Uint8Array;
  manualMapping?: GenericColumnMapping;
}
