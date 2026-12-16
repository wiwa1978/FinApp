import { describe, expect, it } from "vitest";
import {
  buildBenchmarkComparisonSeries,
  computePortfolioTimeSeries,
  computeTimeframePerformance,
} from "./portfolioTimeSeries";

describe("portfolioTimeSeries engine", () => {
  it("computes daily value, invested capital, and chained TWR across buys without distorting return", () => {
    const points = computePortfolioTimeSeries({
      transactions: [
        {
          date: "2026-01-02",
          isin: "IE00B4L5Y983",
          type: "BUY",
          quantity: 10,
          unitPriceEur: 100,
          ownershipShare: 1,
        },
        {
          date: "2026-02-01",
          isin: "IE00B4L5Y983",
          type: "BUY",
          quantity: 10,
          unitPriceEur: 110,
          ownershipShare: 1,
        },
      ],
      priceHistoryByIsin: {
        IE00B4L5Y983: [
          { date: "2026-01-02", closeEur: 100 },
          { date: "2026-01-15", closeEur: 105 },
          { date: "2026-02-01", closeEur: 110 },
          { date: "2026-03-01", closeEur: 121 },
        ],
      },
      currentPriceByIsin: { IE00B4L5Y983: 121 },
      timeframe: "ALL",
      asOfDate: "2026-03-01",
    });

    expect(points.length).toBe(4);
    const last = points[points.length - 1]!;
    expect(last.valueEur).toBe(2420); // 20 * 121
    expect(last.investedEur).toBe(2100); // 1000 + 1100
    expect(last.profitLossEur).toBe(320);
    // TWR: 100 -> 110 (+10%) then 110 -> 121 (+10%) => +21%
    expect(last.twrPct).toBeCloseTo(21, 1);
    expect(points[0]!.hasBuy).toBe(true);
    expect(points[2]!.hasBuy).toBe(true);
  });

  it("includes dividends in twrInclDivPct", () => {
    const points = computePortfolioTimeSeries({
      transactions: [
        {
          date: "2026-01-02",
          isin: "BE0974293251",
          type: "BUY",
          quantity: 10,
          unitPriceEur: 100,
          ownershipShare: 1,
        },
      ],
      dividends: [{ date: "2026-02-01", netEur: 50, ownershipShare: 1 }],
      priceHistoryByIsin: {
        BE0974293251: [
          { date: "2026-01-02", closeEur: 100 },
          { date: "2026-02-01", closeEur: 100 },
        ],
      },
      currentPriceByIsin: { BE0974293251: 100 },
      timeframe: "ALL",
      asOfDate: "2026-02-01",
    });

    const last = points[points.length - 1]!;
    expect(last.twrPct).toBe(0);
    expect(last.twrInclDivPct).toBe(5);
  });

  it("aligns benchmark returns normalized to 0% at window start", () => {
    const portfolioPoints = computePortfolioTimeSeries({
      transactions: [
        {
          date: "2026-01-02",
          isin: "IE00B4L5Y983",
          type: "BUY",
          quantity: 10,
          unitPriceEur: 100,
          ownershipShare: 1,
        },
      ],
      priceHistoryByIsin: {
        IE00B4L5Y983: [
          { date: "2026-01-02", closeEur: 100 },
          { date: "2026-02-01", closeEur: 112 },
        ],
      },
      currentPriceByIsin: { IE00B4L5Y983: 112 },
      timeframe: "ALL",
      asOfDate: "2026-02-01",
    });

    const bench = buildBenchmarkComparisonSeries({
      portfolioPoints,
      benchmarks: {
        msciWorld: [
          { date: "2026-01-02", closeEur: 200 },
          { date: "2026-02-01", closeEur: 210 },
        ],
      },
    });

    expect(bench).toHaveLength(2);
    expect(bench[0]!.msciWorldPct).toBe(0);
    expect(bench[1]!.msciWorldPct).toBe(5);
    expect(bench[1]!.portfolioPct).toBe(12);
  });

  it("computes timeframe-specific delta and return ratio for 1D, 1M, and ALL", () => {
    const points = [
      {
        date: "2026-11-16",
        label: "16/11",
        valueEur: 80000,
        investedEur: 68000,
        profitLossEur: 12000,
        twrPct: 0,
        twrInclDivPct: 0,
        hasBuy: false,
        hasSell: false,
      },
      {
        date: "2026-12-14",
        label: "14/12",
        valueEur: 76000,
        investedEur: 68000,
        profitLossEur: 8000,
        twrPct: -5,
        twrInclDivPct: -4.5,
        hasBuy: false,
        hasSell: false,
      },
      {
        date: "2026-12-15",
        label: "15/12",
        valueEur: 77298.37,
        investedEur: 68000,
        profitLossEur: 9298.37,
        twrPct: -3.38,
        twrInclDivPct: -2.88,
        hasBuy: false,
        hasSell: false,
      },
    ];

    const res1M = computeTimeframePerformance({
      points,
      timeframe: "1M",
      inclDividend: true,
      totalValueEur: 77298.37,
      totalReturnEur: 9298.37,
      totalReturnPercent: 0.1367,
    });
    expect(res1M.deltaEur).toBe(-2701.63);
    expect(res1M.deltaRatio).toBeCloseTo(-0.0288, 4);

    const res1D = computeTimeframePerformance({
      points,
      timeframe: "1D",
      inclDividend: false,
      totalValueEur: 77298.37,
      totalReturnEur: 9298.37,
      totalReturnPercent: 0.1367,
    });
    expect(res1D.deltaEur).toBe(1298.37);
    expect(res1D.deltaRatio).toBeCloseTo(0.9662 / 0.95 - 1, 4);

    const resAll = computeTimeframePerformance({
      points,
      timeframe: "ALL",
      inclDividend: true,
      totalValueEur: 77298.37,
      totalReturnEur: 9298.37,
      totalReturnPercent: 0.1367,
    });
    expect(resAll.deltaEur).toBe(9298.37);
    expect(resAll.deltaRatio).toBe(0.1367);
  });

  it("computes Modified Dietz MWRR separately from TWR when mid-period cashflows occur", () => {
    const series = computePortfolioTimeSeries({
      transactions: [
        {
          date: "2026-01-02",
          isin: "IE00B4L5Y983",
          type: "BUY",
          quantity: 10,
          unitPriceEur: 100,
          ownershipShare: 1,
        },
        {
          date: "2026-01-04",
          isin: "IE00B4L5Y983",
          type: "BUY",
          quantity: 90,
          unitPriceEur: 120,
          ownershipShare: 1,
        },
      ],
      dividends: [],
      priceHistoryByIsin: {
        IE00B4L5Y983: [
          { date: "2026-01-02", closeEur: 100 },
          { date: "2026-01-03", closeEur: 110 },
          { date: "2026-01-04", closeEur: 120 },
          { date: "2026-01-05", closeEur: 120 },
        ],
      },
      currentPriceByIsin: { IE00B4L5Y983: 120 },
      timeframe: "YTD",
      asOfDate: "2026-01-05",
    });

    const last = series[series.length - 1]!;
    // TWR = +20% (100 -> 120), while MWRR is lower because 90% of capital entered at 120
    expect(last.twrPct).toBeCloseTo(20, 1);
    expect(last.mwrrPct).toBeDefined();
    expect(last.mwrrPct!).toBeLessThan(last.twrPct);

    const mwrrSummary = computeTimeframePerformance({
      points: series,
      timeframe: "YTD",
      inclDividend: false,
      totalValueEur: 12000,
      totalReturnEur: 200,
      totalReturnPercent: 20,
      returnMethod: "MWRR",
    });
    expect(mwrrSummary.deltaRatio).toBeCloseTo((last.mwrrPct ?? 0) / 100, 4);
  });
});
