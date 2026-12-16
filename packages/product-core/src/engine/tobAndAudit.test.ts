import { describe, expect, it } from "vitest";
import { calculateSingleTradeTob, computeTobSummary } from "./tobEngine";
import { runAangiftecheck } from "./aangiftecheckEngine";

describe("tobEngine & aangiftecheckEngine", () => {
  it("applies statutory Belgian TOB caps and groups non-withheld trades bi-monthly with weekday deadlines", () => {
    expect(calculateSingleTradeTob(2_000_000, 0.0012, 1300)).toBe(1300);
    expect(calculateSingleTradeTob(10_000, 0.0035, 1600)).toBe(35);
    expect(calculateSingleTradeTob(10_000, 0.0132, 4000)).toBe(132);

    const res = computeTobSummary({
      taxYear: 2026,
      transactions: [
        {
          id: "t1",
          date: "2026-01-15",
          accountId: "acc-foreign",
          accountName: "IBKR",
          withholdsTob: false,
          ownershipShare: 1,
          isin: "IE00B4L5Y983",
          instrumentName: "IWDA",
          type: "BUY",
          tradeAmountEur: 5000,
          tobRate: 0.0012,
          tobCapEur: 1300,
          recordedTobEur: 0,
        },
        {
          id: "t2",
          date: "2026-02-10",
          accountId: "acc-saxo",
          accountName: "Saxo BE",
          withholdsTob: true,
          ownershipShare: 1,
          isin: "BE0974293251",
          instrumentName: "AB InBev",
          type: "BUY",
          tradeAmountEur: 2000,
          tobRate: 0.0035,
          tobCapEur: 1600,
          recordedTobEur: 7,
        },
      ],
    });

    expect(res.totalWithheldByBrokersEur).toBe(7);
    expect(res.totalSelfDeclareDueEur).toBe(6); // 5000 * 0.12%
    expect(res.totalTobPaidAllAccountsEur).toBe(13);
    expect(res.hasSelfDeclareAccounts).toBe(true);
    const janFeb = res.biMonthlyDeclarations[0]!;
    expect(janFeb.tobDueEur).toBe(6);
    expect(janFeb.deadlineDate).toBe("2026-04-30"); // Thursday
  });

  it("flags missing snapshots, foreign accounts, self-declare TOB, dividend reclaim, and Reynderstaks", () => {
    const audit = runAangiftecheck({
      taxYear: 2026,
      accounts: [
        { id: "a1", name: "DEGIRO", taxRegime: "FOREIGN", withholdsTob: false },
      ],
      missingSnapshotIsins: ["US0378331005"],
      reynderstaksIsins: [{ isin: "IE00BDBRDM35", name: "iShares Global Agg Bond" }],
      reclaimableDividendRvEur: 120,
      foreignDividendRvDueEur: 45,
      selfDeclareTobEur: 18.5,
      netCgtPayableEur: 250,
    });

    expect(audit.attentionCount).toBeGreaterThanOrEqual(4);
    expect(audit.items.some((i) => i.id === "missing-snapshots")).toBe(true);
    expect(audit.items.some((i) => i.id === "foreign-accounts-cap")).toBe(true);
    expect(audit.items.some((i) => i.id === "reynderstaks-flag")).toBe(true);
    expect(audit.items.some((i) => i.id === "dividend-reclaim")).toBe(true);
  });

  it("flags missing account/broker tax profile when no accounts exist", () => {
    const audit = runAangiftecheck({
      taxYear: 2026,
      taxpayerName: "Willy",
      accounts: [],
      missingSnapshotIsins: [],
      reynderstaksIsins: [],
      reclaimableDividendRvEur: 0,
      foreignDividendRvDueEur: 0,
      selfDeclareTobEur: 0,
      netCgtPayableEur: 0,
    });

    const missing = audit.items.find((i) => i.id === "missing-account-profile");
    expect(missing).toBeDefined();
    expect(missing?.detailNl).toContain("Willy");
    expect(missing?.actionHref).toBe("/settings");
  });
});
