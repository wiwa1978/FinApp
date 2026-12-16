import type { ParsedTransaction, ParseWarning } from "./types";
import {
  findColumnIndex,
  inferAssetType,
  normalizeHeader,
  parseFlexibleDate,
  parseLocaleNumber,
  parseTransactionType,
  roundMoney,
  type ParsedXlsxSheet,
} from "./parsingUtils";

const DATE_ALIASES = [
  "Trade Date",
  "Transactiedatum",
  "Date de transaction",
  "Date de négociation",
  "Value Date",
  "Datum",
  "Date",
];
const INSTRUMENT_ALIASES = [
  "Instrument",
  "Product",
  "Omschrijving",
  "Description",
  "Effect",
];
const ISIN_ALIASES = ["ISIN", "ISIN Code", "Code ISIN", "ISIN-code"];
const TYPE_ALIASES = [
  "Buy/Sell",
  "Koop/Verkoop",
  "Achat/Vente",
  "Event",
  "Type",
  "Actie",
  "Opération",
];
const QUANTITY_ALIASES = ["Amount", "Quantity", "Aantal", "Quantité", "Volume"];
const PRICE_ALIASES = ["Price", "Trade Price", "Koers", "Prijs", "Cours", "Prix"];
const CURRENCY_ALIASES = [
  "Currency",
  "Instrument Currency",
  "Valuta",
  "Munt",
  "Devise",
];
const FX_RATE_ALIASES = [
  "Conversion Rate",
  "Exchange Rate",
  "Wisselkoers",
  "Koers omrekening",
  "Taux de conversion",
  "Taux de change",
];
const GROSS_EUR_ALIASES = [
  "Trade Value EUR",
  "Gross Amount EUR",
  "Bruto waarde EUR",
];
const FEE_ALIASES = [
  "Commission",
  "Commissie",
  "Courtage",
  "Brokerage",
  "Costs",
  "Kosten",
  "Frais",
];
const TOB_ALIASES = [
  "TOB",
  "Beurstaks",
  "Taxe boursière",
  "Stamp Duty",
  "Transaction Tax",
];
const FX_FEE_ALIASES = [
  "FX Fee",
  "FX Cost",
  "Currency Conversion Fee",
  "Wisselkosten",
  "Frais de change",
];
const EXTERNAL_ID_ALIASES = [
  "Trade ID",
  "Transaction ID",
  "Transactienummer",
  "ID de transaction",
  "Order ID",
];

export function isSaxoHeaders(headers: string[]): boolean {
  const norm = headers.map(normalizeHeader);
  const hasIsin = findColumnIndex(norm, ISIN_ALIASES) !== -1;
  const hasPrice = findColumnIndex(norm, PRICE_ALIASES) !== -1;
  const hasQty = findColumnIndex(norm, QUANTITY_ALIASES) !== -1;
  const hasType = findColumnIndex(norm, TYPE_ALIASES) !== -1;
  if (!hasIsin || !hasPrice || !hasQty || !hasType) return false;

  // Distinguish Saxo from Bolero (Bolero uses Uitvoeringsdatum / Makelaarsloon / Richting / Brutobedrag)
  const hasBoleroExclusive = norm.some((h) =>
    [
      "uitvoeringsdatum",
      "makelaarsloon",
      "richting",
      "brutobedrag",
      "date d execution",
      "frais de courtage",
      "execution date",
      "stock exchange tax",
    ].includes(h)
  );
  if (hasBoleroExclusive) return false;

  const hasSaxoCue = norm.some((h) =>
    [
      "buy sell",
      "koop verkoop",
      "achat vente",
      "conversion rate",
      "taux de conversion",
      "trade id",
      "transactienummer",
      "id de transaction",
      "trade date",
      "instrument",
    ].includes(h)
  );
  return hasSaxoCue;
}

