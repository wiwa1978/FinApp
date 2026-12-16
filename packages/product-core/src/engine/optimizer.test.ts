import { describe, expect, it } from "vitest";
import {
  DEFAULT_BROKER_FEE_SCHEDULES,
  TOB_DEFAULTS,
} from "@product/contracts";
import {
  estimateRoundTripFriction,
  estimateSingleLegFriction,
  runOptimizer,
  type OptimizerAccount,
  type OptimizerInput,
  type OptimizerInstrument,
} from "./optimizer";
import type {
  OpenHoldingPosition,
  TaxpayerYearSummary,
} from "./taxEngine";

function makeAccount(
  overrides: Partial<OptimizerAccount> & { id: string }
): OptimizerAccount {
  const broker = overrides.broker ?? "DEGIRO";
  return {
    name: overrides.name ?? `${broker} Account`,
    broker,
    defaultTaxRegime: overrides.defaultTaxRegime ?? "FOREIGN",
    feeSchedule: overrides.feeSchedule ?? DEFAULT_BROKER_FEE_SCHEDULES[broker],
    ownerships: overrides.ownerships ?? [
      { taxpayerId: "tp-1", ownershipShare: 1 },
    ],
    regimeHistory: overrides.regimeHistory ?? [],
    ...overrides,
  };
}

function makeInstrument(
  overrides: Partial<OptimizerInstrument> & { isin: string }
): OptimizerInstrument {
  return {
    name: overrides.name ?? overrides.isin,
    ticker: overrides.ticker ?? null,
    currency: overrides.currency ?? "EUR",
    tobRate: overrides.tobRate ?? TOB_DEFAULTS.ETF_ACC_NON_BE.rate,
    tobCapEur: overrides.tobCapEur ?? TOB_DEFAULTS.ETF_ACC_NON_BE.capEur,
    snapshotPrice2025Eur: overrides.snapshotPrice2025Eur ?? 100,
    currentPriceEur: overrides.currentPriceEur ?? 120,
    ...overrides,
  };
}

function makeYearSummary(
  overrides: Partial<TaxpayerYearSummary> = {}
): TaxpayerYearSummary {
  const baseExemptionEur = overrides.baseExemptionEur ?? 10000;
  const carryForwardStartEur = overrides.carryForwardStartEur ?? 0;
  const totalExemptionEur =
    overrides.totalExemptionEur ?? baseExemptionEur + carryForwardStartEur;
  const netRealizedGainEur = overrides.netRealizedGainEur ?? 0;
  const positiveNet = Math.max(0, netRealizedGainEur);
  const remainingExemptionEur =
    overrides.remainingExemptionEur ??
    Math.max(0, totalExemptionEur - positiveNet);
  const taxableGainEur =
    overrides.taxableGainEur ?? Math.max(0, netRealizedGainEur - totalExemptionEur);

  return {
    taxpayerId: "tp-1",
    taxYear: 2026,
    realizedGainsEur: Math.max(0, netRealizedGainEur),
    realizedLossesEur: Math.max(0, -netRealizedGainEur),
    netRealizedGainEur,
    baseExemptionEur,
    carryForwardStartEur,
    totalExemptionEur,
    exemptionUsedEur: Math.min(totalExemptionEur, positiveNet),
    remainingExemptionEur,
    carryForwardUsedEur: 0,
    carryForwardEndEur: 0,
    taxableGainEur,
    taxDueEur: taxableGainEur * 0.1,
    taxWithheldEur: 0,
    netTaxPayableEur: taxableGainEur * 0.1,
    sales: [],
    ...overrides,
  };
}

describe("Friction Cost Estimation", () => {
  it("computes single-leg and round-trip friction including TOB cap, brokerage, and FX fees", () => {
    // EUR ETF on DEGIRO: TOB 0.12% of €10,000 = €12; brokerage = €2 + €1 handling = €3; FX = €0
    const singleEur = estimateSingleLegFriction({
      tradeValueEur: 10000,
      feeSchedule: DEFAULT_BROKER_FEE_SCHEDULES.DEGIRO,
      tobRate: 0.0012,
      tobCapEur: 1300,
      currency: "EUR",
    });
    expect(singleEur.tobEur).toBeCloseTo(12, 6);
    expect(singleEur.brokerageEur).toBeCloseTo(3, 6);
    expect(singleEur.fxFeeEur).toBeCloseTo(0, 6);
    expect(singleEur.totalEur).toBeCloseTo(15, 6);

    const roundTripEur = estimateRoundTripFriction({
      tradeValueEur: 10000,
      feeSchedule: DEFAULT_BROKER_FEE_SCHEDULES.DEGIRO,
      tobRate: 0.0012,
      tobCapEur: 1300,
      currency: "EUR",
    });
    expect(roundTripEur.totalEur).toBeCloseTo(30, 6);

    // USD Stock on Saxo: €1,000,000 trade -> TOB 0.35% = €3,500 capped at €1,600;
    // brokerage = 0.08% = €800 (> €2 min); FX = 0.25% = €2,500
    const singleUsd = estimateSingleLegFriction({
      tradeValueEur: 1_000_000,
      feeSchedule: DEFAULT_BROKER_FEE_SCHEDULES.SAXO,
      tobRate: 0.0035,
      tobCapEur: 1600,
      currency: "USD",
    });
    expect(singleUsd.tobEur).toBeCloseTo(1600, 6);
    expect(singleUsd.brokerageEur).toBeCloseTo(800, 6);
    expect(singleUsd.fxFeeEur).toBeCloseTo(2500, 6);
    expect(singleUsd.totalEur).toBeCloseTo(4900, 6);
  });
});

