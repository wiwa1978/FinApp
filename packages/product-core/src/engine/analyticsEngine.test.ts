import { describe, expect, it } from "vitest";
import {
  computeHistoricalFifoRealizedPnl,
  computePortfolioAnalytics,
} from "./analyticsEngine";

describe("analyticsEngine", () => {
  it("computes ETF X-ray look-through combining direct stocks and ETF holdings + weighted TER", () => {
    const res = computePortfolioAnalytics({
      holdings: [
        {
          isin: "IE00B4L5Y983",
          name: "iShares Core MSCI World",
          ticker: "IWDA.AS",
          assetType: "ETF_ACC_NON_BE",
          currency: "EUR",
          quantity: 100,
          currentPriceEur: 100,
          costBasisEur: 8000,
          marketValueEur: 10000,
          unrealizedGainEur: 2000,
        },
        {
          isin: "US0378331005",
          name: "Apple Inc.",
          ticker: "AAPL",
          assetType: "STOCK",
          currency: "USD",
          quantity: 10,
          currentPriceEur: 200,
          costBasisEur: 1500,
          marketValueEur: 2000,
          unrealizedGainEur: 500,
        },
      ],
      realizedPnlEur: 300,
      netDividendsEur: 120,
      priceHistoryByIsin: {},
      benchmarkMsciWorldHistory: [],
      metadataByIsin: {
        IE00B4L5Y983: {
          isin: "IE00B4L5Y983",
          sector: null,
          region: "Wereld",
          country: null,
          exchange: "AMS",
          peRatio: null,
          ter: 0.002,
          dividendYieldTtm: null,
          isBondMixed: false,
          holdings: [{ name: "Apple Inc.", symbol: "AAPL", weightPct: 6 }],
          sectors: [{ name: "Technology", weightPct: 25 }],
          regions: [{ name: "Noord-Amerika", weightPct: 70 }],
          manualOverride: false,
          fetchedAt: "2026-01-01T00:00:00Z",
        },
        US0378331005: {
          isin: "US0378331005",
          sector: "Technology",
          region: "Noord-Amerika",
          country: "United States",
          exchange: "NASDAQ",
          peRatio: 30,
          ter: null,
          dividendYieldTtm: 0.005,
          isBondMixed: false,
          holdings: [],
          sectors: [],
          regions: [],
          manualOverride: false,
          fetchedAt: "2026-01-01T00:00:00Z",
        },
      },
      feeItems: [
        {
          isin: "IE00B4L5Y983",
          name: "IWDA",
          isActiveHolding: true,
          feeEur: 3,
          tobEur: 12,
          fxFeeEur: 0,
          investedEur: 8000,
        },
      ],
    });

    expect(res.summary.totalPnlEur).toBe(2920); // 2000 + 500 + 300 + 120
    expect(res.etfXray.etfCount).toBe(1);
    expect(res.etfXray.weightedTerPct).toBe(0.2);
    expect(res.etfXray.estimatedAnnualTerEur).toBe(20);
    // Apple combined: 2000/12000 (16.67%) direct + (10000/12000)*6% (5%) via IWDA = 21.67%
    const apple = res.etfXray.topUnderlyingCompanies.find(
      (c) => c.name === "Apple Inc."
    );
    expect(apple?.totalWeightPct).toBeCloseTo(21.67, 1);
    expect(apple?.sources).toContain("Direct");
    expect(apple?.sources).toContain("IWDA.AS");
    expect(apple?.contributions.length).toBe(2);
    expect(apple?.symbol).toBe("AAPL");
    expect(res.concentrationWarnings.some((w) => w.code === "SINGLE_POSITION")).toBe(
      true
    );
    expect(res.concentration.topPosition?.isEtf).toBe(true);
    expect(res.concentration.topCompany?.name).toBe("Apple Inc.");
    expect(res.concentration.topSector?.name).toBe("Technologie");
    expect(res.allocation.byCurrency.some((c) => c.name === "USD")).toBe(true);
    expect(res.etfXray.estimatedCompanyCount).toBeGreaterThan(1000);
    expect(res.fees.totalAllFeesEur).toBe(15);
    expect(res.fees.perInstrument).toHaveLength(1);
    expect(res.fees.perInstrument[0]?.feesEur).toBe(15);
  });

  it("computes volatility and beta vs MSCI World from daily price histories", () => {
    const dates = Array.from({ length: 20 }, (_, i) => {
      const d = new Date(Date.UTC(2026, 0, 1 + i));
      return d.toISOString().slice(0, 10);
    });
    const bench = dates.map((date, i) => ({
      date,
      closeEur: 100 * Math.pow(1.01, i) * (i % 2 === 0 ? 1.005 : 0.995),
    }));
    const asset = dates.map((date, i) => ({
      date,
      closeEur: 100 * Math.pow(1.01, i) * (i % 2 === 0 ? 1.005 : 0.995),
    }));

    const res = computePortfolioAnalytics({
      holdings: [
        {
          isin: "IE00B4L5Y983",
          name: "IWDA",
          ticker: "IWDA.AS",
          assetType: "ETF_ACC_NON_BE",
          currency: "EUR",
          quantity: 10,
          currentPriceEur: 120,
          costBasisEur: 1000,
          marketValueEur: 1200,
          unrealizedGainEur: 200,
        },
      ],
      realizedPnlEur: 0,
      netDividendsEur: 0,
      priceHistoryByIsin: { IE00B4L5Y983: asset },
      benchmarkMsciWorldHistory: bench,
      metadataByIsin: {},
      feeItems: [],
    });

    expect(res.riskProfile.annualizedVolatilityPct).toBeGreaterThan(0);
    expect(res.riskProfile.betaVsMsciWorld).toBeCloseTo(1, 1);
  });

  it("computes all-time FIFO realized P&L including pre-2026 sales and live daily movers", () => {
    const fifo = computeHistoricalFifoRealizedPnl([
      {
        date: "2022-01-10",
        isin: "IE00B4L5Y983",
        type: "BUY",
        quantity: 100,
        unitPriceEur: 60,
        ownershipShare: 1,
      },
      {
        date: "2024-06-01",
        isin: "IE00B4L5Y983",
        type: "BUY",
        quantity: 50,
        unitPriceEur: 90,
        ownershipShare: 1,
      },
      {
        date: "2025-04-04",
        isin: "IE00B4L5Y983",
        type: "SELL",
        quantity: 100,
        unitPriceEur: 100,
        feeEur: 3,
        ownershipShare: 1,
      },
    ]);

    // First 100 sold at 100 vs cost 60 minus 3 fee = 3997 realized
    expect(fifo.realizedPnlEur).toBe(3997);
    // Remaining 50 bought at 90 = 4500 open cost basis
    expect(fifo.openCostBasisByIsin.get("IE00B4L5Y983")).toBe(4500);

    const res = computePortfolioAnalytics({
      holdings: [
        {
          isin: "IE00B4L5Y983",
          name: "IWDA",
          ticker: "IWDA.AS",
          assetType: "ETF_ACC_NON_BE",
          currency: "EUR",
          quantity: 50,
          currentPriceEur: 98,
          costBasisEur: 4500,
          marketValueEur: 4900,
          unrealizedGainEur: 400,
        },
      ],
      realizedPnlEur: fifo.realizedPnlEur,
      netDividendsEur: 0,
      priceHistoryByIsin: {
        IE00B4L5Y983: [
          { date: "2026-12-11", closeEur: 99 },
          { date: "2026-12-14", closeEur: 100 },
        ],
      },
      benchmarkMsciWorldHistory: [],
      metadataByIsin: {},
      feeItems: [],
    });

    // Live price 98 vs previous close 100 => -2.00% and -€100
    expect(res.dailyMovers.losers).toHaveLength(1);
    expect(res.dailyMovers.losers[0]?.changePct).toBe(-2);
    expect(res.dailyMovers.losers[0]?.changeEur).toBe(-100);
    expect(res.summary.totalPnlEur).toBe(4397);
  });
});
