import crypto from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import YahooFinance from "yahoo-finance2";
import { z } from "zod";
import type { PlatformDb } from "@platform/platform-db";
import {
  accounts,
  appPreferences,
  instrumentMetadataCache,
  instruments,
  priceHistoryCache,
  transactions,
  watchlistItems,
} from "@product/db";
import { createLiveMarketDataProvider } from "./marketData/liveProvider";
import { resolveFxRateToEur } from "./marketData/marketDataService";

export const createWatchlistSchema = z.object({
  isin: z.string().trim().min(1),
  ticker: z.string().trim().nullable().optional(),
  name: z.string().trim().min(1),
  addedPriceEur: z.number().positive().nullable().optional(),
});

export interface WatchlistItemRecord {
  id: string;
  isin: string;
  ticker: string | null;
  name: string;
  addedAt: string;
  addedPriceEur: number | null;
}

export interface WatchlistLiveQuote {
  priceEur: number;
  dailyChangePct: number | null;
  exchange: string | null;
  currency: string;
}

export interface WatchlistItemView extends WatchlistItemRecord {
  exchange: string | null;
  isOwned: boolean;
  currentPriceEur: number | null;
  dailyChangePct: number | null;
  sinceAddedPct: number | null;
  currency: string | null;
}

export type WatchlistQuoteFetcher = (params: {
  isin: string;
  ticker: string | null;
}) => Promise<WatchlistLiveQuote | null>;

const EXCHANGE_CODE_MAP: Record<string, string> = {
  AMS: "Euronext Amsterdam",
  AMSTERDAM: "Euronext Amsterdam",
  BRU: "Euronext Brussels",
  BRUSSELS: "Euronext Brussels",
  PAR: "Euronext Paris",
  PARIS: "Euronext Paris",
  GER: "Xetra",
  XETRA: "Xetra",
  FRA: "Frankfurt",
  LSE: "London Stock Exchange",
  LON: "London Stock Exchange",
  MIL: "Borsa Italiana",
  EBS: "SIX Swiss Exchange",
  SWX: "SIX Swiss Exchange",
  NMS: "NASDAQ",
  NGM: "NASDAQ",
  NCM: "NASDAQ",
  NASDAQGS: "NASDAQ",
  NASDAQGM: "NASDAQ",
  NASDAQCM: "NASDAQ",
  NYQ: "NYSE",
  NYSE: "NYSE",
  PCX: "NYSE Arca",
  ASE: "NYSE American",
};

export function normalizeExchangeName(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const upper = trimmed.toUpperCase();
  if (EXCHANGE_CODE_MAP[upper]) return EXCHANGE_CODE_MAP[upper]!;
  if (upper.includes("AMSTERDAM")) return "Euronext Amsterdam";
  if (upper.includes("BRUSSELS") || upper.includes("BRUSSEL")) return "Euronext Brussels";
  if (upper.includes("PARIS")) return "Euronext Paris";
  if (upper.includes("XETRA")) return "Xetra";
  if (upper.includes("NASDAQ")) return "NASDAQ";
  if (upper.includes("NYSE")) return "NYSE";
  return trimmed;
}

