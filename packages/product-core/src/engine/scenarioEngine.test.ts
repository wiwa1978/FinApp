import { describe, expect, it } from "vitest";
import { DEFAULT_BROKER_FEE_SCHEDULES } from "@product/contracts";
import {
  compareScenarios,
  getBuiltInScenarioPresets,
  projectInstrumentPrice,
  runScenario,
  type ScenarioDefinition,
  type ScenarioEngineInput,
} from "./scenarioEngine";

function makeBaseInput(
  overrides: Partial<ScenarioEngineInput> = {}
): ScenarioEngineInput {
  return {
    taxpayerId: "tp-1",
    startYear: 2026,
    taxpayers: [{ id: "tp-1", name: "Alice" }],
    taxProfiles: [
      {
        taxpayerId: "tp-1",
        startYear: 2026,
        baseExemptionEur: 10_000,
        indexationRate: 0,
        initialCarryForwardEur: 0,
      },
    ],
    accounts: [
      {
        id: "acc-degiro",
        name: "DEGIRO Core",
        broker: "DEGIRO",
        defaultTaxRegime: "FOREIGN",
        feeSchedule: DEFAULT_BROKER_FEE_SCHEDULES.DEGIRO,
        ownerships: [{ taxpayerId: "tp-1", ownershipShare: 1 }],
        regimeHistory: [],
      },
    ],
    instruments: [
      {
        isin: "IE00B4L5Y983",
        name: "iShares MSCI World",
        ticker: "IWDA.AS",
        currency: "EUR",
        tobRate: 0.0012,
        tobCapEur: 1300,
        snapshotPrice2025Eur: 100,
        currentPriceEur: 100,
      },
    ],
    transactions: [
      {
        id: "tx-buy-1",
        accountId: "acc-degiro",
        isin: "IE00B4L5Y983",
        type: "BUY",
        date: "2024-06-01",
        quantity: 1000,
        unitPriceEur: 90,
      },
    ],
    ...overrides,
  };
}

