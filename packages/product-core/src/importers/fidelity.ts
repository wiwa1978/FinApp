import type { TransactionType } from "@product/contracts";
import type { ParsedTransaction, ParseWarning } from "./types";
import {
  findColumnIndex,
  inferAssetType,
  normalizeHeader,
  parseFlexibleDate,
  parseLocaleNumber,
  roundMoney,
} from "./parsingUtils";

const RUN_DATE_ALIASES = ["Run Date", "Trade Date", "Date"];
const ACCOUNT_ALIASES = ["Account", "Account Number", "Account Name"];
const ACTION_ALIASES = ["Action", "Transaction Type", "Type"];
const SYMBOL_ALIASES = ["Symbol", "Ticker"];
const ISIN_ALIASES = ["ISIN"];
const DESCRIPTION_ALIASES = [
  "Security Description",
  "Description",
  "Name",
  "Security",
];
const SECURITY_TYPE_ALIASES = ["Security Type", "Type of Security"];
const QUANTITY_ALIASES = ["Quantity", "Shares"];
const PRICE_ALIASES = ["Price ($)", "Price"];
const COMMISSION_ALIASES = ["Commission ($)", "Commission"];
const FEES_ALIASES = ["Fees ($)", "Fees"];
const CURRENCY_ALIASES = ["Currency"];
const SETTLEMENT_DATE_ALIASES = ["Settlement Date"];

const FIDELITY_STRONG_CUES = new Set([
  "run date",
  "security description",
  "price",
  "commission",
  "fees",
  "accrued interest",
  "settlement date",
  "security type",
]);

const STOCK_PLAN_ISIN_FALLBACK = "FIDELITY-STOCK-PLAN";
const STOCK_PLAN_NAME_FALLBACK = "Fidelity Stock Plan";

const US_MONTH_MAP: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function stripHtmlAndNormalize(header: string): string {
  return normalizeHeader(header.replace(/<[^>]*>/g, " "));
}