describe("Mode A — Annual Tax-Gain Harvesting", () => {
  it("ranks profitable positions by netBenefit / gain descending, filters net-negative trades, and splits the final lot", () => {
    const accounts: OptimizerAccount[] = [
      makeAccount({ id: "acc-degiro", broker: "DEGIRO", name: "DEGIRO Core" }),
      makeAccount({ id: "acc-bolero", broker: "BOLERO", name: "Bolero" }),
    ];

    const instruments: OptimizerInstrument[] = [
      // High gain-to-volume ETF (0.12% TOB, EUR): bought at 100, now 200 -> 100% gain
      makeInstrument({
        isin: "IE00B4L5Y983",
        name: "IWDA ETF",
        currency: "EUR",
        tobRate: 0.0012,
        tobCapEur: 1300,
        snapshotPrice2025Eur: 100,
        currentPriceEur: 200,
      }),
      // Medium gain stock (0.35% TOB, EUR): bought at 100, now 125 -> 25% gain
      makeInstrument({
        isin: "BE0003793107",
        name: "KBC Group",
        currency: "EUR",
        tobRate: 0.0035,
        tobCapEur: 1600,
        snapshotPrice2025Eur: 100,
        currentPriceEur: 125,
      }),
      // Tiny gain USD stock on Bolero (0.35% TOB + 0.50% FX + €7.50 fixed): net-negative!
      // 10 shares @ €102 (cost €100) -> gain €20 -> taxSaved €2, round-trip friction > €32
      makeInstrument({
        isin: "US0378331005",
        name: "Apple Inc",
        currency: "USD",
        tobRate: 0.0035,
        tobCapEur: 1600,
        snapshotPrice2025Eur: 100,
        currentPriceEur: 102,
      }),
    ];

    const openHoldings: OpenHoldingPosition[] = [
      {
        accountId: "acc-degiro",
        isin: "IE00B4L5Y983",
        totalQuantity: 60,
        pre2026Block: {
          accountId: "acc-degiro",
          isin: "IE00B4L5Y983",
          quantity: 60,
          weightedAvgOrigPriceEur: 80,
          snapshotPrice2025Eur: 100,
          effectiveSnapshotPriceEur: 100,
          missingSnapshotPrice: false,
        },
        lots: [],
        currentPriceEur: 200,
        currentValueEur: 12000,
        unrealizedGainEur: 6000, // 60 * (200 - 100) = €6,000
      },
      {
        accountId: "acc-degiro",
        isin: "BE0003793107",
        totalQuantity: 300,
        pre2026Block: null,
        lots: [
          {
            id: "lot-kbc-1",
            accountId: "acc-degiro",
            isin: "BE0003793107",
            acquisitionDate: "2026-02-01",
            quantity: 300,
            unitPriceEur: 100,
          },
        ],
        currentPriceEur: 125,
        currentValueEur: 37500,
        unrealizedGainEur: 7500, // 300 * 25 = €7,500
      },
      {
        accountId: "acc-bolero",
        isin: "US0378331005",
        totalQuantity: 10,
        pre2026Block: null,
        lots: [
          {
            id: "lot-aapl-1",
            accountId: "acc-bolero",
            isin: "US0378331005",
            acquisitionDate: "2026-03-01",
            quantity: 10,
            unitPriceEur: 100,
          },
        ],
        currentPriceEur: 102,
        currentValueEur: 1020,
        unrealizedGainEur: 20,
      },
    ];

    const input: OptimizerInput = {
      mode: "TAX_OPTIMIZATION",
      taxpayerId: "tp-1",
      taxYear: 2026,
      yearSummary: makeYearSummary({
        totalExemptionEur: 10000,
        remainingExemptionEur: 10000,
        netRealizedGainEur: 0,
      }),
      openHoldings,
      accounts,
      instruments,
    };

    const result = runOptimizer(input);

    expect(result.activeMode).toBe("TAX_GAIN_HARVESTING");
    // Apple must be filtered out because netBenefit <= 0
    expect(result.actions.map((a) => a.isin)).toEqual([
      "IE00B4L5Y983",
      "BE0003793107",
    ]);

    // 1st action: all 60 shares of IWDA (€6,000 gain)
    const iwda = result.actions[0]!;
    expect(iwda.action).toBe("SELL_AND_REBUY");
    expect(iwda.quantity).toBeCloseTo(60, 6);
    expect(iwda.isPartialLot).toBe(false);
    expect(iwda.harvestedGainEur).toBeCloseTo(6000, 2);
    expect(iwda.taxSavedEur).toBeCloseTo(600, 2);
    // Round-trip friction on €12,000: 2 * (12000 * 0.0012 + 3) = 2 * (14.4 + 3) = €34.80
    expect(iwda.frictionCostEur).toBeCloseTo(34.8, 2);
    expect(iwda.netProfitEur).toBeCloseTo(565.2, 2);

    // 2nd action: partial split of KBC to fill remaining €4,000 exemption -> 4000 / 25 = 160 shares
    const kbc = result.actions[1]!;
    expect(kbc.action).toBe("SELL_AND_REBUY");
    expect(kbc.quantity).toBeCloseTo(160, 6);
    expect(kbc.isPartialLot).toBe(true);
    expect(kbc.harvestedGainEur).toBeCloseTo(4000, 2);
    expect(kbc.taxSavedEur).toBeCloseTo(400, 2);
    // Trade value = 160 * 125 = €20,000 -> single-leg = 20000 * 0.0035 + 3 = €73 -> round-trip = €146
    expect(kbc.frictionCostEur).toBeCloseTo(146, 2);
    expect(kbc.netProfitEur).toBeCloseTo(254, 2);

    expect(result.summary.totalHarvestedGainEur).toBeCloseTo(10000, 2);
    expect(result.summary.totalTaxSavedEur).toBeCloseTo(1000, 2);
    expect(result.summary.totalFrictionCostEur).toBeCloseTo(180.8, 2);
    expect(result.summary.totalNetProfitEur).toBeCloseTo(819.2, 2);
    expect(result.summary.remainingExemptionAfterEur).toBeCloseTo(0, 2);
  });
});

