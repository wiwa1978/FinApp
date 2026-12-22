import { describe, expect, it, vi } from "vitest";
import type { PlatformDb } from "@platform/platform-db";
import { createAdminInsightsRouter } from "../../src/product/routes/adminInsights";

describe("admin product insights route", () => {
  it("returns aggregated portfolio, instrument, watchlist, and banking counts", async () => {
    const queryResults = [
      [{ totalPortfolios: 12, usersWithPortfolios: 5 }],
      [{ totalTaxpayers: 6 }],
      [{ totalInstruments: 42 }],
      [{ watchlistItemsCount: 19, watchedUniqueIsins: 11 }],
      [{ totalTransactions: 84, tradedUniqueIsins: 23 }],
      [{ totalDividends: 15 }],
      [{ totalScenarios: 4 }],
      [{ totalOtherWealth: 7 }],
      [{ totalBankConnections: 3 }],
      [{ totalBankAccounts: 5 }],
      [{ totalBankTransactions: 120 }],
      [{ broker: "BOLERO", count: 7 }, { broker: "DEGIRO", count: 5 }],
      [{ taxRegime: "CAPITAL_GAINS", count: 12 }],
      [{ assetType: "STOCK", count: 30 }, { assetType: "ETF", count: 12 }],
      [{ status: "ACTIVE", count: 2 }, { status: "EXPIRED", count: 1 }],
      [{ isin: "IE00B4L5Y983", ticker: "IWDA", name: "iShares Core MSCI World", watchersCount: 4 }],
      [{
        isin: "US0378331005",
        ticker: "AAPL",
        name: "Apple Inc.",
        assetType: "STOCK",
        transactionsCount: 20,
        accountsCount: 4,
      }],
    ];

    let callIndex = 0;
    const makeChain = () => {
      const result = queryResults[callIndex++] ?? [];
      const chain: Record<string, unknown> = {
        from: () => chain,
        innerJoin: () => chain,
        groupBy: () => chain,
        orderBy: () => chain,
        limit: () => chain,
        then: (resolve: (val: unknown) => unknown) => Promise.resolve(resolve(result)),
      };
      return chain;
    };

    const mockDb = {
      select: vi.fn(() => makeChain()),
    } as unknown as PlatformDb;

    const router = createAdminInsightsRouter(mockDb);
    const res = await router.request("/insights");

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.overview).toEqual({
      totalPortfolios: 12,
      usersWithPortfolios: 5,
      totalTaxpayers: 6,
      totalInstruments: 42,
      watchedUniqueIsins: 11,
      watchlistItemsCount: 19,
      tradedUniqueIsins: 23,
      totalTransactions: 84,
      totalDividends: 15,
      totalScenarios: 4,
      totalOtherWealth: 7,
      totalBankConnections: 3,
      totalBankAccounts: 5,
      totalBankTransactions: 120,
    });
    expect(body.portfoliosByBroker).toEqual([
      { broker: "BOLERO", count: 7 },
      { broker: "DEGIRO", count: 5 },
    ]);
    expect(body.topWatchedInstruments[0].ticker).toBe("IWDA");
    expect(body.topTradedInstruments[0].transactionsCount).toBe(20);
  });
});