export function parseSaxoRows(
  headers: string[],
  dataRows: string[][]
): { transactions: ParsedTransaction[]; warnings: ParseWarning[] } {
  const norm = headers.map(normalizeHeader);
  const dateIdx = findColumnIndex(norm, DATE_ALIASES);
  const instrumentIdx = findColumnIndex(norm, INSTRUMENT_ALIASES);
  const isinIdx = findColumnIndex(norm, ISIN_ALIASES);
  const typeIdx = findColumnIndex(norm, TYPE_ALIASES);
  const qtyIdx = findColumnIndex(norm, QUANTITY_ALIASES);
  const priceIdx = findColumnIndex(norm, PRICE_ALIASES);
  const currencyIdx = findColumnIndex(norm, CURRENCY_ALIASES);
  const fxRateIdx = findColumnIndex(norm, FX_RATE_ALIASES);
  const grossEurIdx = findColumnIndex(norm, GROSS_EUR_ALIASES);
  const feeIdx = findColumnIndex(norm, FEE_ALIASES);
  const tobIdx = findColumnIndex(norm, TOB_ALIASES);
  const fxFeeIdx = findColumnIndex(norm, FX_FEE_ALIASES);
  const externalIdIdx = findColumnIndex(norm, EXTERNAL_ID_ALIASES);

  const transactions: ParsedTransaction[] = [];
  const warnings: ParseWarning[] = [];

  dataRows.forEach((row, index) => {
    const rowNumber = index + 2;
    const rawDate = dateIdx !== -1 ? (row[dateIdx] ?? "") : "";
    const isin = (isinIdx !== -1 ? (row[isinIdx] ?? "") : "").trim().toUpperCase();
    const rawType = typeIdx !== -1 ? (row[typeIdx] ?? "") : "";

    if (!rawDate && !isin && !rawType) return;

    const type = parseTransactionType(rawType);
    if (!type) {
      warnings.push({
        rowNumber,
        message: `Skipped non-trade row with type "${rawType}"`,
      });
      return;
    }

    const date = parseFlexibleDate(rawDate);
    if (!date) {
      warnings.push({ rowNumber, message: `Invalid or missing date "${rawDate}"` });
      return;
    }

    if (!isin) {
      warnings.push({ rowNumber, message: "Missing ISIN" });
      return;
    }

    const rawQty = qtyIdx !== -1 ? parseLocaleNumber(row[qtyIdx]) : null;
    if (rawQty == null || rawQty === 0) {
      warnings.push({ rowNumber, message: `Invalid quantity "${row[qtyIdx] ?? ""}"` });
      return;
    }
    const quantity = Math.abs(rawQty);

    const originalUnitPrice = priceIdx !== -1 ? parseLocaleNumber(row[priceIdx]) : null;
    const originalCurrency =
      (currencyIdx !== -1 ? (row[currencyIdx] ?? "EUR") : "EUR").trim().toUpperCase() || "EUR";
    const grossEur = grossEurIdx !== -1 ? parseLocaleNumber(row[grossEurIdx]) : null;
    const conversionRate = fxRateIdx !== -1 ? parseLocaleNumber(row[fxRateIdx]) : null;

    let unitPriceEur: number | null = null;
    let fxRateToEur: number | null = originalCurrency === "EUR" ? 1 : null;

    if (grossEur != null && grossEur !== 0) {
      unitPriceEur = roundMoney(Math.abs(grossEur) / quantity, 6);
      if (originalCurrency !== "EUR" && originalUnitPrice != null && originalUnitPrice !== 0) {
        fxRateToEur = roundMoney(unitPriceEur / Math.abs(originalUnitPrice), 6);
      }
    } else if (originalUnitPrice != null) {
      if (originalCurrency === "EUR") {
        unitPriceEur = roundMoney(Math.abs(originalUnitPrice), 6);
        fxRateToEur = 1;
      } else if (conversionRate != null && conversionRate > 0) {
        fxRateToEur = roundMoney(conversionRate, 6);
        unitPriceEur = roundMoney(Math.abs(originalUnitPrice) * conversionRate, 6);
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
    const tobRaw = tobIdx !== -1 ? parseLocaleNumber(row[tobIdx]) : null;
    const fxFeeRaw = fxFeeIdx !== -1 ? parseLocaleNumber(row[fxFeeIdx]) : null;
    const instrumentName =
      (instrumentIdx !== -1 ? (row[instrumentIdx] ?? isin) : isin).trim() || isin;
    const externalId =
      externalIdIdx !== -1 && row[externalIdIdx]?.trim()
        ? row[externalIdIdx].trim()
        : null;

    transactions.push({
      date,
      isin,
      instrumentName,
      assetType: inferAssetType(instrumentName),
      type,
      quantity,
      unitPriceEur,
      originalCurrency,
      originalUnitPrice:
        originalUnitPrice != null ? Math.abs(originalUnitPrice) : unitPriceEur,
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

const XLSX_TRADE_DATE_ALIASES = [
  "Aangepaste transactiedatum",
  "Adjusted trade date",
  "Trade execution date",
  "Transactiedatum",
  "Trade Date",
];
const XLSX_TRADE_EVENT_ALIASES = ["Trade Event Type", "Event"];
const XLSX_TRADE_QTY_ALIASES = ["Traded Quantity", "Quantity", "Aantal"];
const XLSX_TRADE_PRICE_ALIASES = ["Prijs", "Price", "Trade Price", "Koers"];
const XLSX_ISIN_ALIASES = ["Instrument ISIN", "ISIN", "ISIN Code", "Code ISIN"];
const XLSX_INSTRUMENT_CCY_ALIASES = [
  "Instrumentvaluta",
  "Instrument Currency",
  "Currency",
  "Valuta",
];
const XLSX_TX_ID_ALIASES = [
  "Transactie-ID",
  "Transaction ID",
  "Trade ID",
  "Transactienummer",
];
const XLSX_CORPORATE_ACTION_ID_ALIASES = [
  "Corporate action-Id",
  "Corporate Action ID",
  "Corporate action ID",
];
const XLSX_ACTION_DESC_ALIASES = ["Acties", "Actions", "Action"];
const XLSX_SYMBOL_ALIASES = [
  "Instrumentsymbool",
  "Instrument Symbol",
  "Symbol",
  "Ticker",
];
const XLSX_FX_RATE_ALIASES = [
  "Omrekeningskoers",
  "Conversion Rate",
  "Exchange Rate",
  "Wisselkoers",
];
const XLSX_CONVERSION_COST_ALIASES = [
  "Conversion cost",
  "Omrekeningskosten",
  "FX Fee",
  "FX Cost",
];
const XLSX_AMOUNT_TYPE_ALIASES = ["Amount Type", "Bedragtype"];
const XLSX_BOOKED_AMOUNT_ALIASES = ["Boekingsbedrag", "Booked Amount"];

function findTradeDetailSheet(sheets: ParsedXlsxSheet[]): ParsedXlsxSheet | undefined {
  return sheets.find((sheet) => {
    const headers = sheet.matrix[0];
    if (!headers) return false;
    const norm = headers.map(normalizeHeader);
    return (
      findColumnIndex(norm, XLSX_TRADE_EVENT_ALIASES) !== -1 &&
      findColumnIndex(norm, XLSX_TRADE_QTY_ALIASES) !== -1 &&
      findColumnIndex(norm, XLSX_TRADE_PRICE_ALIASES) !== -1 &&
      findColumnIndex(norm, XLSX_ISIN_ALIASES) !== -1
    );
  });
}

function findSummarySheet(
  sheets: ParsedXlsxSheet[],
  tradeSheet: ParsedXlsxSheet
): ParsedXlsxSheet | undefined {
  return sheets.find((sheet) => {
    if (sheet === tradeSheet) return false;
    const headers = sheet.matrix[0];
    if (!headers) return false;
    const norm = headers.map(normalizeHeader);
    return (
      findColumnIndex(norm, XLSX_TX_ID_ALIASES) !== -1 &&
      findColumnIndex(norm, XLSX_FX_RATE_ALIASES) !== -1 &&
      findColumnIndex(norm, XLSX_AMOUNT_TYPE_ALIASES) === -1
    );
  });
}

function findBookingsSheet(sheets: ParsedXlsxSheet[]): ParsedXlsxSheet | undefined {
  return sheets.find((sheet) => {
    const headers = sheet.matrix[0];
    if (!headers) return false;
    const norm = headers.map(normalizeHeader);
    return (
      findColumnIndex(norm, XLSX_TX_ID_ALIASES) !== -1 &&
      findColumnIndex(norm, XLSX_AMOUNT_TYPE_ALIASES) !== -1 &&
      findColumnIndex(norm, XLSX_BOOKED_AMOUNT_ALIASES) !== -1
    );
  });
}

const SAXO_EXCHANGE_SUFFIX_MAP: Record<string, string> = {
  xbru: ".BR",
  xams: ".AS",
  xpar: ".PA",
  xetr: ".DE",
  xfra: ".F",
  xlon: ".L",
  xswx: ".SW",
  xmil: ".MI",
  xmad: ".MC",
  xlux: ".LU",
  xhkg: ".HK",
  xtse: ".TO",
  xnys: "",
  xnas: "",
  arcx: "",
  bats: "",
  xase: "",
};

function mapSaxoSymbolToTicker(rawSymbol: string | undefined): string | null {
  const trimmed = (rawSymbol ?? "").trim();
  if (!trimmed) return null;
  const colonIdx = trimmed.indexOf(":");
  const rawBase = (colonIdx !== -1 ? trimmed.slice(0, colonIdx) : trimmed).trim();
  const mic = colonIdx !== -1 ? trimmed.slice(colonIdx + 1).trim().toLowerCase() : "";
  if (!rawBase) return null;

  let base = rawBase.replace(/^([A-Z]{2,})([a-z])$/, (_, p1: string, p2: string) => {
    return `${p1}-${p2.toUpperCase()}`;
  });
  if (mic === "xhkg" && /^0\d{4}$/.test(base)) {
    base = base.slice(1);
  }
  const suffix = mic in SAXO_EXCHANGE_SUFFIX_MAP ? SAXO_EXCHANGE_SUFFIX_MAP[mic] : "";
  return `${base.toUpperCase()}${suffix}`;
}

export function isSaxoWorkbook(sheets: ParsedXlsxSheet[]): boolean {
  return findTradeDetailSheet(sheets) !== undefined;
}

export function parseSaxoWorkbook(sheets: ParsedXlsxSheet[]): {
  headers: string[];
  dataRows: string[][];
  transactions: ParsedTransaction[];
  warnings: ParseWarning[];
  cashBalanceEur: number | null;
} {
  const tradeSheet = findTradeDetailSheet(sheets);
  if (!tradeSheet || !tradeSheet.matrix[0]) {
    return {
      headers: [],
      dataRows: [],
      transactions: [],
      warnings: [],
      cashBalanceEur: null,
    };
  }

  const summarySheet = findSummarySheet(sheets, tradeSheet);
  const bookingsSheet = findBookingsSheet(sheets);

  const summaryByTxId = new Map<
    string,
    { fxRate: number | null; fxFeeEur: number; bookedAmount: number | null }
  >();
  let cashBalanceSum = 0;
  let hasBookedAmounts = false;
  if (summarySheet && summarySheet.matrix[0]) {
    const sNorm = summarySheet.matrix[0].map(normalizeHeader);
    const sTxIdIdx = findColumnIndex(sNorm, XLSX_TX_ID_ALIASES);
    const sFxIdx = findColumnIndex(sNorm, XLSX_FX_RATE_ALIASES);
    const sConvCostIdx = findColumnIndex(sNorm, XLSX_CONVERSION_COST_ALIASES);
    const sBookedAmtIdx = findColumnIndex(sNorm, XLSX_BOOKED_AMOUNT_ALIASES);

    for (const row of summarySheet.matrix.slice(1)) {
      const bookedAmount =
        sBookedAmtIdx !== -1 ? parseLocaleNumber(row[sBookedAmtIdx]) : null;
      if (bookedAmount != null) {
        cashBalanceSum += bookedAmount;
        hasBookedAmounts = true;
      }
      const txId = (row[sTxIdIdx] ?? "").trim();
      if (!txId) continue;
      const fxRate = sFxIdx !== -1 ? parseLocaleNumber(row[sFxIdx]) : null;
      const convCost = sConvCostIdx !== -1 ? parseLocaleNumber(row[sConvCostIdx]) : null;
      summaryByTxId.set(txId, {
        fxRate,
        fxFeeEur: convCost != null ? Math.abs(convCost) : 0,
        bookedAmount,
      });
    }
  }
  const cashBalanceEur = hasBookedAmounts ? roundMoney(cashBalanceSum, 2) : null;

  const bookingsByTxId = new Map<string, { feeEur: number; tobEur: number }>();
  if (bookingsSheet && bookingsSheet.matrix[0]) {
    const bNorm = bookingsSheet.matrix[0].map(normalizeHeader);
    const bTxIdIdx = findColumnIndex(bNorm, XLSX_TX_ID_ALIASES);
    const bTypeIdx = findColumnIndex(bNorm, XLSX_AMOUNT_TYPE_ALIASES);
    const bAmtIdx = findColumnIndex(bNorm, XLSX_BOOKED_AMOUNT_ALIASES);

    for (const row of bookingsSheet.matrix.slice(1)) {
      const txId = (row[bTxIdIdx] ?? "").trim();
      if (!txId) continue;
      const amountType = normalizeHeader(row[bTypeIdx] ?? "");
      const amount = parseLocaleNumber(row[bAmtIdx]);
      if (amount == null || amount === 0) continue;

      const entry = bookingsByTxId.get(txId) ?? { feeEur: 0, tobEur: 0 };
      if (
        amountType.includes("aandeelbedrag") ||
        amountType.includes("share amount") ||
        amountType.includes("trade amount")
      ) {
        // Trade principal, not a friction cost
      } else if (
        amountType.includes("beurstaks") ||
        amountType.includes("tob") ||
        amountType.includes("stock exchange tax") ||
        amountType.includes("taxe boursiere")
      ) {
        entry.tobEur = roundMoney(entry.tobEur + Math.abs(amount), 6);
      } else {
        entry.feeEur = roundMoney(entry.feeEur + Math.abs(amount), 6);
      }
      bookingsByTxId.set(txId, entry);
    }
  }

  const headers = tradeSheet.matrix[0];
  const dataRows = tradeSheet.matrix.slice(1);
  const norm = headers.map(normalizeHeader);

  const dateIdx = findColumnIndex(norm, XLSX_TRADE_DATE_ALIASES);
  const eventIdx = findColumnIndex(norm, XLSX_TRADE_EVENT_ALIASES);
  const qtyIdx = findColumnIndex(norm, XLSX_TRADE_QTY_ALIASES);
  const priceIdx = findColumnIndex(norm, XLSX_TRADE_PRICE_ALIASES);
  const instrumentIdx = findColumnIndex(norm, INSTRUMENT_ALIASES);
  const isinIdx = findColumnIndex(norm, XLSX_ISIN_ALIASES);
  const ccyIdx = findColumnIndex(norm, XLSX_INSTRUMENT_CCY_ALIASES);
  const txIdIdx = findColumnIndex(norm, XLSX_TX_ID_ALIASES);
  const corporateActionIdIdx = findColumnIndex(norm, XLSX_CORPORATE_ACTION_ID_ALIASES);
  const actionDescIdx = findColumnIndex(norm, XLSX_ACTION_DESC_ALIASES);
  const symbolIdx = findColumnIndex(norm, XLSX_SYMBOL_ALIASES);

  const transactions: ParsedTransaction[] = [];
  const warnings: ParseWarning[] = [];
  const corporateActionLegs = new Map<
    string,
    {
      isin: string;
      date: string;
      soldQty: number;
      boughtQty: number;
      actionDesc: string;
      instrumentName: string;
    }
  >();

  dataRows.forEach((row, index) => {
    const rowNumber = index + 2;
    const rawDate = dateIdx !== -1 ? (row[dateIdx] ?? "") : "";
    const isin = (isinIdx !== -1 ? (row[isinIdx] ?? "") : "").trim().toUpperCase();
    const rawEvent = eventIdx !== -1 ? (row[eventIdx] ?? "") : "";

    if (!rawDate && !isin && !rawEvent) return;

    const corporateActionId =
      corporateActionIdIdx !== -1 ? (row[corporateActionIdIdx] ?? "").trim() : "";
    if (corporateActionId) {
      const caType = parseTransactionType(rawEvent);
      const caDate = parseFlexibleDate(rawDate);
      const caQty = qtyIdx !== -1 ? parseLocaleNumber(row[qtyIdx]) : null;
      const actionDesc =
        actionDescIdx !== -1 ? (row[actionDescIdx] ?? "").trim() : rawEvent;
      const caName =
        (instrumentIdx !== -1 ? (row[instrumentIdx] ?? isin) : isin).trim() || isin;
      if (isin && caDate && caQty != null && caQty !== 0 && (caType === "BUY" || caType === "SELL")) {
        const caKey = `${corporateActionId}::${isin}::${caDate}`;
        const leg = corporateActionLegs.get(caKey) ?? {
          isin,
          date: caDate,
          soldQty: 0,
          boughtQty: 0,
          actionDesc,
          instrumentName: caName,
        };
        if (caType === "SELL") {
          leg.soldQty += Math.abs(caQty);
        } else {
          leg.boughtQty += Math.abs(caQty);
        }
        corporateActionLegs.set(caKey, leg);
      }
      warnings.push({
        rowNumber,
        message: `Skipped corporate action "${actionDesc || corporateActionId}"`,
      });
      return;
    }

    const type = parseTransactionType(rawEvent);
    if (!type) {
      warnings.push({
        rowNumber,
        message: `Skipped non-trade row with type "${rawEvent}"`,
      });
      return;
    }

    const date = parseFlexibleDate(rawDate);
    if (!date) {
      warnings.push({ rowNumber, message: `Invalid or missing date "${rawDate}"` });
      return;
    }

    if (!isin) {
      warnings.push({ rowNumber, message: "Missing ISIN" });
      return;
    }

    const rawQty = qtyIdx !== -1 ? parseLocaleNumber(row[qtyIdx]) : null;
    if (rawQty == null || rawQty === 0) {
      warnings.push({ rowNumber, message: `Invalid quantity "${row[qtyIdx] ?? ""}"` });
      return;
    }
    const quantity = Math.abs(rawQty);

    const originalUnitPrice = priceIdx !== -1 ? parseLocaleNumber(row[priceIdx]) : null;
    if (originalUnitPrice == null) {
      warnings.push({ rowNumber, message: `Could not derive EUR unit price for ${isin}` });
      return;
    }

    const originalCurrency =
      (ccyIdx !== -1 ? (row[ccyIdx] ?? "EUR") : "EUR").trim().toUpperCase() || "EUR";
    const externalId =
      txIdIdx !== -1 && row[txIdIdx]?.trim() ? row[txIdIdx].trim() : null;
    const summary = externalId ? summaryByTxId.get(externalId) : undefined;
    const bookings = externalId ? bookingsByTxId.get(externalId) : undefined;

    let unitPriceEur: number;
    let fxRateToEur: number | null = originalCurrency === "EUR" ? 1 : null;

    const hasRealBrokerFx =
      summary?.fxRate != null &&
      summary.fxRate > 0 &&
      !(summary.fxRate === 1 && summary.bookedAmount === 0);

    if (originalCurrency === "EUR") {
      unitPriceEur = roundMoney(Math.abs(originalUnitPrice), 6);
      fxRateToEur = 1;
    } else if (hasRealBrokerFx && summary?.fxRate != null) {
      fxRateToEur = roundMoney(summary.fxRate, 6);
      unitPriceEur = roundMoney(Math.abs(originalUnitPrice) * summary.fxRate, 6);
    } else {
      fxRateToEur = null;
      unitPriceEur = 0;
      warnings.push({
        rowNumber,
        message: `Pending ECB FX rate for ${originalCurrency} on ${date}`,
      });
    }

    const instrumentName =
      (instrumentIdx !== -1 ? (row[instrumentIdx] ?? isin) : isin).trim() || isin;
    const ticker =
      symbolIdx !== -1 ? mapSaxoSymbolToTicker(row[symbolIdx]) : null;

    transactions.push({
      date,
      isin,
      ticker,
      instrumentName,
      assetType: inferAssetType(instrumentName),
      type,
      quantity,
      unitPriceEur,
      originalCurrency,
      originalUnitPrice: Math.abs(originalUnitPrice),
      fxRateToEur,
      feeEur: bookings?.feeEur ?? 0,
      tobEur: bookings?.tobEur ?? 0,
      fxFeeEur: summary?.fxFeeEur ?? 0,
      taxWithheldEur: null,
      externalId,
      notes: null,
      rowNumber,
    });
  });

  // Apply paired split/reverse-split/conversion corporate-action ratios to earlier lots
  const splitAdjustments = Array.from(corporateActionLegs.values())
    .filter((leg) => leg.soldQty > 0 && leg.boughtQty > 0)
    .map((leg) => ({
      isin: leg.isin,
      date: leg.date,
      ratio: leg.boughtQty / leg.soldQty,
    }))
    .filter((adj) => Number.isFinite(adj.ratio) && adj.ratio > 0 && Math.abs(adj.ratio - 1) > 1e-6)
    .sort((a, b) => a.date.localeCompare(b.date));

  for (const adj of splitAdjustments) {
    for (const tx of transactions) {
      if (tx.isin === adj.isin && tx.date < adj.date) {
        tx.quantity = roundMoney(tx.quantity * adj.ratio, 6);
        tx.unitPriceEur = roundMoney(tx.unitPriceEur / adj.ratio, 6);
        if (tx.originalUnitPrice != null) {
          tx.originalUnitPrice = roundMoney(tx.originalUnitPrice / adj.ratio, 6);
        }
      }
    }
  }

  // Handle cross-ISIN ADR <-> ordinary share conversions (e.g. Saxo logs both legs under the source ADR ISIN,
  // while subsequent sells happen under the target local ISIN with the same issuer name)
  const normalizeIssuerName = (name: string) =>
    name
      .toLowerCase()
      .replace(/\s*-\s*(adr|ads|gdr)\b/g, "")
      .replace(/\b(adr|ads|gdr)\b/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();

  const netQtyByIsin = new Map<string, number>();
  for (const tx of transactions) {
    const prev = netQtyByIsin.get(tx.isin) ?? 0;
    if (tx.type === "BUY" || tx.type === "TRANSFER_IN") {
      netQtyByIsin.set(tx.isin, prev + tx.quantity);
    } else if (tx.type === "SELL" || tx.type === "TRANSFER_OUT") {
      netQtyByIsin.set(tx.isin, prev - tx.quantity);
    }
  }

  for (const leg of corporateActionLegs.values()) {
    const descLower = leg.actionDesc.toLowerCase();
    if (!descLower.includes("conversi") && !descLower.includes("conversion")) {
      continue;
    }
    if (leg.soldQty <= 0 || leg.boughtQty <= 0) continue;
    const ratio = leg.boughtQty / leg.soldQty;
    if (!Number.isFinite(ratio) || Math.abs(ratio - 1) <= 1e-6) continue;

    const sourceNet = netQtyByIsin.get(leg.isin) ?? 0;
    if (sourceNet + 1e-6 < leg.boughtQty) continue;

    const sourceIssuer = normalizeIssuerName(leg.instrumentName);
    const matchingTarget = transactions.find((tx) => {
      if (tx.isin === leg.isin) return false;
      const targetNet = netQtyByIsin.get(tx.isin) ?? 0;
      if (targetNet >= -1e-6) return false;
      return normalizeIssuerName(tx.instrumentName) === sourceIssuer;
    });

    if (!matchingTarget) continue;
    const targetIsin = matchingTarget.isin;
    const targetDeficit = -(netQtyByIsin.get(targetIsin) ?? 0);
    const transferQty = roundMoney(Math.min(leg.boughtQty, targetDeficit, sourceNet), 6);
    if (transferQty <= 1e-6) continue;

    const sourceTx = transactions.find(
      (tx) => tx.isin === leg.isin && (tx.type === "BUY" || tx.type === "TRANSFER_IN")
    );
    if (!sourceTx) continue;

    transactions.push({
      date: leg.date,
      isin: leg.isin,
      ticker: sourceTx.ticker ?? null,
      instrumentName: sourceTx.instrumentName,
      assetType: sourceTx.assetType,
      type: "TRANSFER_OUT",
      quantity: transferQty,
      unitPriceEur: sourceTx.unitPriceEur,
      originalCurrency: sourceTx.originalCurrency,
      originalUnitPrice: sourceTx.originalUnitPrice,
      fxRateToEur: sourceTx.fxRateToEur,
      feeEur: 0,
      tobEur: 0,
      fxFeeEur: 0,
      taxWithheldEur: null,
      externalId: null,
      notes: `Auto-matched conversion to ${targetIsin}`,
      rowNumber: sourceTx.rowNumber,
    });

    transactions.push({
      date: leg.date,
      isin: targetIsin,
      ticker: matchingTarget.ticker ?? null,
      instrumentName: matchingTarget.instrumentName,
      assetType: matchingTarget.assetType,
      type: "TRANSFER_IN",
      quantity: transferQty,
      unitPriceEur: sourceTx.unitPriceEur,
      originalCurrency: sourceTx.originalCurrency,
      originalUnitPrice: sourceTx.originalUnitPrice,
      fxRateToEur: sourceTx.fxRateToEur,
      feeEur: 0,
      tobEur: 0,
      fxFeeEur: 0,
      taxWithheldEur: null,
      externalId: null,
      notes: `Auto-matched conversion from ${leg.isin}`,
      rowNumber: matchingTarget.rowNumber,
    });

    netQtyByIsin.set(leg.isin, sourceNet - transferQty);
    netQtyByIsin.set(targetIsin, (netQtyByIsin.get(targetIsin) ?? 0) + transferQty);
  }

  return { headers, dataRows, transactions, warnings, cashBalanceEur };
}