describe("Mode B — Same-Year Tax-Loss Harvesting", () => {
  it("activates automatically when netRealizedGain > availableExemption and offsets taxable gains down to the exemption", () => {
    const accounts: OptimizerAccount[] = [
      makeAccount({ id: "acc-degiro", broker: "DEGIRO", name: "DEGIRO Core" }),
      makeAccount({ id: "acc-bolero", broker: "BOLERO", name: "Bolero" }),
    ];

    const instruments: OptimizerInstrument[] = [
      // Losing 2026+ ETF lot: bought at 100, now 80 -> -€20/share loss (0.12% TOB)
      makeInstrument({
        isin: "IE00B3XXRP09",
        name: "S&P 500 ETF",
        currency: "EUR",
        tobRate: 0.0012,
        tobCapEur: 1300,
        snapshotPrice2025Eur: 100,
        currentPriceEur: 80,
      }),
      // Losing Pre-2026 Block below V_snap: V_snap=100, V_orig=130, current=70 -> post-2025 loss = -€30/share
      makeInstrument({
        isin: "BE0974293251",
        name: "AB InBev",
        currency: "EUR",
        tobRate: 0.0035,
        tobCapEur: 1600,
        snapshotPrice2025Eur: 100,
        currentPriceEur: 70,
      }),
      // Tiny loss on Bolero USD stock: 5 shares bought at 100, now 99 -> -€5 loss (tax saved €0.50 < friction) -> filtered out!
      makeInstrument({
        isin: "US5949181045",
        name: "Microsoft",
        currency: "USD",
        tobRate: 0.0035,
        tobCapEur: 1600,
        snapshotPrice2025Eur: 100,
        currentPriceEur: 99,
      }),
    ];

    const openHoldings: OpenHoldingPosition[] = [
      {
        accountId: "acc-degiro",
        isin: "IE00B3XXRP09",
        totalQuantity: 100,
        pre2026Block: null,
        lots: [
          {
            id: "lot-sp500-1",
            accountId: "acc-degiro",
            isin: "IE00B3XXRP09",
            acquisitionDate: "2026-01-15",
            quantity: 100,
            unitPriceEur: 100,
          },
        ],
        currentPriceEur: 80,
        currentValueEur: 8000,
        unrealizedGainEur: -2000,
      },
      {
        accountId: "acc-degiro",
        isin: "BE0974293251",
        totalQuantity: 100,
        pre2026Block: {
          accountId: "acc-degiro",
          isin: "BE0974293251",
          quantity: 100,
          weightedAvgOrigPriceEur: 130,
          snapshotPrice2025Eur: 100,
          effectiveSnapshotPriceEur: 100,
          missingSnapshotPrice: false,
        },
        lots: [],
        currentPriceEur: 70,
        currentValueEur: 7000,
        unrealizedGainEur: -3000,
      },
      {
        accountId: "acc-bolero",
        isin: "US5949181045",
        totalQuantity: 5,
        pre2026Block: null,
        lots: [
          {
            id: "lot-msft-1",
            accountId: "acc-bolero",
            isin: "US5949181045",
            acquisitionDate: "2026-02-10",
            quantity: 5,
            unitPriceEur: 100,
          },
        ],
        currentPriceEur: 99,
        currentValueEur: 495,
        unrealizedGainEur: -5,
      },
    ];

    // Taxpayer already realized €14,000 net gain vs €10,000 exemption -> €4,000 taxable gain (€400 tax due)
    const result = runOptimizer({
      mode: "TAX_OPTIMIZATION",
      taxpayerId: "tp-1",
      taxYear: 2026,
      yearSummary: makeYearSummary({
        totalExemptionEur: 10000,
        netRealizedGainEur: 14000,
      }),
      openHoldings,
      accounts,
      instruments,
    });

    expect(result.activeMode).toBe("TAX_LOSS_HARVESTING");
    // Microsoft must be filtered out (netBenefit <= 0)
    expect(result.actions.map((a) => a.isin)).not.toContain("US5949181045");
    // Total harvested loss should offset exactly €4,000 taxable gain down to €10,000 exemption
    expect(result.summary.totalHarvestedGainEur).toBeCloseTo(-4000, 2);
    expect(result.summary.totalTaxSavedEur).toBeCloseTo(400, 2);
    expect(result.summary.taxDueBeforeEur).toBeCloseTo(400, 2);
    expect(result.summary.taxDueAfterEur).toBeCloseTo(0, 2);
    expect(result.summary.totalNetProfitEur).toBeGreaterThan(0);
    // The second action should be a partial lot split
    expect(result.actions).toHaveLength(2);
    expect(result.actions[1]!.isPartialLot).toBe(true);
  });
});

