import type { ParsedTransaction, ParseWarning } from "./types";
import {
  findColumnIndex,
  inferAssetType,
  normalizeHeader,
  parseFlexibleDate,
  parseLocaleNumber,
  parseTransactionType,
  roundMoney,
} from "./parsingUtils";

const DATE_ALIASES = [
  "Uitvoeringsdatum",
  "Transactiedatum",
  "Execution date",
  "Trade date",
  "Date d'exécution",
  "Date de transaction",
  "Datum",
  "Date",
];
const TYPE_ALIASES = [
  "Richting",
  "Transactietype",
  "Aankoop/Verkoop",
  "Direction",
  "Side",
  "Sens",
  "Type d'opération",
  "Opération",
  "Type",
];
const NAME_ALIASES = [
  "Naam",
  "Effect",
  "Waarde",
  "Security",
  "Name",
  "Instrument",
  "Nom",
  "Titre",
  "Valeur",
];
const ISIN_ALIASES = ["ISIN", "ISIN-code", "ISIN code", "Code ISIN"];
const QUANTITY_ALIASES = ["Aantal", "Hoeveelheid", "Quantity", "Quantité"];
const PRICE_ALIASES = [
  "Koers",
  "Uitvoeringskoers",
  "Prijs",
  "Execution price",
  "Price",
  "Cours",
  "Prix d'exécution",
  "Prix",
];
const CURRENCY_ALIASES = ["Munt", "Valuta", "Munteenheid", "Currency", "Devise"];
const FX_RATE_ALIASES = [
  "Wisselkoers",
  "Koers munt",
  "Exchange rate",
  "FX rate",
  "Taux de change",
];
const GROSS_EUR_ALIASES = [
  "Brutobedrag EUR",
  "Brutobedrag",
  "Gross amount EUR",
  "Gross amount",
  "Montant brut EUR",
  "Montant brut",
];
const FEE_ALIASES = [
  "Makelaarsloon",
  "Makelaarskosten",
  "Brokerage",
  "Commission",
  "Frais de courtage",
  "Courtage",
  "Kosten",
  "Frais",
];
const TOB_ALIASES = [
  "Beurstaks",
  "TOB",
  "Stock exchange tax",
  "Taxe boursière",
  "Taks",
];
const FX_FEE_ALIASES = ["Wisselkosten", "FX fee", "Frais de change"];
const TAX_WITHHELD_ALIASES = [
  "Meerwaardebelasting",
  "Withholding tax",
  "Tax withheld",
  "Impôt retenu",
];
const EXTERNAL_ID_ALIASES = [
  "Referentie",
  "Transactiereferentie",
  "Ordernummer",
  "Reference",
  "Order number",
  "Order ID",
  "Référence",
  "Numéro d'ordre",
];

export function isBoleroHeaders(headers: string[]): boolean {
  const norm = headers.map(normalizeHeader);
  const hasIsin = findColumnIndex(norm, ISIN_ALIASES) !== -1;
  const hasQty = findColumnIndex(norm, QUANTITY_ALIASES) !== -1;
  const hasPrice = findColumnIndex(norm, PRICE_ALIASES) !== -1;
  const hasType = findColumnIndex(norm, TYPE_ALIASES) !== -1;
  if (!hasIsin || !hasQty || !hasPrice || !hasType) return false;

  const hasBoleroCue = norm.some((h) =>
    [
      "uitvoeringsdatum",
      "makelaarsloon",
      "makelaarskosten",
      "richting",
      "brutobedrag",
      "brutobedrag eur",
      "date d execution",
      "frais de courtage",
      "montant brut",
      "montant brut eur",
      "execution date",
      "execution price",
      "stock exchange tax",
      "brokerage",
      "sens",
    ].includes(h)
  );
  return hasBoleroCue;
}

export function parseBoleroRows(
  headers: string[],
  dataRows: string[][]
): { transactions: ParsedTransaction[]; warnings: ParseWarning[] } {
  const norm = headers.map(normalizeHeader);
  const dateIdx = findColumnIndex(norm, DATE_ALIASES);
  const typeIdx = findColumnIndex(norm, TYPE_ALIASES);
  const nameIdx = findColumnIndex(norm, NAME_ALIASES);
  const isinIdx = findColumnIndex(norm, ISIN_ALIASES);
  const qtyIdx = findColumnIndex(norm, QUANTITY_ALIASES);
  const priceIdx = findColumnIndex(norm, PRICE_ALIASES);
  const currencyIdx = findColumnIndex(norm, CURRENCY_ALIASES);
  const fxRateIdx = findColumnIndex(norm, FX_RATE_ALIASES);
  const grossEurIdx = findColumnIndex(norm, GROSS_EUR_ALIASES);
  const feeIdx = findColumnIndex(norm, FEE_ALIASES);
  const tobIdx = findColumnIndex(norm, TOB_ALIASES);
  const fxFeeIdx = findColumnIndex(norm, FX_FEE_ALIASES);
  const taxWithheldIdx = findColumnIndex(norm, TAX_WITHHELD_ALIASES);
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
    const fxRate = fxRateIdx !== -1 ? parseLocaleNumber(row[fxRateIdx]) : null;

    let unitPriceEur: number | null = null;
    let fxRateToEur: number | null = originalCurrency === "EUR" ? 1 : null;

    // Strictly derive unitPriceEur from gross amount (before brokerage/TOB/FX fees) or Koers * FX rate
    if (grossEur != null && grossEur !== 0) {
      unitPriceEur = roundMoney(Math.abs(grossEur) / quantity, 6);
      if (originalCurrency !== "EUR" && originalUnitPrice != null && originalUnitPrice !== 0) {
        fxRateToEur = roundMoney(unitPriceEur / Math.abs(originalUnitPrice), 6);
      }
    } else if (originalUnitPrice != null) {
      if (originalCurrency === "EUR") {
        unitPriceEur = roundMoney(Math.abs(originalUnitPrice), 6);
        fxRateToEur = 1;
      } else if (fxRate != null && fxRate > 0) {
        fxRateToEur = roundMoney(fxRate, 6);
        unitPriceEur = roundMoney(Math.abs(originalUnitPrice) * fxRate, 6);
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
    const taxWithheldRaw =
      taxWithheldIdx !== -1 ? parseLocaleNumber(row[taxWithheldIdx]) : null;

    const instrumentName = (nameIdx !== -1 ? (row[nameIdx] ?? isin) : isin).trim() || isin;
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
      taxWithheldEur: taxWithheldRaw != null ? Math.abs(taxWithheldRaw) : null,
      externalId,
      notes: null,
      rowNumber,
    });
  });

  return { transactions, warnings };
}
