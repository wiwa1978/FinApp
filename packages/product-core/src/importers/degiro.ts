import type { ParsedTransaction, ParseWarning } from "./types";
import {
  findColumnIndex,
  inferAssetType,
  normalizeHeader,
  parseFlexibleDate,
  parseLocaleNumber,
  roundMoney,
} from "./parsingUtils";

const DATE_ALIASES = ["Datum", "Date"];
const PRODUCT_ALIASES = ["Product", "Produit"];
const ISIN_ALIASES = ["ISIN"];
const QUANTITY_ALIASES = ["Aantal", "Quantity", "Quantité", "Quantite"];
const PRICE_ALIASES = ["Koers", "Price", "Cours"];
const LOCAL_VALUE_ALIASES = ["Lokale waarde", "Local value", "Montant"];
const VALUE_EUR_ALIASES = ["Waarde", "Value", "Valeur", "Montant EUR", "Waarde EUR", "Value EUR"];
const TOTAL_EUR_ALIASES = ["Totaal", "Total", "Totaal EUR", "Total EUR"];
const FX_RATE_ALIASES = ["Wisselkoers", "Exchange rate", "Taux de change"];
const AUTOFX_FEE_ALIASES = ["AutoFX kosten", "AutoFX Fee", "Frais AutoFX", "AutoFX"];
const FEE_ALIASES = [
  "Transactiekosten en/of kosten van derden",
  "Transactiekosten en/of kosten van derden EUR",
  "Transactiekosten",
  "Transactiekosten EUR",
  "Transaction costs and/or third party fees",
  "Transaction costs and/or third party fees EUR",
  "Transaction and/or third party fees",
  "Transaction costs",
  "Frais de transaction et/ou de tiers",
  "Frais de transaction et/ou de tiers EUR",
  "Frais de courtage",
];

function findDegiroFeeColumnIndex(normalizedHeaders: string[]): number {
  const exact = findColumnIndex(normalizedHeaders, FEE_ALIASES);
  if (exact !== -1) return exact;
  return normalizedHeaders.findIndex(
    (h) =>
      !h.includes("autofx") &&
      (h.includes("transactiekosten") ||
        h.includes("kosten van derden") ||
        h.includes("transaction cost") ||
        h.includes("third party fee") ||
        h.includes("frais de transaction") ||
        h.includes("frais de courtage"))
  );
}
const ORDER_ID_ALIASES = ["Order ID", "ID de l'ordre", "Ordernummer"];
const EXCHANGE_ALIASES = ["Beurs", "Reference exchange", "Place boursière", "Place boursiere"];

export function isDegiroHeaders(headers: string[]): boolean {
  const norm = headers.map(normalizeHeader);
  const hasIsin = findColumnIndex(norm, ISIN_ALIASES) !== -1;
  const hasProduct = findColumnIndex(norm, PRODUCT_ALIASES) !== -1;
  const hasQuantity = findColumnIndex(norm, QUANTITY_ALIASES) !== -1;
  const hasPrice = findColumnIndex(norm, PRICE_ALIASES) !== -1;
  if (!hasIsin || !hasProduct || !hasQuantity || !hasPrice) return false;

  const hasOrderId = findColumnIndex(norm, ORDER_ID_ALIASES) !== -1;
  const hasExchange = findColumnIndex(norm, EXCHANGE_ALIASES) !== -1;
  const hasLocalValue = findColumnIndex(norm, LOCAL_VALUE_ALIASES) !== -1;
  const hasDegiroFees = findDegiroFeeColumnIndex(norm) !== -1;

  // DEGIRO does not have a Buy/Sell direction column (encodes direction via signed quantity)
  const hasDirectionCol = norm.some((h) =>
    ["buy sell", "koop verkoop", "achat vente", "richting", "direction", "sens"].includes(h)
  );
  if (hasDirectionCol) return false;

  return (hasOrderId && (hasExchange || hasLocalValue || hasDegiroFees)) || (hasExchange && hasLocalValue);
}