describe("Mode C — Cash-Need Liquidation", () => {
  it("prioritizes post-2025 losses, Historical Cost Exception buffers, and lowest-gain lots to raise target cash", () => {
    const accounts: OptimizerAccount[] = [
      makeAccount({ id: "acc-degiro", broker: "DEGIRO", name: "DEGIRO Core" }),
      makeAccount({ id: "acc-saxo", broker: "SAXO", name: "Saxo Bank" }),
    ];

    const instruments: OptimizerInstrument[] = [
      // 1. Post-2025 losing lot: 50 shares @ €100 (bought at €120) -> €5,000 cash, -€1,000 loss
      makeInstrument({
        isin: "LU0000000001",
        name: "Losing ETF",
        currency: "EUR",
        tobRate: 0.0012,
        tobCapEur: 1300,
        snapshotPrice2025Eur: 120,
        currentPriceEur: 100,
      }),
      // 2. Pre-2026 Block with Historical Cost Exception buffer: V_snap=80, V_orig=120, current=100 -> €0 gain, €5,000 cash
      makeInstrument({
        isin: "BE0000000002",
        name: "HCE Buffer Stock",
        currency: "EUR",
        tobRate: 0.0035,
        tobCapEur: 1600,
        snapshotPrice2025Eur: 80,
        currentPriceEur: 100,
      }),
      // 3. Low-gain lot: 100 shares @ €105 (bought at €100) -> €10,500 cash, €5/share gain
      makeInstrument({
        isin: "IE0000000003",
        name: "Low-Gain ETF",
        currency: "EUR",
        tobRate: 0.0012,
        tobCapEur: 1300,
        snapshotPrice2025Eur: 100,
        currentPriceEur: 105,
      }),
      // 4. High-gain lot: 100 shares @ €200 (bought at €100) -> €20,000 cash, €100/share gain
      makeInstrument({
        isin: "NL0000000004",
        name: "High-Gain Stock",
        currency: "EUR",
        tobRate: 0.0035,
        tobCapEur: 1600,
        snapshotPrice2025Eur: 100,
        currentPriceEur: 200,
      }),
    ];

    const openHoldings: OpenHoldingPosition[] = [
      {
        accountId: "acc-degiro",
        isin: "LU0000000001",
        totalQuantity: 50,
        pre2026Block: null,
        lots: [
          {
            id: "lot-loss",
            accountId: "acc-degiro",
            isin: "LU0000000001",
            acquisitionDate: "2026-01-10",
            quantity: 50,
            unitPriceEur: 120,
          },
        ],
        currentPriceEur: 100,
        currentValueEur: 5000,
        unrealizedGainEur: -1000,
      },
      {
        accountId: "acc-saxo",
        isin: "BE0000000002",
        totalQuantity: 50,
        pre2026Block: {
          accountId: "acc-saxo",
          isin: "BE0000000002",
          quantity: 50,
          weightedAvgOrigPriceEur: 120,
          snapshotPrice2025Eur: 80,
          effectiveSnapshotPriceEur: 80,
          missingSnapshotPrice: false,
        },
        lots: [],
        currentPriceEur: 100,
        currentValueEur: 5000,
        unrealizedGainEur: 0,
      },
      {
        accountId: "acc-degiro",
        isin: "IE0000000003",
        totalQuantity: 100,
        pre2026Block: null,
        lots: [
          {
            id: "lot-low",
            accountId: "acc-degiro",
            isin: "IE0000000003",
            acquisitionDate: "2026-01-20",
            quantity: 100,
            unitPriceEur: 100,
          },
        ],
        currentPriceEur: 105,
        currentValueEur: 10500,
        unrealizedGainEur: 500,
      },
      {
        accountId: "acc-saxo",
        isin: "NL0000000004",
        totalQuantity: 100,
        pre2026Block: null,
        lots: [
          {
            id: "lot-high",
            accountId: "acc-saxo",
            isin: "NL0000000004",
            acquisitionDate: "2026-01-25",
            quantity: 100,
            unitPriceEur: 100,
          },
        ],
        currentPriceEur: 200,
        currentValueEur: 20000,
        unrealizedGainEur: 10000,
      },
    ];

    // Need €14,200 cash -> should take:
    // 1. All €5,000 of Losing ETF (-€1,000 loss)
    // 2. All €5,000 of HCE Buffer Stock (€0 gain)
    // 3. Partial €4,200 (40 shares @ €105) of Low-Gain ETF (+€200 gain)
    // Never touches High-Gain Stock!
    const result = runOptimizer({
      mode: "CASH_NEED",
      targetCashEur: 14200,
      taxpayerId: "tp-1",
      taxYear: 2026,
      yearSummary: makeYearSummary({
        totalExemptionEur: 10000,
        netRealizedGainEur: 0,
      }),
      openHoldings,
      accounts,
      instruments,
    });

    expect(result.activeMode).toBe("CASH_NEED_LIQUIDATION");
    expect(result.actions.map((a) => a.isin)).toEqual([
      "LU0000000001",
      "BE0000000002",
      "IE0000000003",
    ]);
    expect(result.actions.every((a) => a.action === "SELL")).toBe(true);
    expect(result.actions[2]!.isPartialLot).toBe(true);
    expect(result.actions[2]!.quantity).toBeCloseTo(40, 6);
    expect(result.summary.totalProceedsEur).toBeCloseTo(14200, 2);
    expect(result.summary.cashShortfallEur).toBeCloseTo(0, 2);
    expect(result.summary.totalImmediateTaxDueEur).toBeCloseTo(0, 2);
    // Single-leg sell friction on €5,000 DEGIRO ETF: 5000*0.0012 + 3 = €9.00
    expect(result.actions[0]!.frictionCostEur).toBeCloseTo(9, 2);
  });

  it("computes immediate tax due when cash liquidation pushes net realized gain above exemption, and reports shortfall", () => {
    const accounts: OptimizerAccount[] = [
      makeAccount({ id: "acc-degiro", broker: "DEGIRO", name: "DEGIRO" }),
    ];
    const instruments: OptimizerInstrument[] = [
      makeInstrument({
        isin: "IE00B4L5Y983",
        name: "IWDA ETF",
        currency: "EUR",
        tobRate: 0.0012,
        tobCapEur: 1300,
        snapshotPrice2025Eur: 100,
        currentPriceEur: 200,
      }),
    ];
    const openHoldings: OpenHoldingPosition[] = [
      {
        accountId: "acc-degiro",
        isin: "IE00B4L5Y983",
        totalQuantity: 200,
        pre2026Block: null,
        lots: [
          {
            id: "lot-1",
            accountId: "acc-degiro",
            isin: "IE00B4L5Y983",
            acquisitionDate: "2026-01-05",
            quantity: 200,
            unitPriceEur: 100,
          },
        ],
        currentPriceEur: 200,
        currentValueEur: 40000,
        unrealizedGainEur: 20000,
      },
    ];

    // Need €50,000 cash, only €40,000 available -> €20,000 gain, €10,000 exemption -> €1,000 immediate tax due, €10,000 shortfall
    const result = runOptimizer({
      mode: "CASH_NEED",
      targetCashEur: 50000,
      taxpayerId: "tp-1",
      taxYear: 2026,
      yearSummary: makeYearSummary({
        totalExemptionEur: 10000,
        netRealizedGainEur: 0,
      }),
      openHoldings,
      accounts,
      instruments,
    });

    expect(result.summary.totalProceedsEur).toBeCloseTo(40000, 2);
    expect(result.summary.cashShortfallEur).toBeCloseTo(10000, 2);
    expect(result.summary.totalImmediateTaxDueEur).toBeCloseTo(1000, 2);
    expect(result.summary.taxDueAfterEur).toBeCloseTo(1000, 2);
  });
});