function isValidYmd(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function formatYmd(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseFidelityUsDate(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const datePart = (trimmed.split(/\s+|T(?=\d{2}:)/)[0] ?? "").trim();

  // US MM/DD/YYYY or MM-DD-YYYY
  const usMatch = datePart.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (usMatch) {
    const month = Number(usMatch[1]);
    const day = Number(usMatch[2]);
    const year = Number(usMatch[3]);
    if (isValidYmd(year, month, day)) {
      return formatYmd(year, month, day);
    }
  }

  // US MMM-DD-YYYY or MMM/DD/YYYY (e.g. Nov-30-2026, JUN/30/2023)
  const mmmDdYyyy = datePart.match(/^([A-Za-z]{3,})[-/ ](\d{1,2})[-/ ](\d{4})$/);
  if (mmmDdYyyy && mmmDdYyyy[1]) {
    const month = US_MONTH_MAP[mmmDdYyyy[1].toLowerCase().slice(0, 3)];
    const day = Number(mmmDdYyyy[2]);
    const year = Number(mmmDdYyyy[3]);
    if (month && isValidYmd(year, month, day)) {
      return formatYmd(year, month, day);
    }
  }

  return parseFlexibleDate(trimmed);
}

function isFidelityOpenLotsHeaders(headers: string[]): boolean {
  const norm = headers.map(stripHtmlAndNormalize);
  return (
    norm.includes("date acquired") &&
    norm.includes("quantity") &&
    norm.includes("cost basis") &&
    (norm.includes("cost basis share") || norm.includes("share source") || norm.includes("holding period"))
  );
}

function isFidelityClosedLotsHeaders(headers: string[]): boolean {
  const norm = headers.map(stripHtmlAndNormalize);
  return (
    norm.includes("date acquired") &&
    norm.includes("quantity") &&
    norm.includes("date sold or transferred") &&
    norm.includes("proceeds") &&
    norm.includes("cost basis")
  );
}

export function isFidelityHeaders(headers: string[]): boolean {
  if (isFidelityOpenLotsHeaders(headers) || isFidelityClosedLotsHeaders(headers)) {
    return true;
  }
  const norm = headers.map(stripHtmlAndNormalize);
  const hasRunDate = findColumnIndex(norm, RUN_DATE_ALIASES) !== -1;
  const hasAction = findColumnIndex(norm, ACTION_ALIASES) !== -1;
  const hasSymbol = findColumnIndex(norm, SYMBOL_ALIASES) !== -1;
  const hasQty = findColumnIndex(norm, QUANTITY_ALIASES) !== -1;
  const hasPrice = findColumnIndex(norm, PRICE_ALIASES) !== -1;
  if (!hasRunDate || !hasAction || !hasSymbol || !hasQty || !hasPrice) {
    return false;
  }

  let cueCount = 0;
  for (const h of norm) {
    if (FIDELITY_STRONG_CUES.has(h)) {
      cueCount += 1;
    }
  }
  return cueCount >= 3;
}

/**
 * Fidelity US CSV exports (`Accounts_History.csv` and Stock Plan lots) may
 * contain leading blank or account summary lines before the CSV header row.
 */
export function findFidelityHeaderRow(matrix: string[][]): number {
  const limit = Math.min(matrix.length, 15);
  for (let i = 0; i < limit; i += 1) {
    const row = matrix[i];
    if (row && isFidelityHeaders(row)) {
      return i;
    }
  }
  return -1;
}

function isFidelityFooterOrBlankRow(row: string[]): boolean {
  const nonEmpty = row.map((c) => c.trim()).filter(Boolean);
  if (nonEmpty.length === 0) return true;
  if (
    nonEmpty.length === 1 &&
    /^(the values are displayed in|the data and information)/i.test(nonEmpty[0] ?? "")
  ) {
    return true;
  }
  return false;
}

function parseFidelityAction(
  rawAction: string,
  rawQty: number | null
): TransactionType | null {
  const norm = normalizeHeader(rawAction);
  if (!norm) return null;

  if (
    norm.startsWith("you bought") ||
    norm.startsWith("bought") ||
    norm.startsWith("reinvestment") ||
    norm.startsWith("dividend reinvestment") ||
    norm.startsWith("purchase")
  ) {
    return "BUY";
  }

  if (
    norm.startsWith("you sold") ||
    norm.startsWith("sold") ||
    norm.startsWith("redemption")
  ) {
    return "SELL";
  }

  if (norm.includes("split")) {
    return "SPLIT";
  }

  if (
    norm.startsWith("transfer of assets") ||
    norm.startsWith("transferred") ||
    norm.startsWith("shares delivered") ||
    norm.startsWith("shares received")
  ) {
    if (rawQty != null && rawQty < 0) return "TRANSFER_OUT";
    return "TRANSFER_IN";
  }

  return null;
}

function parseFidelityOpenLotsRows(
  headers: string[],
  dataRows: string[][],
  headerRowOffset: number
): { transactions: ParsedTransaction[]; warnings: ParseWarning[] } {
  const norm = headers.map(stripHtmlAndNormalize);
  const dateIdx = norm.indexOf("date acquired");
  const qtyIdx = norm.indexOf("quantity");
  const costBasisIdx = norm.indexOf("cost basis");
  const costPerShareIdx = norm.indexOf("cost basis share");
  const grantDateIdx = norm.indexOf("grant date");
  const shareSourceIdx = norm.indexOf("share source");
  const symbolIdx = findColumnIndex(norm, SYMBOL_ALIASES);
  const isinIdx = findColumnIndex(norm, ISIN_ALIASES);

  const transactions: ParsedTransaction[] = [];
  const warnings: ParseWarning[] = [];

  dataRows.forEach((row, index) => {
    if (isFidelityFooterOrBlankRow(row)) return;
    const rowNumber = index + 2 + headerRowOffset;

    const rawDate = (row[dateIdx] ?? "").trim();
    const date = parseFidelityUsDate(rawDate);
    if (!date) {
      warnings.push({ rowNumber, message: `Invalid or missing Date acquired "${rawDate}"` });
      return;
    }

    const rawQty = parseLocaleNumber(row[qtyIdx]);
    if (rawQty == null || rawQty === 0) {
      warnings.push({ rowNumber, message: `Invalid quantity "${row[qtyIdx] ?? ""}"` });
      return;
    }
    const quantity = Math.abs(rawQty);

    const perShare = costPerShareIdx !== -1 ? parseLocaleNumber(row[costPerShareIdx]) : null;
    const costBasis = costBasisIdx !== -1 ? parseLocaleNumber(row[costBasisIdx]) : null;
    const originalUnitPrice =
      perShare != null && perShare >= 0
        ? roundMoney(perShare, 6)
        : costBasis != null
          ? roundMoney(Math.abs(costBasis) / quantity, 6)
          : null;

    if (originalUnitPrice == null) {
      warnings.push({ rowNumber, message: `Missing cost basis for lot on ${date}` });
      return;
    }

    const symbol = (symbolIdx !== -1 ? (row[symbolIdx] ?? "") : "").trim().toUpperCase();
    const explicitIsin = (isinIdx !== -1 ? (row[isinIdx] ?? "") : "").trim().toUpperCase();
    const isin = explicitIsin || symbol || STOCK_PLAN_ISIN_FALLBACK;
    const instrumentName = symbol || STOCK_PLAN_NAME_FALLBACK;

    const shareSource = shareSourceIdx !== -1 ? (row[shareSourceIdx] ?? "").trim() : "";
    const grantDate = grantDateIdx !== -1 ? (row[grantDateIdx] ?? "").trim() : "";
    const noteParts = ["Fidelity Stock Plan (Open lot)"];
    if (shareSource) noteParts.push(`source: ${shareSource}`);
    if (grantDate && grantDate !== "-") noteParts.push(`grant: ${grantDate}`);

    transactions.push({
      date,
      isin,
      ticker: symbol || null,
      instrumentName,
      assetType: "STOCK",
      type: "BUY",
      quantity,
      unitPriceEur: 0,
      originalCurrency: "USD",
      originalUnitPrice,
      fxRateToEur: null,
      feeEur: 0,
      tobEur: 0,
      fxFeeEur: 0,
      taxWithheldEur: null,
      externalId: null,
      notes: noteParts.join(" · "),
      rowNumber,
    });
  });

  return { transactions, warnings };
}

function parseFidelityClosedLotsRows(
  headers: string[],
  dataRows: string[][],
  headerRowOffset: number
): { transactions: ParsedTransaction[]; warnings: ParseWarning[] } {
  const norm = headers.map(stripHtmlAndNormalize);
  const acquiredIdx = norm.indexOf("date acquired");
  const soldIdx = norm.indexOf("date sold or transferred");
  const qtyIdx = norm.indexOf("quantity");
  const proceedsIdx = norm.indexOf("proceeds");
  const costBasisIdx = norm.indexOf("cost basis");
  const termIdx = norm.indexOf("term");
  const symbolIdx = findColumnIndex(norm, SYMBOL_ALIASES);
  const isinIdx = findColumnIndex(norm, ISIN_ALIASES);

  const transactions: ParsedTransaction[] = [];
  const warnings: ParseWarning[] = [];

  dataRows.forEach((row, index) => {
    if (isFidelityFooterOrBlankRow(row)) return;
    const rowNumber = index + 2 + headerRowOffset;

    const rawAcquired = (row[acquiredIdx] ?? "").trim();
    const rawSold = (row[soldIdx] ?? "").trim();
    const acquiredDate = parseFidelityUsDate(rawAcquired);
    const soldDate = parseFidelityUsDate(rawSold);
    if (!acquiredDate || !soldDate) {
      warnings.push({
        rowNumber,
        message: `Invalid acquired/sold dates ("${rawAcquired}" / "${rawSold}")`,
      });
      return;
    }

    const rawQty = parseLocaleNumber(row[qtyIdx]);
    if (rawQty == null || rawQty === 0) {
      warnings.push({ rowNumber, message: `Invalid quantity "${row[qtyIdx] ?? ""}"` });
      return;
    }
    const quantity = Math.abs(rawQty);

    const proceeds = parseLocaleNumber(row[proceedsIdx]);
    const costBasis = parseLocaleNumber(row[costBasisIdx]);
    if (proceeds == null || costBasis == null) {
      warnings.push({ rowNumber, message: `Missing proceeds or cost basis on ${soldDate}` });
      return;
    }

    const symbol = (symbolIdx !== -1 ? (row[symbolIdx] ?? "") : "").trim().toUpperCase();
    const explicitIsin = (isinIdx !== -1 ? (row[isinIdx] ?? "") : "").trim().toUpperCase();
    const isin = explicitIsin || symbol || STOCK_PLAN_ISIN_FALLBACK;
    const instrumentName = symbol || STOCK_PLAN_NAME_FALLBACK;
    const term = termIdx !== -1 ? (row[termIdx] ?? "").trim() : "";

    transactions.push({
      date: acquiredDate,
      isin,
      ticker: symbol || null,
      instrumentName,
      assetType: "STOCK",
      type: "BUY",
      quantity,
      unitPriceEur: 0,
      originalCurrency: "USD",
      originalUnitPrice: roundMoney(Math.abs(costBasis) / quantity, 6),
      fxRateToEur: null,
      feeEur: 0,
      tobEur: 0,
      fxFeeEur: 0,
      taxWithheldEur: null,
      externalId: null,
      notes: "Fidelity Stock Plan (Closed lot acquisition)",
      rowNumber,
    });

    transactions.push({
      date: soldDate,
      isin,
      ticker: symbol || null,
      instrumentName,
      assetType: "STOCK",
      type: "SELL",
      quantity,
      unitPriceEur: 0,
      originalCurrency: "USD",
      originalUnitPrice: roundMoney(Math.abs(proceeds) / quantity, 6),
      fxRateToEur: null,
      feeEur: 0,
      tobEur: 0,
      fxFeeEur: 0,
      taxWithheldEur: null,
      externalId: null,
      notes: term
        ? `Fidelity Stock Plan (Closed lot sale · ${term})`
        : "Fidelity Stock Plan (Closed lot sale)",
      rowNumber,
    });
  });

  return { transactions, warnings };
}

export function parseFidelityRows(
  headers: string[],
  dataRows: string[][],
  headerRowOffset = 0
): { transactions: ParsedTransaction[]; warnings: ParseWarning[] } {
  if (isFidelityOpenLotsHeaders(headers)) {
    return parseFidelityOpenLotsRows(headers, dataRows, headerRowOffset);
  }
  if (isFidelityClosedLotsHeaders(headers)) {
    return parseFidelityClosedLotsRows(headers, dataRows, headerRowOffset);
  }

  const norm = headers.map(stripHtmlAndNormalize);
  const runDateIdx = findColumnIndex(norm, RUN_DATE_ALIASES);
  const settlementDateIdx = findColumnIndex(norm, SETTLEMENT_DATE_ALIASES);
  const accountIdx = findColumnIndex(norm, ACCOUNT_ALIASES);
  const actionIdx = findColumnIndex(norm, ACTION_ALIASES);
  const symbolIdx = findColumnIndex(norm, SYMBOL_ALIASES);
  const isinIdx = findColumnIndex(norm, ISIN_ALIASES);
  const descIdx = findColumnIndex(norm, DESCRIPTION_ALIASES);
  const secTypeIdx = findColumnIndex(norm, SECURITY_TYPE_ALIASES);
  const qtyIdx = findColumnIndex(norm, QUANTITY_ALIASES);
  const priceIdx = findColumnIndex(norm, PRICE_ALIASES);
  const commissionIdx = findColumnIndex(norm, COMMISSION_ALIASES);
  const feesIdx = findColumnIndex(norm, FEES_ALIASES);
  const currencyIdx = findColumnIndex(norm, CURRENCY_ALIASES);

  const transactions: ParsedTransaction[] = [];
  const warnings: ParseWarning[] = [];

  dataRows.forEach((row, index) => {
    if (isFidelityFooterOrBlankRow(row)) return;
    const rowNumber = index + 2 + headerRowOffset;
    const rawDate = runDateIdx !== -1 ? (row[runDateIdx] ?? "").trim() : "";
    const rawAction = actionIdx !== -1 ? (row[actionIdx] ?? "").trim() : "";
    const symbol = (symbolIdx !== -1 ? (row[symbolIdx] ?? "") : "")
      .trim()
      .toUpperCase();
    const explicitIsin = (isinIdx !== -1 ? (row[isinIdx] ?? "") : "")
      .trim()
      .toUpperCase();

    if (!rawAction && rawDate && !/^\d/.test(rawDate)) {
      return;
    }

    const rawQty = qtyIdx !== -1 ? parseLocaleNumber(row[qtyIdx]) : null;
    const type = parseFidelityAction(rawAction, rawQty);
    if (!type) {
      warnings.push({
        rowNumber,
        message: `Skipped non-trade row "${rawAction}"`,
      });
      return;
    }

    const date =
      parseFidelityUsDate(rawDate) ??
      (settlementDateIdx !== -1
        ? parseFidelityUsDate(row[settlementDateIdx] ?? "")
        : null);
    if (!date) {
      warnings.push({
        rowNumber,
        message: `Invalid or missing date "${rawDate}"`,
      });
      return;
    }

    if (!symbol && !explicitIsin) {
      warnings.push({
        rowNumber,
        message: "Missing Symbol/ISIN",
      });
      return;
    }

    if (rawQty == null || rawQty === 0) {
      warnings.push({
        rowNumber,
        message: `Invalid quantity "${row[qtyIdx] ?? ""}"`,
      });
      return;
    }

    const quantity = Math.abs(rawQty);
    const originalUnitPrice =
      priceIdx !== -1 ? parseLocaleNumber(row[priceIdx]) : null;
    if (originalUnitPrice == null) {
      warnings.push({
        rowNumber,
        message: `Missing price for ${symbol || explicitIsin}`,
      });
      return;
    }

    const originalCurrency =
      (currencyIdx !== -1 ? (row[currencyIdx] ?? "USD") : "USD")
        .trim()
        .toUpperCase() || "USD";

    const isEur = originalCurrency === "EUR";
    const unitPriceEur = isEur ? roundMoney(Math.abs(originalUnitPrice), 6) : 0;
    const fxRateToEur = isEur ? 1 : null;

    if (!isEur) {
      warnings.push({
        rowNumber,
        message: `Pending ECB FX rate for ${originalCurrency} on ${date}`,
      });
    }

    const commission =
      commissionIdx !== -1 ? (parseLocaleNumber(row[commissionIdx]) ?? 0) : 0;
    const fees = feesIdx !== -1 ? (parseLocaleNumber(row[feesIdx]) ?? 0) : 0;
    const totalFee = roundMoney(Math.abs(commission) + Math.abs(fees), 4);

    const description = (descIdx !== -1 ? (row[descIdx] ?? "") : "").trim();
    const secType = (secTypeIdx !== -1 ? (row[secTypeIdx] ?? "") : "").trim();
    const instrumentName = description || symbol || explicitIsin;
    const isin = explicitIsin || symbol;
    const accountLabel =
      accountIdx !== -1 ? (row[accountIdx] ?? "").trim() : "";

    const assetType = inferAssetType(
      `${instrumentName} ${secType}`,
      isin
    );

    transactions.push({
      date,
      isin,
      ticker: symbol || null,
      instrumentName,
      assetType,
      type,
      quantity,
      unitPriceEur,
      originalCurrency,
      originalUnitPrice: roundMoney(Math.abs(originalUnitPrice), 6),
      fxRateToEur,
      feeEur: isEur ? totalFee : 0,
      tobEur: 0,
      fxFeeEur: 0,
      taxWithheldEur: null,
      externalId: null,
      notes: accountLabel ? `Fidelity (${accountLabel})` : "Fidelity US",
      rowNumber,
    });
  });

  return { transactions, warnings };
}