export function inferExchangeFromTicker(ticker: string | null | undefined): string | null {
  if (!ticker) return null;
  const upper = ticker.trim().toUpperCase();
  if (upper.endsWith(".AS")) return "Euronext Amsterdam";
  if (upper.endsWith(".BR")) return "Euronext Brussels";
  if (upper.endsWith(".DE")) return "Xetra";
  if (upper.endsWith(".PA")) return "Euronext Paris";
  if (upper.endsWith(".L")) return "London Stock Exchange";
  if (upper.endsWith(".MI")) return "Borsa Italiana";
  if (upper.endsWith(".SW")) return "SIX Swiss Exchange";
  if (upper.endsWith(".F")) return "Frankfurt";
  if (upper.endsWith(".TO")) return "Toronto Stock Exchange";
  if (/^[A-Z]{1,5}$/.test(upper)) return "NASDAQ / NYSE";
  return null;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export async function getOwnedIsinSet(db: PlatformDb, userId: string): Promise<Set<string>> {
  const userAccounts = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(eq(accounts.userId, userId));
  const accountIds = userAccounts.map((a) => a.id);
  if (accountIds.length === 0) return new Set();

  const rows = await db
    .select()
    .from(transactions)
    .where(inArray(transactions.accountId, accountIds));
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  const qtyByIsin = new Map<string, number>();

  for (const tx of sorted) {
    const isin = tx.isin.toUpperCase();
    const prev = qtyByIsin.get(isin) ?? 0;
    if (tx.type === "BUY" || tx.type === "TRANSFER_IN") {
      qtyByIsin.set(isin, prev + tx.quantity);
    } else if (tx.type === "SELL" || tx.type === "TRANSFER_OUT") {
      qtyByIsin.set(isin, Math.max(0, prev - tx.quantity));
    } else if (tx.type === "SPLIT" && tx.splitRatio && tx.splitRatio > 0) {
      qtyByIsin.set(isin, prev * tx.splitRatio);
    }
  }

  const owned = new Set<string>();
  for (const [isin, qty] of qtyByIsin) {
    if (qty > 1e-9) {
      owned.add(isin);
    }
  }
  return owned;
}

export function createYahooWatchlistQuoteFetcher(db: PlatformDb): WatchlistQuoteFetcher {
  const yf = new YahooFinance({
    suppressNotices: ["yahooSurvey", "ripHistorical"],
  });
  const provider = createLiveMarketDataProvider();
  const todayIso = new Date().toISOString().slice(0, 10);

  return async ({ isin, ticker }): Promise<WatchlistLiveQuote | null> => {
    try {
      let resolvedTicker = ticker?.trim() || null;
      if (!resolvedTicker) {
        const search = await yf.search(isin, { quotesCount: 5, newsCount: 0 });
        const first = search.quotes.find(
          (q) => q.isYahooFinance && typeof q.symbol === "string"
        );
        resolvedTicker = first && "symbol" in first ? String(first.symbol) : null;
      }
      if (!resolvedTicker) return null;

      const quote = await yf.quote(resolvedTicker);
      if (!quote) return null;

      let rawPrice = quote.regularMarketPrice;
      if (typeof rawPrice !== "number" || !Number.isFinite(rawPrice) || rawPrice <= 0) {
        return null;
      }

      let currency = (quote.currency ?? "EUR").trim();
      if (currency === "GBp" || currency === "GBX") {
        rawPrice = rawPrice / 100;
        currency = "GBP";
      } else {
        currency = currency.toUpperCase();
      }

      let priceEur = rawPrice;
      if (currency !== "EUR") {
        const fxRate = await resolveFxRateToEur(db, provider, todayIso, currency);
        if (fxRate && fxRate > 0) {
          priceEur = rawPrice * fxRate;
        }
      }

      const dailyChangePct =
        typeof quote.regularMarketChangePercent === "number" &&
        Number.isFinite(quote.regularMarketChangePercent)
          ? round2(quote.regularMarketChangePercent)
          : null;

      const rawExchange =
        ("fullExchangeName" in quote && typeof quote.fullExchangeName === "string"
          ? quote.fullExchangeName
          : null) ??
        (typeof quote.exchange === "string" ? quote.exchange : null);

      return {
        priceEur: round2(priceEur),
        dailyChangePct,
        exchange:
          normalizeExchangeName(rawExchange) ??
          inferExchangeFromTicker(resolvedTicker),
        currency,
      };
    } catch {
      return null;
    }
  };
}

export async function listWatchlist(db: PlatformDb, userId: string): Promise<WatchlistItemRecord[]> {
  const rows = await db
    .select()
    .from(watchlistItems)
    .where(eq(watchlistItems.userId, userId));
  return rows.sort((a, b) => b.addedAt.localeCompare(a.addedAt));
}

export async function enrichWatchlistItems(
  db: PlatformDb,
  userId: string,
  options: {
    quoteFetcher?: WatchlistQuoteFetcher;
  } = {}
): Promise<WatchlistItemView[]> {
  const items = await listWatchlist(db, userId);
  if (items.length === 0) return [];

  const ownedIsins = await getOwnedIsinSet(db, userId);
  const instrumentRows = await db.select().from(instruments);
  const instrumentByIsin = new Map(
    instrumentRows.map((row) => [row.isin.toUpperCase(), row])
  );

  const metadataRows = await db.select().from(instrumentMetadataCache);
  const metadataByIsin = new Map(
    metadataRows.map((row) => [row.isin.toUpperCase(), row])
  );

  const historyRows = await db.select().from(priceHistoryCache);
  const historyByIsin = new Map<string, Array<{ date: string; closeEur: number }>>();
  for (const row of historyRows) {
    const key = row.isin.toUpperCase();
    const list = historyByIsin.get(key) ?? [];
    list.push({ date: row.date, closeEur: row.closeEur });
    historyByIsin.set(key, list);
  }
  for (const list of historyByIsin.values()) {
    list.sort((a, b) => a.date.localeCompare(b.date));
  }

  const fetcher = options.quoteFetcher ?? createYahooWatchlistQuoteFetcher(db);

  return Promise.all(
    items.map(async (item): Promise<WatchlistItemView> => {
      const isinKey = item.isin.toUpperCase();
      const inst = instrumentByIsin.get(isinKey);
      const meta = metadataByIsin.get(isinKey);
      const history = historyByIsin.get(isinKey) ?? [];
      const effectiveTicker = item.ticker ?? inst?.ticker ?? null;

      const live = await fetcher({ isin: isinKey, ticker: effectiveTicker });

      const latestHistoryClose =
        history.length > 0 ? history[history.length - 1]!.closeEur : null;
      const currentPriceEur =
        live?.priceEur ??
        (inst?.currentPriceEur != null && inst.currentPriceEur > 0
          ? round2(inst.currentPriceEur)
          : null) ??
        (latestHistoryClose != null ? round2(latestHistoryClose) : null);

      let dailyChangePct = live?.dailyChangePct ?? null;
      if (dailyChangePct == null && history.length >= 2) {
        const last = history[history.length - 1]!.closeEur;
        const prev = history[history.length - 2]!.closeEur;
        if (prev > 0) {
          dailyChangePct = round2(((last - prev) / prev) * 100);
        }
      }

      // Backfill addedPriceEur for legacy items added without a baseline price
      let addedPriceEur = item.addedPriceEur;
      if (addedPriceEur == null && currentPriceEur != null) {
        const addedDate = item.addedAt.slice(0, 10);
        let historicalBaseline: number | null = null;
        for (const point of history) {
          if (point.date <= addedDate) {
            historicalBaseline = point.closeEur;
          } else {
            break;
          }
        }
        addedPriceEur = round2(historicalBaseline ?? currentPriceEur);
        await db.update(watchlistItems)
          .set({ addedPriceEur })
          .where(and(eq(watchlistItems.id, item.id), eq(watchlistItems.userId, userId)));
      }

      const sinceAddedPct =
        currentPriceEur != null && addedPriceEur != null && addedPriceEur > 0
          ? round2(((currentPriceEur - addedPriceEur) / addedPriceEur) * 100)
          : null;

      const exchange =
        normalizeExchangeName(meta?.exchange) ??
        live?.exchange ??
        inferExchangeFromTicker(effectiveTicker);

      return {
        ...item,
        ticker: effectiveTicker,
        addedPriceEur,
        exchange,
        isOwned: ownedIsins.has(isinKey),
        currentPriceEur,
        dailyChangePct,
        sinceAddedPct,
        currency: live?.currency ?? inst?.currency ?? "EUR",
      };
    })
  );
}

export async function addWatchlistItem(
  db: PlatformDb,
  userId: string,
  input: z.infer<typeof createWatchlistSchema>
): Promise<WatchlistItemRecord> {
  const parsed = createWatchlistSchema.parse(input);
  const [existing] = await db
    .select()
    .from(watchlistItems)
    .where(and(eq(watchlistItems.userId, userId), eq(watchlistItems.isin, parsed.isin.toUpperCase())))
    .limit(1);
  if (existing) return existing;

  const record = {
    id: crypto.randomUUID(),
    userId,
    isin: parsed.isin.toUpperCase(),
    ticker: parsed.ticker ?? null,
    name: parsed.name,
    addedAt: new Date().toISOString(),
    addedPriceEur: parsed.addedPriceEur ?? null,
  };
  await db.insert(watchlistItems).values(record);
  return record;
}

export async function addWatchlistItemWithQuote(
  db: PlatformDb,
  userId: string,
  input: z.infer<typeof createWatchlistSchema>,
  options: { quoteFetcher?: WatchlistQuoteFetcher } = {}
): Promise<WatchlistItemRecord> {
  const parsed = createWatchlistSchema.parse(input);
  let addedPriceEur = parsed.addedPriceEur ?? null;

  if (addedPriceEur == null) {
    const fetcher = options.quoteFetcher ?? createYahooWatchlistQuoteFetcher(db);
    const live = await fetcher({
      isin: parsed.isin.toUpperCase(),
      ticker: parsed.ticker ?? null,
    });
    if (live?.priceEur != null && live.priceEur > 0) {
      addedPriceEur = live.priceEur;
    } else {
      const [inst] = await db
        .select()
        .from(instruments)
        .where(eq(instruments.isin, parsed.isin.toUpperCase()))
        .limit(1);
      if (inst?.currentPriceEur != null && inst.currentPriceEur > 0) {
        addedPriceEur = round2(inst.currentPriceEur);
      }
    }
  }

  return addWatchlistItem(db, userId, {
    ...parsed,
    addedPriceEur,
  });
}

export async function deleteWatchlistItem(db: PlatformDb, userId: string, id: string): Promise<boolean> {
  const [existing] = await db
    .select()
    .from(watchlistItems)
    .where(and(eq(watchlistItems.id, id), eq(watchlistItems.userId, userId)))
    .limit(1);
  if (!existing) return false;
  await db.delete(watchlistItems).where(and(eq(watchlistItems.id, id), eq(watchlistItems.userId, userId)));
  return true;
}

const WATCHLIST_GROUPS_KEY = "watchlist_groups";

export const watchlistGroupSchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(60),
  itemIds: z.array(z.string().trim().min(1)).default([]),
});