describe("Strategic Alerts", () => {
  it("flags 2030 Historical Basis Cliff for Pre-2026 Blocks with V_orig_avg > V_snap and currentPrice < V_orig_avg", () => {
    const accounts: OptimizerAccount[] = [
      makeAccount({ id: "acc-bolero", broker: "BOLERO", name: "Bolero Main" }),
    ];
    const instruments: OptimizerInstrument[] = [
      // Cliff position: V_orig=150 > V_snap=100, current=120 < V_orig
      makeInstrument({
        isin: "BE0003818359",
        name: "Proximus",
        currency: "EUR",
        tobRate: 0.0035,
        tobCapEur: 1600,
        snapshotPrice2025Eur: 100,
        currentPriceEur: 120,
      }),
      // NOT a cliff position: current=160 >= V_orig=150 (already above original cost)
      makeInstrument({
        isin: "BE0003793107",
        name: "KBC",
        currency: "EUR",
        tobRate: 0.0035,
        tobCapEur: 1600,
        snapshotPrice2025Eur: 100,
        currentPriceEur: 160,
      }),
    ];

    const openHoldings: OpenHoldingPosition[] = [
      {
        accountId: "acc-bolero",
        isin: "BE0003818359",
        totalQuantity: 100,
        pre2026Block: {
          accountId: "acc-bolero",
          isin: "BE0003818359",
          quantity: 100,
          weightedAvgOrigPriceEur: 150,
          snapshotPrice2025Eur: 100,
          effectiveSnapshotPriceEur: 100,
          missingSnapshotPrice: false,
        },
        lots: [],
        currentPriceEur: 120,
        currentValueEur: 12000,
        unrealizedGainEur: 0,
      },
      {
        accountId: "acc-bolero",
        isin: "BE0003793107",
        totalQuantity: 50,
        pre2026Block: {
          accountId: "acc-bolero",
          isin: "BE0003793107",
          quantity: 50,
          weightedAvgOrigPriceEur: 150,
          snapshotPrice2025Eur: 100,
          effectiveSnapshotPriceEur: 100,
          missingSnapshotPrice: false,
        },
        lots: [],
        currentPriceEur: 160,
        currentValueEur: 8000,
        unrealizedGainEur: 500,
      },
    ];

    const result = runOptimizer({
      mode: "TAX_OPTIMIZATION",
      taxpayerId: "tp-1",
      taxYear: 2026,
      yearSummary: makeYearSummary({ totalExemptionEur: 10000 }),
      openHoldings,
      accounts,
      instruments,
    });

    const cliffAlerts = result.alerts.filter(
      (a) => a.type === "HISTORICAL_BASIS_CLIFF_2030"
    );
    expect(cliffAlerts).toHaveLength(1);
    expect(cliffAlerts[0]!.isin).toBe("BE0003818359");
    // Max extra tax exposure if held past 2030 and sold at V_orig: (150 - 100) * 100 * 0.10 = €500
    expect(cliffAlerts[0]!.maxExtraTaxExposureEur).toBeCloseTo(500, 2);

    // After 2030 (e.g. 2031), Historical Cost Exception has already expired, so no 2030 cliff warning
    const result2031 = runOptimizer({
      mode: "TAX_OPTIMIZATION",
      taxpayerId: "tp-1",
      taxYear: 2031,
      yearSummary: makeYearSummary({ taxYear: 2031, totalExemptionEur: 10000 }),
      openHoldings,
      accounts,
      instruments,
    });
    expect(
      result2031.alerts.filter((a) => a.type === "HISTORICAL_BASIS_CLIFF_2030")
    ).toHaveLength(0);
  });

  it("flags Carry-Forward Trade-Off warning when a proposed Mode A harvest is under €1,000", () => {
    const accounts: OptimizerAccount[] = [
      makeAccount({ id: "acc-degiro", broker: "DEGIRO", name: "DEGIRO" }),
    ];
    const instruments: OptimizerInstrument[] = [
      // 6 shares @ €200 (cost €100) -> €600 gain (< €1,000), tax saved €60, friction ~€8.88 -> net positive
      makeInstrument({
        isin: "IE00B4L5Y983",
        name: "IWDA ETF",
        currency: "EUR",
        tobRate: 0.0012,
        tobCapEur: 1300,
        snapshotPrice2025Eur: 100,
        currentPriceEur: 200,
      }),
    ];
    const openHoldings: OpenHoldingPosition[] = [
      {
        accountId: "acc-degiro",
        isin: "IE00B4L5Y983",
        totalQuantity: 6,
        pre2026Block: null,
        lots: [
          {
            id: "lot-1",
            accountId: "acc-degiro",
            isin: "IE00B4L5Y983",
            acquisitionDate: "2026-01-10",
            quantity: 6,
            unitPriceEur: 100,
          },
        ],
        currentPriceEur: 200,
        currentValueEur: 1200,
        unrealizedGainEur: 600,
      },
    ];

    const result = runOptimizer({
      mode: "TAX_OPTIMIZATION",
      taxpayerId: "tp-1",
      taxYear: 2026,
      yearSummary: makeYearSummary({
        totalExemptionEur: 10000,
        netRealizedGainEur: 0,
      }),
      openHoldings,
      accounts,
      instruments,
    });

    const cfAlerts = result.alerts.filter(
      (a) => a.type === "CARRY_FORWARD_TRADE_OFF"
    );
    expect(cfAlerts).toHaveLength(1);
    expect(cfAlerts[0]!.proposedHarvestGainEur).toBeCloseTo(600, 2);
    expect(cfAlerts[0]!.carryForwardForfeitedEur).toBeCloseTo(600, 2);
  });
});

