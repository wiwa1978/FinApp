import type { AssetType } from "@product/contracts";
import type {
  GenericColumnMapping,
  ParsedTransaction,
  ParseWarning,
} from "./types";
import {
  inferAssetType,
  parseFlexibleDate,
  parseLocaleNumber,
  parseTransactionType,
  roundMoney,
} from "./parsingUtils";

const VALID_ASSET_TYPES = new Set<AssetType>([
  "STOCK",
  "ETF_DIST",
  "ETF_ACC_NON_BE",
  "ETF_ACC_BE",
  "BOND",
  "FUND",
  "CRYPTO",
  "OTHER",
]);

function parseAssetTypeCell(raw: string | undefined, name: string): AssetType {
  if (raw) {
    const upper = raw.trim().toUpperCase() as AssetType;
    if (VALID_ASSET_TYPES.has(upper)) {
      return upper;
    }
    return inferAssetType(name, raw);
  }
  return inferAssetType(name);
}

export function parseGenericRows(
  headers: string[],
  dataRows: string[][],
  mapping: GenericColumnMapping
): { transactions: ParsedTransaction[]; warnings: ParseWarning[] } {
  const indexOf = (colName?: string): number =>
    colName ? headers.findIndex((h) => h === colName) : -1;

  const dateIdx = indexOf(mapping.date);
  const isinIdx = indexOf(mapping.isin);
  const nameIdx = indexOf(mapping.instrumentName);
  const typeIdx = indexOf(mapping.type);
  const qtyIdx = indexOf(mapping.quantity);
  const priceIdx = indexOf(mapping.unitPrice);
  const currencyIdx = indexOf(mapping.currency);
  const fxRateIdx = indexOf(mapping.fxRate);
  const feeIdx = indexOf(mapping.fee);
  const tobIdx = indexOf(mapping.tob);
  const fxFeeIdx = indexOf(mapping.fxFee);
  const externalIdIdx = indexOf(mapping.externalId);
  const assetTypeIdx = indexOf(mapping.assetType);

  const transactions: ParsedTransaction[] = [];
  const warnings: ParseWarning[] = [];

  if (
    dateIdx === -1 ||
    isinIdx === -1 ||
    typeIdx === -1 ||
    qtyIdx === -1 ||
    priceIdx === -1
  ) {
    warnings.push({
      rowNumber: 1,
      message:
        "Column mapping is missing one or more required columns (date, ISIN, type, quantity, unit price).",
    });
    return { transactions, warnings };
  }

  dataRows.forEach((row, index) => {
    const rowNumber = index + 2;
    const rawDate = row[dateIdx] ?? "";
    const isin = (row[isinIdx] ?? "").trim().toUpperCase();
    const rawType = row[typeIdx] ?? "";

    if (!rawDate && !isin && !rawType) return;

    const date = parseFlexibleDate(rawDate);
    if (!date) {
      warnings.push({ rowNumber, message: `Invalid or missing date "${rawDate}"` });
      return;
    }

    if (!isin) {
      warnings.push({ rowNumber, message: "Missing ISIN" });
      return;
    }

    const type = parseTransactionType(rawType);
    if (!type) {
      warnings.push({ rowNumber, message: `Unrecognized transaction type "${rawType}"` });
      return;
    }

    const rawQty = parseLocaleNumber(row[qtyIdx]);
    if (rawQty == null || rawQty === 0) {
      warnings.push({ rowNumber, message: `Invalid quantity "${row[qtyIdx] ?? ""}"` });
      return;
    }
    const quantity = Math.abs(rawQty);

    const originalUnitPrice = parseLocaleNumber(row[priceIdx]);
    if (originalUnitPrice == null) {
      warnings.push({ rowNumber, message: `Invalid unit price "${row[priceIdx] ?? ""}"` });
      return;
    }

    const originalCurrency =
      (currencyIdx !== -1 ? (row[currencyIdx] ?? "EUR") : "EUR").trim().toUpperCase() || "EUR";
    const fxRateRaw = fxRateIdx !== -1 ? parseLocaleNumber(row[fxRateIdx]) : null;

    let fxRateToEur: number | null = originalCurrency === "EUR" ? 1 : fxRateRaw;
    let unitPriceEur: number | null = null;

    if (originalCurrency === "EUR") {
      unitPriceEur = roundMoney(Math.abs(originalUnitPrice), 6);
      fxRateToEur = 1;
    } else if (fxRateToEur != null && fxRateToEur > 0) {
      unitPriceEur = roundMoney(Math.abs(originalUnitPrice) * fxRateToEur, 6);
    } else {
      // Non-EUR trade without broker FX rate: emit row for ECB FX backfill
      fxRateToEur = null;
      unitPriceEur = 0;
      warnings.push({
        rowNumber,
        message: `Pending ECB FX rate for ${originalCurrency} on ${date}`,
      });
    }

    const feeRaw = feeIdx !== -1 ? parseLocaleNumber(row[feeIdx]) : null;
    const tobRaw = tobIdx !== -1 ? parseLocaleNumber(row[tobIdx]) : null;
    const fxFeeRaw = fxFeeIdx !== -1 ? parseLocaleNumber(row[fxFeeIdx]) : null;
    const instrumentName =
      (nameIdx !== -1 ? (row[nameIdx] ?? isin) : isin).trim() || isin;
    const externalId =
      externalIdIdx !== -1 && row[externalIdIdx]?.trim()
        ? row[externalIdIdx].trim()
        : null;
    const assetType = parseAssetTypeCell(
      assetTypeIdx !== -1 ? row[assetTypeIdx] : undefined,
      instrumentName
    );

    transactions.push({
      date,
      isin,
      instrumentName,
      assetType,
      type,
      quantity,
      unitPriceEur,
      originalCurrency,
      originalUnitPrice: Math.abs(originalUnitPrice),
      fxRateToEur,
      feeEur: feeRaw != null ? Math.abs(feeRaw) : 0,
      tobEur: tobRaw != null ? Math.abs(tobRaw) : 0,
      fxFeeEur: fxFeeRaw != null ? Math.abs(fxFeeRaw) : 0,
      taxWithheldEur: null,
      externalId,
      notes: null,
      rowNumber,
    });
  });

  return { transactions, warnings };
}
