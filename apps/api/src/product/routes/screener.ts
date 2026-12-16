import { Hono } from "hono";
import { z } from "zod";
import type { PlatformDb } from "@platform/platform-db";
import type { AppEnv } from "../../context";
import type { ScreenerChartRange } from "@product/contracts";
import {
  addCustomEtfScreenerItem,
  addCustomScreenerStock,
  getEtfDiversityProfiles,
  getEtfScreenerData,
  getScreenerData,
  getScreenerStockChart,
  getScreenerStockDetail,
  removeCustomEtfScreenerItem,
  removeCustomScreenerStock,
  searchScreenerStocks,
} from "../services/screener";

const VALID_RANGES = new Set<ScreenerChartRange>([
  "1D",
  "1W",
  "1M",
  "3M",
  "6M",
  "YTD",
  "1YR",
  "5YR",
  "10YR",
  "ALL",
]);

const addStockSchema = z.object({
  symbol: z.string().trim().min(1).max(24),
  company: z.string().trim().max(120).optional(),
});

export function createScreenerRouter(db: PlatformDb) {
  const app = new Hono<AppEnv>();

  app.get("/screener", async (c) => {
    const userId = c.get("authUser")!.id;
    const refresh = c.req.query("refresh") === "true";
    const data = await getScreenerData(db, userId, refresh);
    return c.json(data);
  });

  app.get("/screener/search", async (c) => {
    const q = c.req.query("q") ?? "";
    const results = await searchScreenerStocks(q);
    return c.json({ results });
  });

  app.post("/screener/stocks", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const body: unknown = await c.req.json();
      const parsed = addStockSchema.safeParse(body);
      if (!parsed.success) {
        return c.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid symbol" },
          400,
        );
      }

      const item = await addCustomScreenerStock(
        db,
        userId,
        parsed.data.symbol,
        parsed.data.company,
      );
      return c.json({ item }, 201);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to add stock to screener";
      return c.json({ error: message }, 400);
    }
  });

  app.delete("/screener/stocks/:symbol", async (c) => {
    const userId = c.get("authUser")!.id;
    const symbol = decodeURIComponent(c.req.param("symbol") ?? "").trim();
    if (!symbol) {
      return c.json({ error: "Symbol is required" }, 400);
    }

    await removeCustomScreenerStock(db, userId, symbol);
    return c.json({ ok: true });
  });

  app.get("/screener/stock/:symbol", async (c) => {
    const symbol = decodeURIComponent(c.req.param("symbol") ?? "").trim();
    if (!symbol) {
      return c.json({ error: "Symbol is required" }, 400);
    }
    const detail = await getScreenerStockDetail(symbol);
    return c.json(detail);
  });

  app.get("/screener/stock/:symbol/chart", async (c) => {
    const symbol = decodeURIComponent(c.req.param("symbol") ?? "").trim();
    if (!symbol) {
      return c.json({ error: "Symbol is required" }, 400);
    }
    const rawRange = (c.req.query("range") ?? "1D").toUpperCase() as ScreenerChartRange;
    const range: ScreenerChartRange = VALID_RANGES.has(rawRange) ? rawRange : "1D";
    const chart = await getScreenerStockChart(symbol, range);
    return c.json(chart);
  });

  app.get("/etf-screener", async (c) => {
    const userId = c.get("authUser")!.id;
    const refresh = c.req.query("refresh") === "true";
    const data = await getEtfScreenerData(db, userId, refresh);
    return c.json(data);
  });

  app.post("/etf-screener/etfs", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const body: unknown = await c.req.json();
      const parsed = addStockSchema.safeParse(body);
      if (!parsed.success) {
        return c.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid symbol" },
          400,
        );
      }

      const item = await addCustomEtfScreenerItem(
        db,
        userId,
        parsed.data.symbol,
        parsed.data.company,
      );
      return c.json({ item }, 201);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to add ETF to screener";
      return c.json({ error: message }, 400);
    }
  });

  app.delete("/etf-screener/etfs/:symbol", async (c) => {
    const userId = c.get("authUser")!.id;
    const symbol = decodeURIComponent(c.req.param("symbol") ?? "").trim();
    if (!symbol) {
      return c.json({ error: "Symbol is required" }, 400);
    }

    await removeCustomEtfScreenerItem(db, userId, symbol);
    return c.json({ ok: true });
  });

  app.get("/etf-screener/diversity", async (c) => {
    const raw = c.req.query("symbols") ?? "";
    const symbols = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const data = await getEtfDiversityProfiles(symbols);
    return c.json(data);
  });

  return app;
}