describe("Joint Accounts & Missing Prices", () => {
  it("attributes gains, proceeds, and friction by Ownership Share and tracks missing prices", () => {
    const accounts: OptimizerAccount[] = [
      makeAccount({
        id: "acc-joint",
        broker: "DEGIRO",
        name: "Joint DEGIRO",
        ownerships: [
          { taxpayerId: "tp-1", ownershipShare: 0.5 },
          { taxpayerId: "tp-2", ownershipShare: 0.5 },
        ],
      }),
    ];
    const instruments: OptimizerInstrument[] = [
      makeInstrument({
        isin: "IE00B4L5Y983",
        name: "IWDA ETF",
        currency: "EUR",
        tobRate: 0.0012,
        tobCapEur: 1300,
        snapshotPrice2025Eur: 100,
        currentPriceEur: 200,
      }),
      makeInstrument({
        isin: "MISSING12345",
        name: "Unpriced Asset",
        currency: "EUR",
        tobRate: 0.0035,
        tobCapEur: 1600,
        snapshotPrice2025Eur: 100,
        currentPriceEur: null,
      }),
    ];
    const openHoldings: OpenHoldingPosition[] = [
      {
        accountId: "acc-joint",
        isin: "IE00B4L5Y983",
        totalQuantity: 100,
        pre2026Block: null,
        lots: [
          {
            id: "lot-joint",
            accountId: "acc-joint",
            isin: "IE00B4L5Y983",
            acquisitionDate: "2026-01-10",
            quantity: 100,
            unitPriceEur: 100,
          },
        ],
        currentPriceEur: 200,
        currentValueEur: 20000,
        unrealizedGainEur: 10000,
      },
      {
        accountId: "acc-joint",
        isin: "MISSING12345",
        totalQuantity: 10,
        pre2026Block: null,
        lots: [
          {
            id: "lot-missing",
            accountId: "acc-joint",
            isin: "MISSING12345",
            acquisitionDate: "2026-01-10",
            quantity: 10,
            unitPriceEur: 100,
          },
        ],
        currentPriceEur: null,
        currentValueEur: null,
        unrealizedGainEur: null,
      },
    ];

    const result = runOptimizer({
      mode: "TAX_OPTIMIZATION",
      taxpayerId: "tp-1",
      taxYear: 2026,
      yearSummary: makeYearSummary({ totalExemptionEur: 10000 }),
      openHoldings,
      accounts,
      instruments,
    });

    expect(result.missingPriceIsins).toEqual(["MISSING12345"]);
    expect(result.actions).toHaveLength(1);
    expect(result.actions[0]!.ownershipShare).toBe(0.5);
    // Account-level gain is €10,000, tp-1 owns 50% -> €5,000 attributed gain
    expect(result.actions[0]!.harvestedGainEur).toBeCloseTo(5000, 2);
    expect(result.actions[0]!.taxSavedEur).toBeCloseTo(500, 2);
  });

  it("enforces strict per-account FIFO ordering (Pre-2026 Block before 2026+ Lots)", () => {
    const accounts: OptimizerAccount[] = [
      makeAccount({ id: "acc-degiro", broker: "DEGIRO", name: "DEGIRO" }),
    ];
    const instruments: OptimizerInstrument[] = [
      makeInstrument({
        isin: "IE00B4L5Y983",
        name: "IWDA ETF",
        currency: "EUR",
        tobRate: 0.0012,
        tobCapEur: 1300,
        snapshotPrice2025Eur: 100,
        currentPriceEur: 150,
      }),
    ];
    const openHoldings: OpenHoldingPosition[] = [
      {
        accountId: "acc-degiro",
        isin: "IE00B4L5Y983",
        totalQuantity: 150,
        pre2026Block: {
          accountId: "acc-degiro",
          isin: "IE00B4L5Y983",
          quantity: 100,
          weightedAvgOrigPriceEur: 90,
          snapshotPrice2025Eur: 100,
          effectiveSnapshotPriceEur: 100,
          missingSnapshotPrice: false,
        },
        lots: [
          {
            id: "lot-2026",
            accountId: "acc-degiro",
            isin: "IE00B4L5Y983",
            acquisitionDate: "2026-02-01",
            quantity: 50,
            unitPriceEur: 110,
          },
        ],
        currentPriceEur: 150,
        currentValueEur: 22500,
        unrealizedGainEur: 7000, // 100*50 + 50*40 = 7000
      },
    ];

    const result = runOptimizer({
      mode: "TAX_OPTIMIZATION",
      taxpayerId: "tp-1",
      taxYear: 2026,
      yearSummary: makeYearSummary({ totalExemptionEur: 10000 }),
      openHoldings,
      accounts,
      instruments,
    });

    expect(result.actions).toHaveLength(2);
    expect(result.actions[0]!.source).toBe("PRE_2026_BLOCK");
    expect(result.actions[0]!.quantity).toBeCloseTo(100, 6);
    expect(result.actions[1]!.source).toBe("LOT_2026_PLUS");
    expect(result.actions[1]!.lotId).toBe("lot-2026");
    expect(result.actions[1]!.quantity).toBeCloseTo(50, 6);
    expect(result.summary.totalHarvestedGainEur).toBeCloseTo(7000, 2);
  });
});

