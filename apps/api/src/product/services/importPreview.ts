import type { ParsedTransaction, ParseResult } from "@product/core";
import type { AssetType } from "@product/contracts";

export type AcquisitionEra = "PRE_2026" | "POST_2026";

export interface ImportPreviewOptions {
  mergeBuysPerInstrument: boolean;
  includeSells: boolean;
}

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

const PRE_2026_CUTOFF = "2026-01-01";

function getEra(date: string): AcquisitionEra {
  return date < PRE_2026_CUTOFF ? "PRE_2026" : "POST_2026";
}

function toPositionRow(
  id: string,
  txs: ParsedTransaction[],
  era: AcquisitionEra
): ImportPreviewPositionRow {
  const first = txs[0]!;
  let totalQty = 0;
  let weightedEur = 0;
  let weightedOrig = 0;
  let hasOrigPrice = true;
  let feeEur = 0;
  let tobEur = 0;
  let fxFeeEur = 0;
  let earliestDate = first.date;

  for (const tx of txs) {
    totalQty += tx.quantity;
    weightedEur += tx.quantity * tx.unitPriceEur;
    if (tx.originalUnitPrice !== null) {
      weightedOrig += tx.quantity * tx.originalUnitPrice;
    } else {
      hasOrigPrice = false;
    }
    feeEur += tx.feeEur;
    tobEur += tx.tobEur;
    fxFeeEur += tx.fxFeeEur;
    if (tx.date < earliestDate) {
      earliestDate = tx.date;
    }
  }

  const unitPriceEur = totalQty > 0 ? weightedEur / totalQty : first.unitPriceEur;
  const displayUnitPrice =
    hasOrigPrice && totalQty > 0 ? weightedOrig / totalQty : unitPriceEur;
  const fxRateToEur =
    hasOrigPrice && displayUnitPrice > 0 && unitPriceEur > 0
      ? unitPriceEur / displayUnitPrice
      : first.fxRateToEur;

  return {
    id,
    selected: true,
    isin: first.isin,
    ticker: first.ticker ?? null,
    instrumentName: first.instrumentName,
    assetType: first.assetType,
    era,
    quantity: totalQty,
    unitPriceEur,
    originalCurrency: first.originalCurrency,
    displayUnitPrice,
    fxRateToEur,
    date: earliestDate,
    totalCostEur: feeEur + tobEur + fxFeeEur,
    feeEur,
    tobEur,
    fxFeeEur,
    edited: false,
    sourceTransactions: txs,
  };
}

export function buildImportPreviewModel(
  parseResult: ParseResult,
  options: ImportPreviewOptions
): ImportPreviewModel {
  const buys = parseResult.transactions.filter(
    (tx) => tx.type === "BUY" || tx.type === "TRANSFER_IN"
  );
  const sells = parseResult.transactions.filter((tx) => tx.type === "SELL");
  const otherTransactions = parseResult.transactions.filter(
    (tx) => tx.type !== "BUY" && tx.type !== "TRANSFER_IN" && tx.type !== "SELL"
  );

  let positions: ImportPreviewPositionRow[];
  if (options.mergeBuysPerInstrument) {
    const groups = new Map<string, { era: AcquisitionEra; txs: ParsedTransaction[] }>();
    for (const tx of buys) {
      const era = getEra(tx.date);
      const key = `${tx.isin}::${era}`;
      const existing = groups.get(key);
      if (existing) {
        existing.txs.push(tx);
      } else {
        groups.set(key, { era, txs: [tx] });
      }
    }
    positions = Array.from(groups.entries()).map(([key, group]) =>
      toPositionRow(key, group.txs, group.era)
    );
  } else {
    positions = buys.map((tx, idx) =>
      toPositionRow(`${tx.isin}::${tx.rowNumber}::${idx}`, [tx], getEra(tx.date))
    );
  }

  const boughtQtyByIsin = new Map<string, number>();
  for (const tx of buys) {
    boughtQtyByIsin.set(tx.isin, (boughtQtyByIsin.get(tx.isin) ?? 0) + tx.quantity);
  }

  const remainingByIsin = new Map(boughtQtyByIsin);
  const orphanSells: OrphanSellDiagnostic[] = [];
  const sortedSells = [...sells].sort((a, b) => a.date.localeCompare(b.date));
  for (const sell of sortedSells) {
    const available = remainingByIsin.get(sell.isin) ?? 0;
    if (available + 1e-9 < sell.quantity) {
      orphanSells.push({
        isin: sell.isin,
        instrumentName: sell.instrumentName,
        rowNumber: sell.rowNumber,
      });
    }
    remainingByIsin.set(sell.isin, Math.max(0, available - sell.quantity));
  }

  return {
    positions,
    sells,
    otherTransactions,
    newPositionsCount: positions.length,
    sellsCount: sells.length,
    skippedRowsCount: parseResult.skippedRowsCount ?? 0,
    orphanSells,
  };
}

export interface BuildCommitTransactionsInput {
  positions: ImportPreviewPositionRow[];
  sells: ParsedTransaction[];
  otherTransactions: ParsedTransaction[];
  includeSells: boolean;
  mergeBuysPerInstrument: boolean;
}

export function buildCommitTransactions(
  input: BuildCommitTransactionsInput
): ParsedTransaction[] {
  const result: ParsedTransaction[] = [];

  for (const pos of input.positions) {
    if (!pos.selected || pos.quantity <= 0) {
      continue;
    }

    if (!input.mergeBuysPerInstrument && !pos.edited && pos.sourceTransactions.length === 1) {
      result.push(pos.sourceTransactions[0]!);
      continue;
    }

    const first = pos.sourceTransactions[0];
    const unitPriceEur =
      pos.originalCurrency === "EUR"
        ? pos.displayUnitPrice
        : pos.fxRateToEur && pos.fxRateToEur > 0
          ? pos.displayUnitPrice * pos.fxRateToEur
          : pos.unitPriceEur;

    result.push({
      date: pos.date,
      isin: pos.isin,
      ticker: pos.ticker ?? first?.ticker ?? null,
      instrumentName: pos.instrumentName,
      assetType: pos.assetType,
      type: first?.type === "TRANSFER_IN" ? "TRANSFER_IN" : "BUY",
      quantity: pos.quantity,
      unitPriceEur,
      originalCurrency: pos.originalCurrency,
      originalUnitPrice: pos.displayUnitPrice,
      fxRateToEur: pos.fxRateToEur,
      feeEur: pos.feeEur,
      tobEur: pos.tobEur,
      fxFeeEur: pos.fxFeeEur,
      taxWithheldEur: null,
      externalId:
        pos.sourceTransactions.length === 1 && !pos.edited
          ? (first?.externalId ?? null)
          : null,
      notes: first?.notes ?? null,
      rowNumber: first?.rowNumber ?? 1,
    });
  }

  if (input.includeSells) {
    result.push(...input.sells);
  }

  result.push(...input.otherTransactions);
  return result;
}