export type WatchlistGroupRecord = z.infer<typeof watchlistGroupSchema>;

export async function getWatchlistGroups(
  db: PlatformDb,
  userId: string,
): Promise<WatchlistGroupRecord[]> {
  const [row] = await db
    .select()
    .from(appPreferences)
    .where(and(eq(appPreferences.userId, userId), eq(appPreferences.key, WATCHLIST_GROUPS_KEY)))
    .limit(1);

  if (!row) return [];
  try {
    const parsed = JSON.parse(row.valueJson) as unknown;
    const validated = z.array(watchlistGroupSchema).safeParse(parsed);
    return validated.success ? validated.data : [];
  } catch {
    return [];
  }
}

export async function saveWatchlistGroups(
  db: PlatformDb,
  userId: string,
  groups: WatchlistGroupRecord[],
): Promise<WatchlistGroupRecord[]> {
  const validated = z.array(watchlistGroupSchema).parse(groups);
  const now = new Date().toISOString();
  const valueJson = JSON.stringify(validated);

  const [existing] = await db
    .select()
    .from(appPreferences)
    .where(and(eq(appPreferences.userId, userId), eq(appPreferences.key, WATCHLIST_GROUPS_KEY)))
    .limit(1);

  if (existing) {
    await db
      .update(appPreferences)
      .set({ valueJson, updatedAt: now })
      .where(eq(appPreferences.id, existing.id));
  } else {
    await db.insert(appPreferences).values({
      id: crypto.randomUUID(),
      userId,
      key: WATCHLIST_GROUPS_KEY,
      valueJson,
      updatedAt: now,
    });
  }
  return validated;
}
