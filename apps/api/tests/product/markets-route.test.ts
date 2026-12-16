import { afterEach, describe, expect, it, vi } from "vitest";

const { quoteMock, chartMock } = vi.hoisted(() => ({
  quoteMock: vi.fn(),
  chartMock: vi.fn(),
}));

vi.mock("yahoo-finance2", () => ({
  default: class MockYahooFinance {
    quote = quoteMock;
    chart = chartMock;
  },
}));

import { createMarketsRouter } from "../../src/product/routes/markets";

describe("createMarketsRouter", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("serves GET /markets with mapped indices, categories, tickerStrip, and news", async () => {
    quoteMock.mockResolvedValue({
      regularMarketPrice: 4250.5,
      regularMarketChangePercent: 0.294,
      currency: "EUR",
    });
    chartMock.mockResolvedValue({
      quotes: [{ close: 4240 }, { close: 4250.5 }],
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          `<rss><channel><item><title>BEL20 stijgt</title><link>https://example.com/1</link><pubDate>Mon, 01 Jun 2026 08:00:00 GMT</pubDate></item></channel></rss>`,
          { status: 200 }
        )
      )
    );

    const app = createMarketsRouter();
    const res = await app.request("/markets");
    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      indices: Array<{
        symbol: string;
        price: number | null;
        changePct: number | null;
        sparkline: number[];
      }>;
      categories: Array<{ symbol: string; price: number | null }>;
      tickerStrip: Array<{ symbol: string; price: number | null }>;
      news: Array<{ title: string; link: string }>;
    };

    expect(body.indices.length).toBeGreaterThan(0);
    expect(body.indices[0]?.price).toBe(4250.5);
    expect(body.indices[0]?.changePct).toBe(0.29);
    expect(body.indices[0]?.sparkline).toEqual([4240, 4250.5]);
    expect(body.categories.length).toBeGreaterThan(0);
    expect(body.tickerStrip.length).toBeGreaterThan(0);
    expect(body.news[0]?.title).toBe("BEL20 stijgt");
  });
});