export function parseDegiroRows(
  headers: string[],
  dataRows: string[][]
): { transactions: ParsedTransaction[]; warnings: ParseWarning[] } {
  const norm = headers.map(normalizeHeader);
  const dateIdx = findColumnIndex(norm, DATE_ALIASES);
  const productIdx = findColumnIndex(norm, PRODUCT_ALIASES);
  const isinIdx = findColumnIndex(norm, ISIN_ALIASES);
  const qtyIdx = findColumnIndex(norm, QUANTITY_ALIASES);
  const priceIdx = findColumnIndex(norm, PRICE_ALIASES);
  const valueEurIdx = findColumnIndex(norm, VALUE_EUR_ALIASES);
  const totalEurIdx = findColumnIndex(norm, TOTAL_EUR_ALIASES);
  const fxRateIdx = findColumnIndex(norm, FX_RATE_ALIASES);
  const autoFxFeeIdx = findColumnIndex(norm, AUTOFX_FEE_ALIASES);
  const feeIdx = findDegiroFeeColumnIndex(norm);
  const orderIdIdx = findColumnIndex(norm, ORDER_ID_ALIASES);

  // In DEGIRO CSVs, the unnamed column immediately following Price holds the instrument's trading currency
  const priceCurrencyIdx =
    priceIdx !== -1 &&
    priceIdx + 1 < headers.length &&
    (headers[priceIdx + 1] ?? "").trim() === ""
      ? priceIdx + 1
      : -1;

  const transactions: ParsedTransaction[] = [];
  const warnings: ParseWarning[] = [];

  dataRows.forEach((row, index) => {
    const rowNumber = index + 2;
    const rawDate = dateIdx !== -1 ? (row[dateIdx] ?? "") : "";
    const isin = (isinIdx !== -1 ? (row[isinIdx] ?? "") : "").trim().toUpperCase();
    const rawQty = qtyIdx !== -1 ? (row[qtyIdx] ?? "") : "";

    if (!rawDate && !isin && !rawQty) return;

    const date = parseFlexibleDate(rawDate);
    if (!date) {
      warnings.push({ rowNumber, message: `Invalid or missing date "${rawDate}"` });
      return;
    }

    if (!isin) {
      warnings.push({ rowNumber, message: "Missing ISIN" });
      return;
    }

    const signedQty = parseLocaleNumber(rawQty);
    if (signedQty == null || signedQty === 0) {
      warnings.push({ rowNumber, message: `Invalid quantity "${rawQty}"` });
      return;
    }

    const type = signedQty > 0 ? "BUY" : "SELL";
    const quantity = Math.abs(signedQty);

    const originalUnitPrice = priceIdx !== -1 ? parseLocaleNumber(row[priceIdx]) : null;
    const rawCurrency =
      priceCurrencyIdx !== -1 && row[priceCurrencyIdx]
        ? row[priceCurrencyIdx].trim().toUpperCase()
        : "EUR";
    const originalCurrency = rawCurrency || "EUR";

    // DEGIRO's "Waarde" / "Value" / "Valeur" is the gross trade value in EUR *before* fees/AutoFX
    const valueEur = valueEurIdx !== -1 ? parseLocaleNumber(row[valueEurIdx]) : null;
    const degiroExchangeRate = fxRateIdx !== -1 ? parseLocaleNumber(row[fxRateIdx]) : null;

    let unitPriceEur: number | null = null;
    let fxRateToEur: number | null = originalCurrency === "EUR" ? 1 : null;

    if (valueEur != null && valueEur !== 0) {
      unitPriceEur = roundMoney(Math.abs(valueEur) / quantity, 6);
      if (originalCurrency !== "EUR" && originalUnitPrice != null && originalUnitPrice !== 0) {
        fxRateToEur = roundMoney(unitPriceEur / Math.abs(originalUnitPrice), 6);
      }
    } else if (originalUnitPrice != null) {
      if (originalCurrency === "EUR") {
        unitPriceEur = roundMoney(Math.abs(originalUnitPrice), 6);
        fxRateToEur = 1;
      } else if (degiroExchangeRate != null && degiroExchangeRate > 0) {
        // DEGIRO quotes exchange rate as 1 EUR = X foreign currency
        fxRateToEur = roundMoney(1 / degiroExchangeRate, 6);
        unitPriceEur = roundMoney(Math.abs(originalUnitPrice) / degiroExchangeRate, 6);
      } else {
        // Non-EUR trade without broker FX rate: emit row for ECB FX backfill
        fxRateToEur = null;
        unitPriceEur = 0;
        warnings.push({
          rowNumber,
          message: `Pending ECB FX rate for ${originalCurrency} on ${date}`,
        });
      }
    }

    if (unitPriceEur == null) {
      warnings.push({
        rowNumber,
        message: `Could not derive EUR unit price for ${isin}`,
      });
      return;
    }

    const feeRaw = feeIdx !== -1 ? parseLocaleNumber(row[feeIdx]) : null;
    const fxFeeRaw = autoFxFeeIdx !== -1 ? parseLocaleNumber(row[autoFxFeeIdx]) : null;
    const fxFeeEur = fxFeeRaw != null ? Math.abs(fxFeeRaw) : 0;

    // Fallback: if fee column was missing/unmatched, derive from |Totaal EUR - Waarde EUR|
    let derivedFeeEur = feeRaw != null ? Math.abs(feeRaw) : 0;
    if (feeRaw == null && totalEurIdx !== -1 && valueEur != null) {
      const totalEur = parseLocaleNumber(row[totalEurIdx]);
      if (totalEur != null) {
        const diff = roundMoney(Math.abs(totalEur - valueEur) - fxFeeEur, 2);
        if (diff > 0.005 && diff < Math.abs(valueEur) * 0.05) {
          derivedFeeEur = diff;
        }
      }
    }

    const instrumentName = (productIdx !== -1 ? (row[productIdx] ?? isin) : isin).trim() || isin;
    const externalId =
      orderIdIdx !== -1 && row[orderIdIdx]?.trim() ? row[orderIdIdx].trim() : null;

    transactions.push({
      date,
      isin,
      instrumentName,
      assetType: inferAssetType(instrumentName),
      type,
      quantity,
      unitPriceEur,
      originalCurrency,
      originalUnitPrice: originalUnitPrice != null ? Math.abs(originalUnitPrice) : unitPriceEur,
      fxRateToEur,
      feeEur: derivedFeeEur,
      tobEur: 0,
      fxFeeEur,
      taxWithheldEur: null,
      externalId,
      notes: null,
      rowNumber,
    });
  });

  // DEGIRO splits large orders across multiple partial-fill rows sharing the same Order ID.
  // Aggregate partial fills with the same (externalId, date, isin, type) into one order
  // so deduplication by externalId never drops partial fills, while preserving each
  // individual partial fill in `notes` for expandable UI inspection.
  const mergedTransactions: ParsedTransaction[] = [];
  const orderBucketIndex = new Map<string, number>();
  const partialFillsByBucket = new Map<
    string,
    Array<{
      quantity: number;
      unitPriceEur: number;
      feeEur: number;
      tobEur: number;
      fxFeeEur: number;
    }>
  >();

  for (const tx of transactions) {
    if (!tx.externalId) {
      mergedTransactions.push(tx);
      continue;
    }

    const bucketKey = `${tx.externalId}|${tx.date}|${tx.isin}|${tx.type}`;
    const existingIdx = orderBucketIndex.get(bucketKey);

    if (existingIdx === undefined) {
      orderBucketIndex.set(bucketKey, mergedTransactions.length);
      mergedTransactions.push({ ...tx });
      partialFillsByBucket.set(bucketKey, [
        {
          quantity: tx.quantity,
          unitPriceEur: tx.unitPriceEur,
          feeEur: tx.feeEur,
          tobEur: tx.tobEur,
          fxFeeEur: tx.fxFeeEur,
        },
      ]);
    } else {
      const target = mergedTransactions[existingIdx]!;
      const fills = partialFillsByBucket.get(bucketKey)!;
      fills.push({
        quantity: tx.quantity,
        unitPriceEur: tx.unitPriceEur,
        feeEur: tx.feeEur,
        tobEur: tx.tobEur,
        fxFeeEur: tx.fxFeeEur,
      });

      const totalQty = target.quantity + tx.quantity;
      const weightedEur =
        target.quantity * target.unitPriceEur + tx.quantity * tx.unitPriceEur;
      const weightedOrig =
        target.originalUnitPrice != null && tx.originalUnitPrice != null
          ? target.quantity * target.originalUnitPrice +
            tx.quantity * tx.originalUnitPrice
          : null;

      target.quantity = roundMoney(totalQty, 6);
      target.unitPriceEur =
        totalQty > 0 ? roundMoney(weightedEur / totalQty, 6) : target.unitPriceEur;
      target.originalUnitPrice =
        weightedOrig != null && totalQty > 0
          ? roundMoney(weightedOrig / totalQty, 6)
          : target.originalUnitPrice;
      if (
        target.originalCurrency !== "EUR" &&
        target.originalUnitPrice != null &&
        target.originalUnitPrice > 0
      ) {
        target.fxRateToEur = roundMoney(
          target.unitPriceEur / target.originalUnitPrice,
          6
        );
      }
      target.feeEur = roundMoney(target.feeEur + tx.feeEur, 6);
      target.tobEur = roundMoney(target.tobEur + tx.tobEur, 6);
      target.fxFeeEur = roundMoney(target.fxFeeEur + tx.fxFeeEur, 6);
      target.notes = JSON.stringify({ partialFills: fills });
    }
  }

  return { transactions: mergedTransactions, warnings };
}