describe("Multi-Year Scenario Engine", () => {
  it("projects instrument prices with compound annual return", () => {
    expect(projectInstrumentPrice(100, 0.1, 0)).toBeCloseTo(100, 6);
    expect(projectInstrumentPrice(100, 0.1, 1)).toBeCloseTo(110, 6);
    expect(projectInstrumentPrice(100, 0.1, 2)).toBeCloseTo(121, 6);
    expect(projectInstrumentPrice(100, 0.07, 4)).toBeCloseTo(
      100 * Math.pow(1.07, 4),
      6
    );
  });

  it("simulates Hold Until Final Year (Baseline) with Carry-Forward accumulation, €5,000 cap, and Terminal Liquidation Tax", () => {
    // 1000 units, snapshot 100, current 100, 10% annual growth over 7 years (2026..2032)
    // Carry-Forward end of 2026=1000, 2027=2000, 2028=3000, 2029=4000, 2030=5000, 2031=5000 (capped!), 2032=5000 (capped!)
    const input = makeBaseInput();
    const holdScenario: ScenarioDefinition = {
      id: "hold-7y",
      name: "Hold Until Final Year (Baseline)",
      preset: "HOLD_BASELINE",
      horizonYears: 7,
      annualGrowthRate: 0.1,
      plannedTrades: [],
    };

    const result = runScenario(input, holdScenario);

    expect(result.years).toHaveLength(7);
    expect(result.years[0]!.year).toBe(2026);
    expect(result.years[6]!.year).toBe(2032);

    // Carry-Forward accumulates by €1,000/yr and caps at €5,000
    expect(result.years[0]!.carryForwardEndEur).toBeCloseTo(1000, 2);
    expect(result.years[4]!.carryForwardEndEur).toBeCloseTo(5000, 2);
    expect(result.years[5]!.carryForwardStartEur).toBeCloseTo(5000, 2);
    expect(result.years[5]!.carryForwardEndEur).toBeCloseTo(5000, 2);
    expect(result.years[6]!.carryForwardStartEur).toBeCloseTo(5000, 2);
    expect(result.years[6]!.totalExemptionEur).toBeCloseTo(15_000, 2);

    // Zero annual tax and friction during hold years
    expect(result.totals.totalAnnualTaxPaidEur).toBeCloseTo(0, 2);
    expect(result.totals.totalAnnualFrictionPaidEur).toBeCloseTo(0, 2);

    // Terminal price in 2032 (offset 6): 100 * 1.1^6 = 177.1561
    const expectedTerminalPrice = 100 * Math.pow(1.1, 6);
    const expectedGrossValue = 1000 * expectedTerminalPrice;
    const expectedGain = expectedGrossValue - 100_000;
    // Total exemption in 2032 is €15,000 (€10k base + €5k carry-forward)
    const expectedTerminalTax = Math.max(0, expectedGain - 15_000) * 0.1;

    expect(result.terminal.grossPortfolioValueEur).toBeCloseTo(
      expectedGrossValue,
      2
    );
    expect(result.terminal.terminalLiquidationTaxEur).toBeCloseTo(
      expectedTerminalTax,
      2
    );
    expect(result.terminal.terminalLiquidationFrictionEur).toBeGreaterThan(0);
    expect(result.totals.totalNetWealthEur).toBeCloseTo(
      expectedGrossValue -
        expectedTerminalTax -
        result.terminal.terminalLiquidationFrictionEur,
      2
    );
  });

  it("models SELL_AND_REBUY cost-basis step-up with doubled Friction Cost and per-trade price override", () => {
    // 100 units, snapshot 100, current 100, 0% growth, 2-year horizon (2026..2027)
    // Custom trade in 2026: SELL_AND_REBUY 100 units with override price €180 (gain = €8,000, tax-free under €10k exemption)
    // Custom trade in 2027: SELL 100 units with override price €220 -> because basis stepped up to €180, gain is only €4,000 (not €12,000!)
    const input = makeBaseInput({
      transactions: [
        {
          id: "tx-buy-1",
          accountId: "acc-degiro",
          isin: "IE00B4L5Y983",
          type: "BUY",
          date: "2024-06-01",
          quantity: 100,
          unitPriceEur: 90,
        },
      ],
    });

    const customScenario: ScenarioDefinition = {
      id: "custom-step-up",
      name: "Custom Step-Up Plan",
      preset: "CUSTOM",
      horizonYears: 2,
      annualGrowthRate: 0,
      plannedTrades: [
        {
          id: "t1",
          year: 2026,
          accountId: "acc-degiro",
          isin: "IE00B4L5Y983",
          action: "SELL_AND_REBUY",
          quantity: 100,
          overrideUnitPriceEur: 180,
        },
        {
          id: "t2",
          year: 2027,
          accountId: "acc-degiro",
          isin: "IE00B4L5Y983",
          action: "SELL",
          quantity: 100,
          overrideUnitPriceEur: 220,
        },
      ],
    };

    const result = runScenario(input, customScenario);

    // 2026: realized gain €8,000, tax €0
    expect(result.years[0]!.netRealizedGainEur).toBeCloseTo(8000, 2);
    expect(result.years[0]!.taxDueEur).toBeCloseTo(0, 2);
    expect(result.years[0]!.executedTrades[0]!.priceOverridden).toBe(true);

    // Round-trip friction on €18,000 trade at DEGIRO (€2 + €1 handling + 0.12% TOB = €3 + €21.60 = €24.60 per leg -> €49.20 round-trip)
    expect(result.years[0]!.frictionCostEur).toBeCloseTo(49.2, 2);

    // 2027: basis was stepped up to €180, so selling at €220 yields €4,000 gain (tax €0), NOT €12,000!
    expect(result.years[1]!.netRealizedGainEur).toBeCloseTo(4000, 2);
    expect(result.years[1]!.taxDueEur).toBeCloseTo(0, 2);

    // Single-leg sell friction on €22,000 at DEGIRO (€3 + €26.40 = €29.40)
    expect(result.years[1]!.frictionCostEur).toBeCloseTo(29.4, 2);

    // All shares sold in 2027 -> terminal portfolio value and terminal tax are €0
    expect(result.terminal.grossPortfolioValueEur).toBeCloseTo(0, 2);
    expect(result.terminal.terminalLiquidationTaxEur).toBeCloseTo(0, 2);
    expect(result.totals.totalNetWealthEur).toBeCloseTo(
      22_000 - 49.2 - 29.4,
      2
    );
  });

  it("runs Annual Tax-Gain Harvesting each December and beats Hold Baseline on Total Net Wealth", () => {
    // 1000 units, snapshot 100, current 120 (already €20k unrealized gain in 2026), 10% annual growth over 5 years (2026..2030)
    const input = makeBaseInput({
      instruments: [
        {
          isin: "IE00B4L5Y983",
          name: "iShares MSCI World",
          ticker: "IWDA.AS",
          currency: "EUR",
          tobRate: 0.0012,
          tobCapEur: 1300,
          snapshotPrice2025Eur: 100,
          currentPriceEur: 120,
        },
      ],
    });

    const presets = getBuiltInScenarioPresets(5, 0.1);
    const holdPreset = presets.find((p) => p.preset === "HOLD_BASELINE")!;
    const harvestPreset = presets.find((p) => p.preset === "ANNUAL_HARVEST")!;
    const doNothing2026Preset = presets.find(
      (p) => p.preset === "DO_NOTHING_2026_SELL_2027"
    )!;

    const comparison = compareScenarios(input, [
      holdPreset,
      harvestPreset,
      doNothing2026Preset,
    ]);

    expect(comparison.scenarios).toHaveLength(3);
    const holdRes = comparison.scenarios[0]!;
    const harvestRes = comparison.scenarios[1]!;
    const skip2026Res = comparison.scenarios[2]!;

    // Annual Harvest uses ~€10,000 exemption in years 2026..2029 with €0 annual tax,
    // and skips redundant SELL_AND_REBUY in endYear (2030) since terminal liquidation on 2030-12-31 uses 2030's exemption
    for (const y of harvestRes.years.slice(0, -1)) {
      expect(y.exemptionUsedEur).toBeCloseTo(10_000, 1);
      expect(y.taxDueEur).toBeCloseTo(0, 2);
      expect(y.frictionCostEur).toBeGreaterThan(0);
      expect(y.tradesExecutedCount).toBeGreaterThan(0);
    }
    const finalYearMetrics = harvestRes.years[harvestRes.years.length - 1]!;
    expect(finalYearMetrics.year).toBe(2030);
    expect(finalYearMetrics.tradesExecutedCount).toBe(0);
    expect(finalYearMetrics.frictionCostEur).toBeCloseTo(0, 2);
    expect(harvestRes.totals.totalExemptionUsedEur).toBeCloseTo(40_000, 1);

    // Do Nothing in 2026, Sell in 2027: €0 used in 2026 -> €1,000 Carry-Forward -> €11,000 harvested in 2027
    expect(skip2026Res.years[0]!.exemptionUsedEur).toBeCloseTo(0, 2);
    expect(skip2026Res.years[0]!.carryForwardEndEur).toBeCloseTo(1000, 2);
    expect(skip2026Res.years[1]!.totalExemptionEur).toBeCloseTo(11_000, 2);
    expect(skip2026Res.years[1]!.exemptionUsedEur).toBeCloseTo(11_000, 1);
    expect(skip2026Res.years[2]!.tradesExecutedCount).toBe(0);

    // Fair Terminal Liquidation Tax comparison:
    // Annual Harvest has significantly lower Terminal Liquidation Tax and higher Total Net Wealth than Hold Baseline
    expect(harvestRes.terminal.terminalLiquidationTaxEur).toBeLessThan(
      holdRes.terminal.terminalLiquidationTaxEur
    );
    expect(harvestRes.totals.totalNetWealthEur).toBeGreaterThan(
      holdRes.totals.totalNetWealthEur
    );
    expect(comparison.bestScenarioId).toBe(harvestPreset.id);

    // Non-destructive: original transactions untouched
    expect(input.transactions).toHaveLength(1);
  });

  it("attributes joint-account holdings, Friction Costs, and Terminal Liquidation Tax by Ownership Share", () => {
    const input = makeBaseInput({
      taxpayers: [
        { id: "tp-1", name: "Alice" },
        { id: "tp-2", name: "Bob" },
      ],
      taxProfiles: [
        {
          taxpayerId: "tp-1",
          startYear: 2026,
          baseExemptionEur: 10_000,
          indexationRate: 0,
          initialCarryForwardEur: 0,
        },
        {
          taxpayerId: "tp-2",
          startYear: 2026,
          baseExemptionEur: 10_000,
          indexationRate: 0,
          initialCarryForwardEur: 0,
        },
      ],
      accounts: [
        {
          id: "acc-joint",
          name: "Joint DEGIRO",
          broker: "DEGIRO",
          defaultTaxRegime: "FOREIGN",
          feeSchedule: DEFAULT_BROKER_FEE_SCHEDULES.DEGIRO,
          ownerships: [
            { taxpayerId: "tp-1", ownershipShare: 0.5 },
            { taxpayerId: "tp-2", ownershipShare: 0.5 },
          ],
          regimeHistory: [],
        },
      ],
      instruments: [
        {
          isin: "IE00B4L5Y983",
          name: "iShares MSCI World",
          ticker: "IWDA.AS",
          currency: "EUR",
          tobRate: 0.0012,
          tobCapEur: 1300,
          snapshotPrice2025Eur: 100,
          currentPriceEur: 140,
        },
      ],
      transactions: [
        {
          id: "tx-joint-buy",
          accountId: "acc-joint",
          isin: "IE00B4L5Y983",
          type: "BUY",
          date: "2024-06-01",
          quantity: 1000,
          unitPriceEur: 100,
        },
      ],
    });

    const hold: ScenarioDefinition = {
      id: "hold-1y",
      name: "Hold 1Y",
      preset: "HOLD_BASELINE",
      horizonYears: 1,
      annualGrowthRate: 0,
      plannedTrades: [],
    };

    const res = runScenario(input, hold);
    // Total account value = €140,000, Alice's 50% share = €70,000; gain = €20,000; exemption = €10,000 -> tax = €1,000
    expect(res.terminal.grossPortfolioValueEur).toBeCloseTo(70_000, 2);
    expect(res.terminal.unrealizedGainEur).toBeCloseTo(20_000, 2);
    expect(res.terminal.terminalLiquidationTaxEur).toBeCloseTo(1000, 2);
  });
});
