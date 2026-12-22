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

export function isFidelityHeaders(headers: string[]): boolean {
  const norm = headers.map(normalizeHeader);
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
 * Fidelity US CSV exports (`Accounts_History.csv`) often contain leading blank
 * or account summary lines before the actual CSV header row.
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

function parseFidelityUsDate(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const datePart = (trimmed.split(/[T ]/)[0] ?? "").trim();

  // US MM/DD/YYYY or MM-DD-YYYY
  const usMatch = datePart.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (usMatch) {
    const month = Number(usMatch[1]);
    const day = Number(usMatch[2]);
    const year = Number(usMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 1900) {
      const dt = new Date(Date.UTC(year, month - 1, day));
      if (
        dt.getUTCFullYear() === year &&
        dt.getUTCMonth() === month - 1 &&
        dt.getUTCDate() === day
      ) {
        return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      }
    }
  }

  return parseFlexibleDate(trimmed);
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

export function parseFidelityRows(
  headers: string[],
  dataRows: string[][],
  headerRowOffset = 0
): { transactions: ParsedTransaction[]; warnings: ParseWarning[] } {
  const norm = headers.map(normalizeHeader);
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
    const rowNumber = index + 2 + headerRowOffset;
    const rawDate = runDateIdx !== -1 ? (row[runDateIdx] ?? "").trim() : "";
    const rawAction = actionIdx !== -1 ? (row[actionIdx] ?? "").trim() : "";
    const symbol = (symbolIdx !== -1 ? (row[symbolIdx] ?? "") : "")
      .trim()
      .toUpperCase();
    const explicitIsin = (isinIdx !== -1 ? (row[isinIdx] ?? "") : "")
      .trim()
      .toUpperCase();

    if (!rawDate && !rawAction && !symbol) return;

    // Skip Fidelity footer / disclaimer lines
    if (
      !rawAction &&
      rawDate &&
      !/^\d/.test(rawDate)
    ) {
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
