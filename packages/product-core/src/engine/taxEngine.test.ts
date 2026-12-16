import { describe, expect, it } from "vitest";
import {
  calculateTaxSummary,
  simulateSales,
  type TaxEngineInput,
  type TaxEngineResult,
  type TaxpayerYearSummary,
} from "./taxEngine";

function createBaseInput(
  overrides: Partial<TaxEngineInput> = {}
): TaxEngineInput {
  return {
    taxpayers: [{ id: "tp-1", name: "Alice" }],
    taxProfiles: [
      {
        taxpayerId: "tp-1",
        startYear: 2026,
        baseExemptionEur: 10000,
        indexationRate: 0,
        initialCarryForwardEur: 0,
      },
    ],
    accounts: [
      {
        id: "acc-1",
        name: "DEGIRO Main",
        broker: "DEGIRO",
        defaultTaxRegime: "FOREIGN",
        ownerships: [{ taxpayerId: "tp-1", ownershipShare: 1 }],
        regimeHistory: [],
      },
    ],
    instruments: [
      {
        isin: "IE00B4L5Y983",
        name: "iShares Core MSCI World",
        snapshotPrice2025Eur: 100,
        currentPriceEur: 120,
      },
    ],
    transactions: [],
    targetYear: 2026,
    ...overrides,
  };
}

function requireItem<T>(arr: T[], index: number): T {
  const item = arr[index];
  if (item === undefined) {
    throw new Error(`Expected element at index ${index}`);
  }
  return item;
}

function requireYear(
  result: TaxEngineResult,
  taxpayerId: string,
  year: number
): TaxpayerYearSummary {
  const yr = result.taxpayerSummaries[taxpayerId]?.years[year];
  if (!yr) {
    throw new Error(`Expected year ${year} for taxpayer ${taxpayerId}`);
  }
  return yr;
}

