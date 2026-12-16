import { describe, expect, it } from "vitest";
import { computeDividendSummary } from "./dividendEngine";

describe("dividendEngine (Belgian 30% RV & €833 exemption)", () => {
  it("caps reclaimable Belgian RV at €249.90 (€833 × 30%) and excludes ETFs", () => {
    const res = computeDividendSummary({
      taxYear: 2026,
      payouts: [
        {
          id: "d1",
          accountId: "a1",
          accountName: "Saxo BE",
          taxRegime: "OPT_IN",
          ownershipShare: 1,
          isin: "BE0974293251",
          instrumentName: "AB InBev",
          assetType: "STOCK",
          payDate: "2026-05-10",
          grossEur: 1000,
          foreignWithholdingEur: 0,
          belgianRvEur: 300,
          netEur: 700,
          isExemptEligible: true,
        },
        {
          id: "d2",
          accountId: "a1",
          accountName: "Saxo BE",
          taxRegime: "OPT_IN",
          ownershipShare: 1,
          isin: "IE00B3RBWM25",
          instrumentName: "VWRL ETF",
          assetType: "ETF_DIST",
          payDate: "2026-06-15",
          grossEur: 200,
          foreignWithholdingEur: 0,
          belgianRvEur: 60,
          netEur: 140,
          isExemptEligible: false,
        },
      ],
      holdings: [
        {
          isin: "BE0974293251",
          name: "AB InBev",
          assetType: "STOCK",
          marketValueEur: 20000,
          costBasisEur: 15000,
          dividendYieldTtm: 0.05,
        },
        {
          isin: "IE00B4L5Y983",
          name: "IWDA Acc",
          assetType: "ETF_ACC_NON_BE",
          marketValueEur: 10000,
          costBasisEur: 8000,
          dividendYieldTtm: 0.02, // should be ignored since accumulating
        },
      ],
    });

    expect(res.totals.grossEur).toBe(1200);
    expect(res.totals.belgianRvEur).toBe(360);
    expect(res.totals.netEur).toBe(840);
    expect(res.exemption.exemptUsedEur).toBe(833);
    expect(res.exemption.exemptRemainingEur).toBe(0);
    expect(res.exemption.reclaimableRvEur).toBe(249.9);
    expect(res.exemption.excludedEtfGrossEur).toBe(200);
    // Accumulating ETF should have 0 projected dividends
    const iwda = res.perHolding.find((h) => h.isin === "IE00B4L5Y983");
    expect(iwda?.isAccumulating).toBe(true);
    expect(iwda?.projectedAnnualEur).toBe(0);
  });

  it("scales dividends by joint-account Ownership Share (50%)", () => {
    const res = computeDividendSummary({
      taxYear: 2026,
      payouts: [
        {
          id: "d1",
          accountId: "a1",
          accountName: "Joint Saxo",
          taxRegime: "OPT_IN",
          ownershipShare: 0.5,
          isin: "BE0974293251",
          instrumentName: "AB InBev",
          assetType: "STOCK",
          payDate: "2026-04-01",
          grossEur: 1000,
          foreignWithholdingEur: 0,
          belgianRvEur: 300,
          netEur: 700,
          isExemptEligible: true,
        },
      ],
      holdings: [],
    });

    expect(res.totals.grossEur).toBe(500);
    expect(res.totals.belgianRvEur).toBe(150);
    expect(res.exemption.exemptUsedEur).toBe(500);
    expect(res.exemption.reclaimableRvEur).toBe(150);
  });
});