describe("Friction Cost estimator", () => {
  it("handles zero TOB rate, capped TOB, and uncapped TOB (tobCapEur === 0 with tobRate > 0)", () => {
    const zeroTob = estimateSingleLegFriction({
      tradeValueEur: 10_000,
      feeSchedule: DEFAULT_BROKER_FEE_SCHEDULES.DEGIRO,
      tobRate: 0,
      tobCapEur: 0,
      currency: "EUR",
    });
    expect(zeroTob.tobEur).toBe(0);
    expect(zeroTob.brokerageEur).toBeCloseTo(3, 6);
    expect(zeroTob.fxFeeEur).toBe(0);
    expect(zeroTob.totalEur).toBeCloseTo(3, 6);

    const cappedTob = estimateSingleLegFriction({
      tradeValueEur: 500_000,
      feeSchedule: DEFAULT_BROKER_FEE_SCHEDULES.SAXO,
      tobRate: 0.0035,
      tobCapEur: 1600,
      currency: "USD",
    });
    expect(cappedTob.tobEur).toBe(1600);
    expect(cappedTob.brokerageEur).toBeCloseTo(400, 6);
    expect(cappedTob.fxFeeEur).toBeCloseTo(1250, 6);
    expect(cappedTob.totalEur).toBeCloseTo(3250, 6);

    const uncappedTob = estimateSingleLegFriction({
      tradeValueEur: 100_000,
      feeSchedule: DEFAULT_BROKER_FEE_SCHEDULES.DEGIRO,
      tobRate: 0.0035,
      tobCapEur: 0,
      currency: "EUR",
    });
    expect(uncappedTob.tobEur).toBeCloseTo(350, 6);
    expect(uncappedTob.totalEur).toBeCloseTo(353, 6);
  });
});