describe("Belgian Tax Engine (Circulaire 2026/C/74)", () => {
  it("pools pre-2026 buys and sells into a single Pre-2026 Block with weighted average cost", () => {
    const input = createBaseInput({
      transactions: [
        {
          id: "tx-1",
          accountId: "acc-1",
          isin: "IE00B4L5Y983",
          type: "BUY",
          date: "2023-03-15",
          quantity: 100,
          unitPriceEur: 70,
        },
        {
          id: "tx-2",
          accountId: "acc-1",
          isin: "IE00B4L5Y983",
          type: "BUY",
          date: "2024-06-10",
          quantity: 100,
          unitPriceEur: 90,
        },
        {
          id: "tx-3",
          accountId: "acc-1",
          isin: "IE00B4L5Y983",
          type: "SELL",
          date: "2025-02-01",
          quantity: 50,
          unitPriceEur: 95,
        },
      ],
    });

    const result = calculateTaxSummary(input);
    const holding = result.openHoldings.find(
      (h) => h.accountId === "acc-1" && h.isin === "IE00B4L5Y983"
    );

    expect(holding).toBeDefined();
    expect(holding?.pre2026Block).toEqual({
      accountId: "acc-1",
      isin: "IE00B4L5Y983",
      quantity: 150,
      weightedAvgOrigPriceEur: 80,
      snapshotPrice2025Eur: 100,
      effectiveSnapshotPriceEur: 100,
      missingSnapshotPrice: false,
    });
    expect(holding?.lots).toEqual([]);

    const year2026 = requireYear(result, "tp-1", 2026);
    expect(year2026.realizedGainsEur).toBe(0);
    expect(year2026.taxDueEur).toBe(0);
  });

  it("applies Historical Cost Exception (2026-2030) and preserves post-2025 loss when salePrice < V_snap", () => {
    // V_orig_avg = 120, V_snap = 100
    const baseTx = {
      id: "pre-buy",
      accountId: "acc-1",
      isin: "IE00B4L5Y983",
      type: "BUY" as const,
      date: "2024-01-10",
      quantity: 100,
      unitPriceEur: 120,
    };

    // Case A: salePrice (85) < V_snap (100) < V_orig (120) => deductible post-2025 loss = (85 - 100) * 20 = -300
    const resLoss = calculateTaxSummary(
      createBaseInput({
        transactions: [
          baseTx,
          {
            id: "sell-loss",
            accountId: "acc-1",
            isin: "IE00B4L5Y983",
            type: "SELL",
            date: "2026-07-01",
            quantity: 20,
            unitPriceEur: 85,
          },
        ],
      })
    );
    const saleLoss = requireItem(resLoss.realizedSales, 0);
    expect(saleLoss.realizedGainEur).toBeCloseTo(-300, 6);
    expect(requireItem(saleLoss.lotMatches, 0).costBasisType).toBe(
      "SNAPSHOT_2025"
    );

    // Case B: V_snap (100) < salePrice (110) < V_orig (120) => clamped at €0
    const resClamp = calculateTaxSummary(
      createBaseInput({
        transactions: [
          baseTx,
          {
            id: "sell-clamp",
            accountId: "acc-1",
            isin: "IE00B4L5Y983",
            type: "SELL",
            date: "2026-07-01",
            quantity: 20,
            unitPriceEur: 110,
          },
        ],
      })
    );
    const saleClamp = requireItem(resClamp.realizedSales, 0);
    expect(saleClamp.realizedGainEur).toBe(0);
    expect(requireItem(saleClamp.lotMatches, 0).costBasisType).toBe(
      "HISTORICAL_COST_EXCEPTION"
    );

    // Case C: V_snap (100) < V_orig (120) < salePrice (150) => (150 - 120) * 20 = +600
    const resAboveOrig = calculateTaxSummary(
      createBaseInput({
        transactions: [
          baseTx,
          {
            id: "sell-above",
            accountId: "acc-1",
            isin: "IE00B4L5Y983",
            type: "SELL",
            date: "2030-12-31",
            quantity: 20,
            unitPriceEur: 150,
          },
        ],
        targetYear: 2030,
      })
    );
    const saleAbove = requireItem(resAboveOrig.realizedSales, 0);
    expect(saleAbove.realizedGainEur).toBeCloseTo(600, 6);
    expect(requireItem(saleAbove.lotMatches, 0).costBasisType).toBe(
      "HISTORICAL_COST_EXCEPTION"
    );

    // Case D: From 2031-01-01 onward, V_snap is strictly mandatory => (150 - 100) * 20 = +1000
    const res2031 = calculateTaxSummary(
      createBaseInput({
        transactions: [
          baseTx,
          {
            id: "sell-2031",
            accountId: "acc-1",
            isin: "IE00B4L5Y983",
            type: "SELL",
            date: "2031-01-02",
            quantity: 20,
            unitPriceEur: 150,
          },
        ],
        targetYear: 2031,
      })
    );
    const sale2031 = requireItem(res2031.realizedSales, 0);
    expect(sale2031.realizedGainEur).toBeCloseTo(1000, 6);
    expect(requireItem(sale2031.lotMatches, 0).costBasisType).toBe(
      "SNAPSHOT_2025"
    );
  });

  it("consumes Pre-2026 Block first then 2026+ Lots strictly FIFO per Account, excluding fees/TOB", () => {
    const input = createBaseInput({
      accounts: [
        {
          id: "acc-1",
          name: "DEGIRO",
          broker: "DEGIRO",
          defaultTaxRegime: "FOREIGN",
          ownerships: [{ taxpayerId: "tp-1", ownershipShare: 1 }],
          regimeHistory: [],
        },
        {
          id: "acc-2",
          name: "Bolero",
          broker: "BOLERO",
          defaultTaxRegime: "OPT_OUT",
          ownerships: [{ taxpayerId: "tp-1", ownershipShare: 1 }],
          regimeHistory: [],
        },
      ],
      transactions: [
        {
          id: "t1",
          accountId: "acc-1",
          isin: "IE00B4L5Y983",
          type: "BUY",
          date: "2024-05-01",
          quantity: 10,
          unitPriceEur: 80,
          feeEur: 5,
          tobEur: 1.5,
        },
        {
          id: "t2",
          accountId: "acc-1",
          isin: "IE00B4L5Y983",
          type: "BUY",
          date: "2026-02-01",
          quantity: 10,
          unitPriceEur: 110,
          feeEur: 3,
          tobEur: 1.32,
        },
        {
          id: "t3",
          accountId: "acc-1",
          isin: "IE00B4L5Y983",
          type: "BUY",
          date: "2026-03-01",
          quantity: 10,
          unitPriceEur: 130,
        },
        {
          id: "t4",
          accountId: "acc-2",
          isin: "IE00B4L5Y983",
          type: "BUY",
          date: "2026-01-15",
          quantity: 10,
          unitPriceEur: 90,
        },
        {
          id: "t5",
          accountId: "acc-1",
          isin: "IE00B4L5Y983",
          type: "SELL",
          date: "2026-06-15",
          quantity: 25,
          unitPriceEur: 150,
        },
      ],
    });

    const result = calculateTaxSummary(input);
    expect(result.realizedSales).toHaveLength(1);
    const sale = requireItem(result.realizedSales, 0);
    expect(sale.realizedGainEur).toBeCloseTo(1000, 6);
    expect(sale.lotMatches).toHaveLength(3);
    expect(requireItem(sale.lotMatches, 0)).toMatchObject({
      source: "PRE_2026_BLOCK",
      quantity: 10,
      basisUnitPriceEur: 100,
      realizedGainEur: 500,
    });
    expect(requireItem(sale.lotMatches, 1)).toMatchObject({
      source: "LOT_2026_PLUS",
      lotId: "t2",
      quantity: 10,
      basisUnitPriceEur: 110,
      realizedGainEur: 400,
    });
    expect(requireItem(sale.lotMatches, 2)).toMatchObject({
      source: "LOT_2026_PLUS",
      lotId: "t3",
      quantity: 5,
      basisUnitPriceEur: 130,
      realizedGainEur: 100,
    });

    const acc1Holding = result.openHoldings.find((h) => h.accountId === "acc-1");
    const acc2Holding = result.openHoldings.find((h) => h.accountId === "acc-2");
    expect(acc1Holding?.pre2026Block).toBeNull();
    expect(acc1Holding?.lots).toHaveLength(1);
    expect(acc1Holding?.lots[0]?.quantity).toBe(5);
    expect(acc2Holding?.totalQuantity).toBe(10);
  });

  it("handles pre-2026 and post-2025 SPLIT without phantom gains while preserving acquisition dates", () => {
    const input = createBaseInput({
      instruments: [
        {
          isin: "US0378331005",
          name: "Apple Inc.",
          snapshotPrice2025Eur: 200,
          currentPriceEur: 55,
        },
      ],
      transactions: [
        {
          id: "buy-2024",
          accountId: "acc-1",
          isin: "US0378331005",
          type: "BUY",
          date: "2024-01-10",
          quantity: 10,
          unitPriceEur: 300,
        },
        {
          id: "split-2024",
          accountId: "acc-1",
          isin: "US0378331005",
          type: "SPLIT",
          date: "2024-06-01",
          quantity: 0,
          unitPriceEur: 0,
          splitRatio: 2,
        },
        {
          id: "buy-2026",
          accountId: "acc-1",
          isin: "US0378331005",
          type: "BUY",
          date: "2026-02-15",
          quantity: 5,
          unitPriceEur: 220,
        },
        {
          id: "split-2026",
          accountId: "acc-1",
          isin: "US0378331005",
          type: "SPLIT",
          date: "2026-05-01",
          quantity: 0,
          unitPriceEur: 0,
          splitRatio: 4,
        },
        {
          id: "sell-2026",
          accountId: "acc-1",
          isin: "US0378331005",
          type: "SELL",
          date: "2026-07-01",
          quantity: 90,
          unitPriceEur: 60,
        },
      ],
    });

    const result = calculateTaxSummary(input);
    const sale = requireItem(result.realizedSales, 0);
    expect(sale.realizedGainEur).toBeCloseTo(850, 6);
    expect(requireItem(sale.lotMatches, 0).basisUnitPriceEur).toBeCloseTo(50, 6);
    expect(requireItem(sale.lotMatches, 1).acquisitionDate).toBe("2026-02-15");
    expect(requireItem(sale.lotMatches, 1).basisUnitPriceEur).toBeCloseTo(55, 6);

    const holding = requireItem(result.openHoldings, 0);
    expect(holding.totalQuantity).toBeCloseTo(10, 6);
    expect(requireItem(holding.lots, 0).acquisitionDate).toBe("2026-02-15");
    expect(requireItem(holding.lots, 0).unitPriceEur).toBeCloseTo(55, 6);
  });

  it("moves Pre-2026 Blocks and 2026+ Lots via TRANSFER_OUT/TRANSFER_IN at €0 gain preserving dates and bases", () => {
    const input = createBaseInput({
      accounts: [
        {
          id: "acc-src",
          name: "Bolero",
          broker: "BOLERO",
          defaultTaxRegime: "OPT_OUT",
          ownerships: [{ taxpayerId: "tp-1", ownershipShare: 1 }],
          regimeHistory: [],
        },
        {
          id: "acc-dst",
          name: "Saxo",
          broker: "SAXO",
          defaultTaxRegime: "OPT_OUT",
          ownerships: [{ taxpayerId: "tp-1", ownershipShare: 1 }],
          regimeHistory: [],
        },
      ],
      transactions: [
        {
          id: "src-pre",
          accountId: "acc-src",
          isin: "IE00B4L5Y983",
          type: "BUY",
          date: "2024-03-01",
          quantity: 10,
          unitPriceEur: 120,
        },
        {
          id: "src-2026",
          accountId: "acc-src",
          isin: "IE00B4L5Y983",
          type: "BUY",
          date: "2026-01-10",
          quantity: 10,
          unitPriceEur: 105,
        },
        {
          id: "dst-2026",
          accountId: "acc-dst",
          isin: "IE00B4L5Y983",
          type: "BUY",
          date: "2026-03-01",
          quantity: 10,
          unitPriceEur: 130,
        },
        {
          id: "tr-out",
          accountId: "acc-src",
          isin: "IE00B4L5Y983",
          type: "TRANSFER_OUT",
          date: "2026-05-01",
          quantity: 15,
          unitPriceEur: 0,
          transferGroupId: "grp-1",
        },
        {
          id: "tr-in",
          accountId: "acc-dst",
          isin: "IE00B4L5Y983",
          type: "TRANSFER_IN",
          date: "2026-05-01",
          quantity: 15,
          unitPriceEur: 0,
          transferGroupId: "grp-1",
        },
        {
          id: "dst-sell",
          accountId: "acc-dst",
          isin: "IE00B4L5Y983",
          type: "SELL",
          date: "2026-08-01",
          quantity: 12,
          unitPriceEur: 140,
        },
      ],
    });

    const result = calculateTaxSummary(input);
    expect(result.realizedSales).toHaveLength(1);
    const sale = requireItem(result.realizedSales, 0);
    expect(sale.realizedGainEur).toBeCloseTo(270, 6);
    expect(requireItem(sale.lotMatches, 0).costBasisType).toBe(
      "HISTORICAL_COST_EXCEPTION"
    );
    expect(requireItem(sale.lotMatches, 1).acquisitionDate).toBe("2026-01-10");
    expect(requireItem(sale.lotMatches, 1).basisUnitPriceEur).toBe(105);
  });

  it("scales gains, losses, and withholdings by Ownership Share on joint Accounts for independent Taxpayers", () => {
    const input = createBaseInput({
      taxpayers: [
        { id: "tp-alice", name: "Alice" },
        { id: "tp-bob", name: "Bob" },
      ],
      taxProfiles: [
        {
          taxpayerId: "tp-alice",
          startYear: 2026,
          baseExemptionEur: 10000,
          indexationRate: 0,
          initialCarryForwardEur: 0,
        },
        {
          taxpayerId: "tp-bob",
          startYear: 2026,
          baseExemptionEur: 10000,
          indexationRate: 0,
          initialCarryForwardEur: 0,
        },
      ],
      accounts: [
        {
          id: "acc-joint",
          name: "Joint Bolero",
          broker: "BOLERO",
          defaultTaxRegime: "OPT_IN",
          ownerships: [
            { taxpayerId: "tp-alice", ownershipShare: 0.5 },
            { taxpayerId: "tp-bob", ownershipShare: 0.5 },
          ],
          regimeHistory: [],
        },
      ],
      transactions: [
        {
          id: "buy-1",
          accountId: "acc-joint",
          isin: "IE00B4L5Y983",
          type: "BUY",
          date: "2026-01-15",
          quantity: 200,
          unitPriceEur: 100,
        },
        {
          id: "sell-1",
          accountId: "acc-joint",
          isin: "IE00B4L5Y983",
          type: "SELL",
          date: "2026-07-15",
          quantity: 200,
          unitPriceEur: 220,
        },
      ],
    });

    const result = calculateTaxSummary(input);
    for (const id of ["tp-alice", "tp-bob"]) {
      const y2026 = requireYear(result, id, 2026);
      expect(y2026.realizedGainsEur).toBeCloseTo(12000, 6);
      expect(y2026.taxableGainEur).toBeCloseTo(2000, 6);
      expect(y2026.taxDueEur).toBeCloseTo(200, 6);
      expect(y2026.taxWithheldEur).toBeCloseTo(1200, 6);
      expect(y2026.netTaxPayableEur).toBeCloseTo(-1000, 6);
    }
  });

  it("offsets losses only within the same calendar year and expires unused net losses on December 31", () => {
    const input = createBaseInput({
      transactions: [
        {
          id: "b1",
          accountId: "acc-1",
          isin: "IE00B4L5Y983",
          type: "BUY",
          date: "2026-01-10",
          quantity: 200,
          unitPriceEur: 100,
        },
        {
          id: "s1",
          accountId: "acc-1",
          isin: "IE00B4L5Y983",
          type: "SELL",
          date: "2026-04-01",
          quantity: 50,
          unitPriceEur: 140,
        },
        {
          id: "s2",
          accountId: "acc-1",
          isin: "IE00B4L5Y983",
          type: "SELL",
          date: "2026-09-01",
          quantity: 100,
          unitPriceEur: 50,
        },
        {
          id: "s3",
          accountId: "acc-1",
          isin: "IE00B4L5Y983",
          type: "SELL",
          date: "2027-06-01",
          quantity: 50,
          unitPriceEur: 400,
        },
      ],
      targetYear: 2027,
    });

    const result = calculateTaxSummary(input);
    const y2026 = requireYear(result, "tp-1", 2026);
    const y2027 = requireYear(result, "tp-1", 2027);

    expect(y2026.realizedGainsEur).toBeCloseTo(2000, 6);
    expect(y2026.realizedLossesEur).toBeCloseTo(5000, 6);
    expect(y2026.netRealizedGainEur).toBeCloseTo(-3000, 6);
    expect(y2026.taxDueEur).toBe(0);
    expect(y2026.carryForwardEndEur).toBe(1000);

    expect(y2027.realizedGainsEur).toBeCloseTo(15000, 6);
    expect(y2027.carryForwardStartEur).toBe(1000);
    expect(y2027.totalExemptionEur).toBe(11000);
    expect(y2027.taxableGainEur).toBeCloseTo(4000, 6);
    expect(y2027.taxDueEur).toBeCloseTo(400, 6);
    expect(y2027.carryForwardUsedEur).toBe(1000);
    expect(y2027.carryForwardEndEur).toBe(0);
  });

  it("accumulates Carry-Forward accurately up to €5,000 cap across years", () => {
    const input = createBaseInput({
      transactions: [
        {
          id: "b1",
          accountId: "acc-1",
          isin: "IE00B4L5Y983",
          type: "BUY",
          date: "2026-01-10",
          quantity: 100,
          unitPriceEur: 100,
        },
        {
          id: "s-2026",
          accountId: "acc-1",
          isin: "IE00B4L5Y983",
          type: "SELL",
          date: "2026-06-01",
          quantity: 4,
          unitPriceEur: 200,
        },
      ],
      targetYear: 2032,
    });

    const result = calculateTaxSummary(input);
    expect(requireYear(result, "tp-1", 2026).carryForwardEndEur).toBe(600);
    expect(requireYear(result, "tp-1", 2027).carryForwardEndEur).toBe(1600);
    expect(requireYear(result, "tp-1", 2028).carryForwardEndEur).toBe(2600);
    expect(requireYear(result, "tp-1", 2029).carryForwardEndEur).toBe(3600);
    expect(requireYear(result, "tp-1", 2030).carryForwardEndEur).toBe(4600);
    expect(requireYear(result, "tp-1", 2031).carryForwardEndEur).toBe(5000);
    expect(requireYear(result, "tp-1", 2032).totalExemptionEur).toBe(15000);
  });

  it("applies per-year Tax Regime withholding: manual override, Jan-May 2026 0% transition, June 1+ 2026 10% Opt-In", () => {
    const input = createBaseInput({
      accounts: [
        {
          id: "acc-be",
          name: "Bolero",
          broker: "BOLERO",
          defaultTaxRegime: "OPT_IN",
          ownerships: [{ taxpayerId: "tp-1", ownershipShare: 1 }],
          regimeHistory: [{ taxYear: 2027, taxRegime: "OPT_OUT" }],
        },
      ],
      transactions: [
        {
          id: "b1",
          accountId: "acc-be",
          isin: "IE00B4L5Y983",
          type: "BUY",
          date: "2026-01-05",
          quantity: 100,
          unitPriceEur: 100,
        },
        {
          id: "s-may",
          accountId: "acc-be",
          isin: "IE00B4L5Y983",
          type: "SELL",
          date: "2026-05-31",
          quantity: 10,
          unitPriceEur: 150,
        },
        {
          id: "s-jun",
          accountId: "acc-be",
          isin: "IE00B4L5Y983",
          type: "SELL",
          date: "2026-06-01",
          quantity: 10,
          unitPriceEur: 150,
        },
        {
          id: "s-manual",
          accountId: "acc-be",
          isin: "IE00B4L5Y983",
          type: "SELL",
          date: "2026-08-01",
          quantity: 10,
          unitPriceEur: 150,
          taxWithheldEur: 42.5,
        },
        {
          id: "s-2027",
          accountId: "acc-be",
          isin: "IE00B4L5Y983",
          type: "SELL",
          date: "2027-03-01",
          quantity: 10,
          unitPriceEur: 150,
        },
      ],
      targetYear: 2027,
    });

    const result = calculateTaxSummary(input);
    const s0 = requireItem(result.realizedSales, 0);
    const s1 = requireItem(result.realizedSales, 1);
    const s2 = requireItem(result.realizedSales, 2);
    const s3 = requireItem(result.realizedSales, 3);

    expect(s0.taxWithheldEur).toBe(0);
    expect(s0.withholdingEstimated).toBe(true);

    expect(s1.taxWithheldEur).toBeCloseTo(50, 6);
    expect(s1.withholdingEstimated).toBe(true);

    expect(s2.taxWithheldEur).toBeCloseTo(42.5, 6);
    expect(s2.withholdingEstimated).toBe(false);

    expect(s3.taxRegime).toBe("OPT_OUT");
    expect(s3.taxWithheldEur).toBe(0);

    expect(requireYear(result, "tp-1", 2026).taxWithheldEur).toBeCloseTo(
      92.5,
      6
    );
  });

  it("simulates sales non-destructively and reports before/after deltas", () => {
    const input = createBaseInput({
      transactions: [
        {
          id: "b1",
          accountId: "acc-1",
          isin: "IE00B4L5Y983",
          type: "BUY",
          date: "2026-02-01",
          quantity: 200,
          unitPriceEur: 100,
        },
      ],
    });

    const sim = simulateSales(input, [
      {
        accountId: "acc-1",
        isin: "IE00B4L5Y983",
        date: "2026-11-15",
        quantity: 150,
        unitPriceEur: 200,
      },
    ]);

    expect(input.transactions).toHaveLength(1);
    expect(requireYear(sim.before, "tp-1", 2026).taxDueEur).toBe(0);
    expect(requireYear(sim.after, "tp-1", 2026).taxDueEur).toBeCloseTo(500, 6);
    expect(sim.deltas["tp-1"]).toEqual({
      taxpayerId: "tp-1",
      taxYear: 2026,
      additionalRealizedGainEur: 15000,
      additionalTaxDueEur: 500,
      additionalTaxWithheldEur: 0,
      remainingExemptionBeforeEur: 10000,
      remainingExemptionAfterEur: 0,
    });
  });

  it("handles standalone TRANSFER_IN (gift/inheritance), missing snapshot price flag, indexation, and unrealized gains", () => {
    const input = createBaseInput({
      taxProfiles: [
        {
          taxpayerId: "tp-1",
          startYear: 2026,
          baseExemptionEur: 10000,
          indexationRate: 0.02,
          initialCarryForwardEur: 500,
        },
      ],
      instruments: [
        {
          isin: "BE0000000001",
          name: "Unlisted Fund",
          snapshotPrice2025Eur: null,
          currentPriceEur: 150,
        },
      ],
      transactions: [
        {
          id: "pre-1",
          accountId: "acc-1",
          isin: "BE0000000001",
          type: "BUY",
          date: "2024-06-01",
          quantity: 10,
          unitPriceEur: 100,
        },
        {
          id: "gift-1",
          accountId: "acc-1",
          isin: "BE0000000001",
          type: "TRANSFER_IN",
          date: "2026-04-01",
          quantity: 5,
          unitPriceEur: 120,
        },
      ],
      targetYear: 2027,
    });

    const result = calculateTaxSummary(input);
    expect(result.realizedSales).toHaveLength(0);

    const holding = requireItem(result.openHoldings, 0);
    expect(holding.totalQuantity).toBe(15);
    expect(holding.pre2026Block?.missingSnapshotPrice).toBe(true);
    expect(holding.pre2026Block?.effectiveSnapshotPriceEur).toBe(100);
    expect(holding.lots).toHaveLength(1);
    expect(requireItem(holding.lots, 0).unitPriceEur).toBe(120);
    expect(holding.currentValueEur).toBeCloseTo(2250, 6);
    expect(holding.unrealizedGainEur).toBeCloseTo(650, 6);

    const y2026 = requireYear(result, "tp-1", 2026);
    const y2027 = requireYear(result, "tp-1", 2027);
    expect(y2026.baseExemptionEur).toBeCloseTo(10000, 6);
    expect(y2026.carryForwardStartEur).toBe(500);
    expect(y2026.totalExemptionEur).toBeCloseTo(10500, 6);
    expect(y2027.baseExemptionEur).toBeCloseTo(10200, 6);
    expect(y2027.carryForwardStartEur).toBe(1500);
    expect(y2027.totalExemptionEur).toBeCloseTo(11700, 6);
  });

  it("computes true FIFO portfolio cost basis while preserving weighted average on pre2026Block", () => {
    const input = createBaseInput({
      instruments: [
        {
          isin: "IE00B4L5Y983",
          name: "iShares Core MSCI World",
          snapshotPrice2025Eur: 110,
          currentPriceEur: 125,
        },
      ],
      transactions: [
        {
          id: "buy-1",
          accountId: "acc-1",
          isin: "IE00B4L5Y983",
          type: "BUY",
          date: "2022-01-10",
          quantity: 100,
          unitPriceEur: 60,
        },
        {
          id: "buy-2",
          accountId: "acc-1",
          isin: "IE00B4L5Y983",
          type: "BUY",
          date: "2024-06-15",
          quantity: 50,
          unitPriceEur: 90,
        },
        {
          id: "sell-1",
          accountId: "acc-1",
          isin: "IE00B4L5Y983",
          type: "SELL",
          date: "2025-04-04",
          quantity: 100,
          unitPriceEur: 95,
        },
      ],
    });

    const result = calculateTaxSummary(input);
    const holding = requireItem(result.openHoldings, 0);

    expect(holding.totalQuantity).toBe(50);
    // Belgian tax pre-2026 block uses weighted average across pre-2026 buys: (100*60 + 50*90)/150 = 70
    expect(holding.pre2026Block?.weightedAvgOrigPriceEur).toBeCloseTo(70, 6);
    // Portfolio FIFO cost basis removes the oldest 100 @ 60, leaving 50 @ 90 = 4,500
    expect(holding.fifoCostBasisEur).toBeCloseTo(4500, 6);
  });
});
