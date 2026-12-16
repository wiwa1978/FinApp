import { describe, expect, it } from "vitest";
import {
  isIsinPrefixedAliasTicker,
  rankTickerCandidates,
  selectPreferredTicker,
} from "../../src/product/services/marketData/tickerResolution";

describe("marketData tickerResolution", () => {
  it("filters empty symbols and prefers Belgian/European EUR listings over US or ISIN-alias tickers", () => {
    const ranked = rankTickerCandidates([
      {
        symbol: "",
        exchange: "NMS",
        quoteType: "EQUITY",
        currency: "USD",
        score: 999,
      },
      {
        symbol: "IE00BMC38736.SG",
        exchange: "STU",
        quoteType: "ETF",
        currency: "EUR",
        score: 500,
      },
      {
        symbol: "IWDA.L",
        exchange: "LSE",
        quoteType: "ETF",
        currency: "USD",
        score: 300,
      },
      {
        symbol: "IWDA.AS",
        exchange: "AMS",
        quoteType: "ETF",
        currency: "EUR",
        score: 100,
      },
      {
        symbol: "IWDA.BR",
        exchange: "BRU",
        quoteType: "ETF",
        currency: "EUR",
        score: 50,
      },
    ]);

    expect(ranked.map((c) => c.symbol)).toEqual([
      "IWDA.BR",
      "IWDA.AS",
      "IWDA.L",
      "IE00BMC38736.SG",
    ]);
    expect(selectPreferredTicker(ranked)?.symbol).toBe("IWDA.BR");
  });

  it("returns null when no valid candidates exist", () => {
    expect(
      selectPreferredTicker([
        { symbol: "   ", exchange: "AMS" },
      ])
    ).toBeNull();
  });

  it("detects ISIN-prefixed regional alias tickers", () => {
    expect(isIsinPrefixedAliasTicker("IE00BMC38736.SG")).toBe(true);
    expect(isIsinPrefixedAliasTicker("US19260Q1076.DE")).toBe(true);
    expect(isIsinPrefixedAliasTicker("IWDA.AS")).toBe(false);
    expect(isIsinPrefixedAliasTicker(null)).toBe(false);
  });
});
