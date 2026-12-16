import { Hono } from "hono";
import { and, eq, inArray } from "drizzle-orm";
import { ZodError } from "zod";
import type { PlatformDb } from "@platform/platform-db";
import type { AppEnv } from "../../context";
import {
  createInstrumentSchema,
  instrumentMetadataPatchSchema,
  refreshMarketDataSchema,
  updateInstrumentSchema,
} from "@product/contracts";
import { accounts, instruments, transactions } from "@product/db";
import {
  getInstrumentMetadata,
  getPriceHistory,
  getPriceHistoryMap,
  upsertInstrumentMetadata,
} from "../services/historyCache";
import {
  createLiveMarketDataProvider,
  fetchInstrumentSnapshotPrice,
  getInstrumentMarketView,
  listInstrumentsWithMarketStatus,
  refreshCurrentPrices,
  syncMarketData,
} from "../services/marketData";
import { createInstrument, deleteInstrument, updateInstrument } from "../services/portfolioData";

interface NewsItem {
  title: string;
  link: string;
  pubDate: string;
  source: string;
}

async function fetchGoogleNewsRss(query: string): Promise<NewsItem[]> {
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=nl&gl=BE&ceid=BE:nl`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(4000),
      headers: { "User-Agent": "MeerwaardeBelasting-Local/1.0" },
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const items: NewsItem[] = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/g;
    let match: RegExpExecArray | null;
    while ((match = itemRegex.exec(xml)) !== null && items.length < 6) {
      const block = match[1]!;
      const title =
        /<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/.exec(block)?.[1]?.trim() ?? "";
      const link = /<link>([\s\S]*?)<\/link>/.exec(block)?.[1]?.trim() ?? "";
      const pubDate =
        /<pubDate>([\s\S]*?)<\/pubDate>/.exec(block)?.[1]?.trim() ?? "";
      const source =
        /<source[^>]*>([\s\S]*?)<\/source>/.exec(block)?.[1]?.trim() ?? "Google News";
      if (title && link) {
        items.push({ title, link, pubDate, source });
      }
    }
    return items;
  } catch {
    return [];
  }
}

export function createInstrumentsRouter(db: PlatformDb) {
  const app = new Hono<AppEnv>();

  app.get("/instruments", async (c) => {
    const userId = c.get("authUser")!.id;
    const todayIso = new Date().toISOString().slice(0, 10);
    const items = await listInstrumentsWithMarketStatus(db, userId);
    const historyByIsin = await getPriceHistoryMap(db, items.map((i) => i.isin));
    const list = items.map((inst) => {
      const hist = historyByIsin[inst.isin] ?? [];
      let previousCloseEur: number | null = null;
      if (hist.length >= 2) {
        const last = hist[hist.length - 1]!;
        const prev = hist[hist.length - 2]!;
        previousCloseEur = last.date < todayIso ? last.closeEur : prev.closeEur;
      } else if (hist.length === 1 && hist[0]!.date < todayIso) {
        previousCloseEur = hist[0]!.closeEur;
      }
      return { ...inst, previousCloseEur };
    });
    return c.json({ instruments: list });
  });

  app.post("/instruments", async (c) => {
    try {
      const body: unknown = await c.req.json();
      const parsed = createInstrumentSchema.safeParse(body);
      if (!parsed.success) {
        return c.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
          400
        );
      }

      const instrument = await createInstrument(db, parsed.data);
      return c.json({ instrument }, 201);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to create Instrument";
      return c.json({ error: message }, 400);
    }
  });

  app.patch("/instruments/:isin", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const isin = c.req.param("isin");
      const decodedIsin = decodeURIComponent(isin).trim();
      if (!decodedIsin) {
        return c.json({ error: "ISIN is required" }, 400);
      }

      const body: unknown = await c.req.json();
      const parsed = updateInstrumentSchema.safeParse(body);
      if (!parsed.success) {
        return c.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
          400
        );
      }

      const updated = await updateInstrument(db, decodedIsin, parsed.data);

      const shouldAutoFetchSnapshot =
        (parsed.data.ticker !== undefined ||
          parsed.data.snapshotPrice2025Eur === null) &&
        (parsed.data.snapshotPrice2025Eur === undefined ||
          parsed.data.snapshotPrice2025Eur === null);

      if (shouldAutoFetchSnapshot) {
        const currentView = await getInstrumentMarketView(db, updated.isin, userId);
        if (
          currentView &&
          currentView.hasPre2026Holding &&
          !currentView.snapshotPriceManual &&
          currentView.snapshotPrice2025Eur === null
        ) {
          try {
            const provider = createLiveMarketDataProvider();
            await fetchInstrumentSnapshotPrice(db, provider, updated.isin);
          } catch {
            // Keep save successful even if market data lookup fails
          }
        }
      }

      const instrument = (await getInstrumentMarketView(db, updated.isin, userId)) ?? updated;
      return c.json({ instrument });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to update Instrument";
      const status = message.toLowerCase().includes("not found") ? 404 : 400;
      return c.json({ error: message }, status);
    }
  });

  app.delete("/instruments/:isin", async (c) => {
    try {
      const isin = c.req.param("isin");
      const decodedIsin = decodeURIComponent(isin).trim();
      await deleteInstrument(db, decodedIsin);
      return c.json({ ok: true });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to delete Instrument";
      const status = message.toLowerCase().includes("not found") ? 404 : 400;
      return c.json({ error: message }, status);
    }
  });

  app.get("/instruments/:isin/detail", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const isin = decodeURIComponent(c.req.param("isin")).trim();
      const [inst] = await db
        .select()
        .from(instruments)
        .where(eq(instruments.isin, isin))
        .limit(1);

      if (!inst) {
        return c.json({ error: "Instrument not found" }, 404);
      }

      const history = await getPriceHistory(db, isin);
      const metadata = await getInstrumentMetadata(db, isin);
      const userAccounts = await db
        .select({ id: accounts.id })
        .from(accounts)
        .where(eq(accounts.userId, userId));
      const accountIds = userAccounts.map((a) => a.id);
      const txs = accountIds.length > 0
        ? (await db
            .select()
            .from(transactions)
            .where(and(eq(transactions.isin, isin), inArray(transactions.accountId, accountIds))))
            .sort((a, b) => b.date.localeCompare(a.date))
        : [];

      const news = await fetchGoogleNewsRss(inst.name);

      return c.json({
        instrument: inst,
        metadata,
        history,
        transactions: txs,
        news,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to load instrument detail";
      return c.json({ error: message }, 500);
    }
  });

  app.patch("/instruments/:isin/detail", async (c) => {
    try {
      const isin = decodeURIComponent(c.req.param("isin")).trim();
      const body: unknown = await c.req.json();
      const parsed = instrumentMetadataPatchSchema.parse(body);
      const metadata = await upsertInstrumentMetadata(db, {
        isin,
        ...parsed,
        manualOverride: true,
      });
      return c.json({ metadata });
    } catch (error) {
      if (error instanceof ZodError) {
        return c.json(
          { error: "Invalid metadata override", details: error.flatten() },
          400
        );
      }
      const message =
        error instanceof Error ? error.message : "Failed to save metadata override";
      return c.json({ error: message }, 500);
    }
  });

  app.post("/market-data/refresh", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      let options: { isins?: string[]; forceOverwriteManual?: boolean } = {};
      const rawText = await c.req.text();
      if (rawText.trim() !== "") {
        const body: unknown = JSON.parse(rawText);
        const parsed = refreshMarketDataSchema.safeParse(body);
        if (!parsed.success) {
          return c.json(
            { error: parsed.error.issues[0]?.message ?? "Invalid refresh payload" },
            400
          );
        }
        options = parsed.data ?? {};
      }

      const provider = createLiveMarketDataProvider();
      const result = await refreshCurrentPrices(db, provider, options);
      const list = await listInstrumentsWithMarketStatus(db, userId);
      return c.json({ result, instruments: list });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to refresh market prices";
      return c.json({ error: message }, 500);
    }
  });

  app.post("/market-data/sync", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const provider = createLiveMarketDataProvider();
      const summary = await syncMarketData(db, provider, { userId });
      const list = await listInstrumentsWithMarketStatus(db, userId);
      return c.json({ summary, instruments: list });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Market data sync failed";
      return c.json({ error: message }, 500);
    }
  });

  return app;
}
