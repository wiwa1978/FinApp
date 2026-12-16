import { parseFlexibleDate, parseLocaleNumber } from "./parsingUtils";
import type { ParsedDividend } from "./types";

function getCol(row: Record<string, string>, candidates: string[]): string {
  for (const key of Object.keys(row)) {
    const norm = key.trim().toLowerCase();
    for (const c of candidates) {
      if (norm === c || norm.includes(c)) {
        const val = row[key]?.trim();
        if (val) return val;
      }
    }
  }
  return "";
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Extracts dividend payouts, foreign withholding taxes, and Belgian 30% RV from
 * DEGIRO Account statements (NL/EN/FR) and Saxo Bank cash/corporate-action exports.
 * Merges gross dividend + same-day withholding tax lines for the same ISIN.
 */
export function parseBrokerDividends(
  rows: Array<Record<string, string>>,
  broker: "DEGIRO" | "SAXO"
): { dividends: ParsedDividend[]; tobAdjustmentsEur: Map<string, number> } {
  const buckets = new Map<
    string,
    {
      payDate: string;
      isin: string;
      instrumentName: string;
      grossEur: number;
      foreignWithholdingEur: number;
      belgianRvEur: number;
      externalId: string | null;
      notes: string[];
      rowNumber: number;
    }
  >();

  const tobAdjustmentsEur = new Map<string, number>();

  rows.forEach((row, idx) => {
    const rowNumber = idx + 2;
    const rawDate = getCol(row, [
      "datum",
      "date",
      "trade date",
      "value date",
      "valutadatum",
      "boekdatum",
    ]);
    const payDate = parseFlexibleDate(rawDate);
    if (!payDate) return;

    const isin = getCol(row, ["isin"]).toUpperCase();
    const product = getCol(row, [
      "product",
      "instrument",
      "beschrijving",
      "omschrijving",
      "description",
      "event",
      "type",
    ]);
    const desc = [
      getCol(row, ["omschrijving", "description", "event", "type", "actie", "action"]),
      product,
    ]
      .join(" ")
      .toLowerCase();

    const rawAmount = getCol(row, [
      "mutatie",
      "bedrag",
      "amount",
      "net amount",
      "booked amount",
      "totaal",
      "total",
      "waarde",
    ]);
    const amount = parseLocaleNumber(rawAmount);
    if (amount === null || Math.abs(amount) < 1e-6) return;

    // Detect broker-charged TOB lines (e.g., DEGIRO "Belgische transactiebelasting" / "TOB")
    if (
      desc.includes("beurstaks") ||
      desc.includes("transactiebelasting") ||
      desc.includes("stock exchange tax") ||
      /\btob\b/.test(desc)
    ) {
      const key = `${payDate}|${isin}`;
      tobAdjustmentsEur.set(
        key,
        round2((tobAdjustmentsEur.get(key) ?? 0) + Math.abs(amount))
      );
      return;
    }

    const isDividend =
      desc.includes("dividend") || desc.includes("cash dividend");
    const isWithholding =
      desc.includes("dividendbelasting") ||
      desc.includes("withholding") ||
      desc.includes("bronbelasting") ||
      desc.includes("roerende voorheffing") ||
      desc.includes("précompte");

    if (!isDividend && !isWithholding) return;
    if (!isin) return;

    const key = `${payDate}|${isin}`;
    const existing = buckets.get(key) ?? {
      payDate,
      isin,
      instrumentName: product || isin,
      grossEur: 0,
      foreignWithholdingEur: 0,
      belgianRvEur: 0,
      externalId:
        getCol(row, ["order id", "trade id", "referentie", "id"]) ||
        `${broker}-DIV-${payDate}-${isin}`,
      notes: [],
      rowNumber,
    };

    const isBelgianRv =
      desc.includes("roerende voorheffing") ||
      desc.includes("précompte") ||
      desc.includes("belgian") ||
      (isin.startsWith("BE") && isWithholding);

    if (isWithholding || amount < 0) {
      if (isBelgianRv) {
        existing.belgianRvEur = round2(existing.belgianRvEur + Math.abs(amount));
      } else {
        existing.foreignWithholdingEur = round2(
          existing.foreignWithholdingEur + Math.abs(amount)
        );
      }
    } else if (isDividend) {
      existing.grossEur = round2(existing.grossEur + amount);
    }

    buckets.set(key, existing);
  });

  const dividends: ParsedDividend[] = [];
  for (const b of buckets.values()) {
    if (b.grossEur <= 0) continue;
    const netEur = Math.max(
      0,
      round2(b.grossEur - b.foreignWithholdingEur - b.belgianRvEur)
    );
    dividends.push({
      payDate: b.payDate,
      isin: b.isin,
      instrumentName: b.instrumentName,
      grossEur: b.grossEur,
      foreignWithholdingEur: b.foreignWithholdingEur,
      belgianRvEur: b.belgianRvEur,
      netEur,
      externalId: b.externalId,
      notes: b.notes.length > 0 ? b.notes.join("; ") : null,
      rowNumber: b.rowNumber,
    });
  }

  return {
    dividends: dividends.sort((a, b) => a.payDate.localeCompare(b.payDate)),
    tobAdjustmentsEur,
  };
}
