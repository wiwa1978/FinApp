import { describe, expect, it } from "vitest";
import { parseBrokerDividends } from "./dividendParser";

describe("parseBrokerDividends (DEGIRO & Saxo)", () => {
  it("merges DEGIRO dividend and foreign withholding tax rows on same date/ISIN", () => {
    const rows = [
      {
        Datum: "15-05-2026",
        Product: "Apple Inc.",
        ISIN: "US0378331005",
        Omschrijving: "Dividend",
        Mutatie: "100,00",
      },
      {
        Datum: "15-05-2026",
        Product: "Apple Inc.",
        ISIN: "US0378331005",
        Omschrijving: "Dividendbelasting",
        Mutatie: "-15,00",
      },
      {
        Datum: "16-05-2026",
        Product: "Apple Inc.",
        ISIN: "US0378331005",
        Omschrijving: "Belgische transactiebelasting (TOB)",
        Mutatie: "-3,50",
      },
    ];

    const { dividends, tobAdjustmentsEur } = parseBrokerDividends(
      rows,
      "DEGIRO"
    );
    expect(dividends).toHaveLength(1);
    expect(dividends[0]!.grossEur).toBe(100);
    expect(dividends[0]!.foreignWithholdingEur).toBe(15);
    expect(dividends[0]!.belgianRvEur).toBe(0);
    expect(dividends[0]!.netEur).toBe(85);
    expect(tobAdjustmentsEur.get("2026-05-16|US0378331005")).toBe(3.5);
  });

  it("classifies Saxo Belgian Roerende Voorheffing separately from foreign withholding", () => {
    const rows = [
      {
        Date: "2026-06-10",
        Instrument: "AB InBev",
        ISIN: "BE0974293251",
        Event: "Cash Dividend",
        Amount: "200.00",
      },
      {
        Date: "2026-06-10",
        Instrument: "AB InBev",
        ISIN: "BE0974293251",
        Event: "Roerende Voorheffing",
        Amount: "-60.00",
      },
    ];

    const { dividends } = parseBrokerDividends(rows, "SAXO");
    expect(dividends).toHaveLength(1);
    expect(dividends[0]!.grossEur).toBe(200);
    expect(dividends[0]!.belgianRvEur).toBe(60);
    expect(dividends[0]!.foreignWithholdingEur).toBe(0);
    expect(dividends[0]!.netEur).toBe(140);
  });
});
