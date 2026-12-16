import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import YahooFinance from "yahoo-finance2";
import type { PlatformDb } from "@platform/platform-db";
import { appPreferences } from "@product/db";
import type {
  ScreenerGroup,
  ScreenerResponse,
  ScreenerSearchResult,
  ScreenerStockItem,
} from "@product/contracts";

const CUSTOM_SCREENER_KEY = "stock_screener_custom";
const SYMBOL_CACHE_TTL_MS = 5 * 60 * 1000;
const FETCH_CONCURRENCY = 8;

interface CuratedStock {
  symbol: string;
  company: string;
  group: Exclude<ScreenerGroup, "CUSTOM">;
}

interface CustomStockEntry {
  symbol: string;
  company?: string;
}

interface SymbolMarketSnapshot {
  company: string | null;
  currency: string;
  oneYearHigh: number | null;
  allTimeHigh: number | null;
  closePrice: number | null;
  closeDate: string | null;
}

export const CURATED_SCREENER_STOCKS: readonly CuratedStock[] = [
  // BEL20 constituents
  { symbol: "ABI.BR", company: "AB InBev", group: "BEL20" },
  { symbol: "ACKB.BR", company: "Ackermans & van Haaren", group: "BEL20" },
  { symbol: "AED.BR", company: "Aedifica", group: "BEL20" },
  { symbol: "AGS.BR", company: "Ageas", group: "BEL20" },
  { symbol: "ARGX.BR", company: "argenx", group: "BEL20" },
  { symbol: "AZE.BR", company: "Azelis", group: "BEL20" },
  { symbol: "COFB.BR", company: "Cofinimmo", group: "BEL20" },
  { symbol: "DIE.BR", company: "D'Ieteren Group", group: "BEL20" },
  { symbol: "ELI.BR", company: "Elia Group", group: "BEL20" },
  { symbol: "GBLB.BR", company: "GBL", group: "BEL20" },
  { symbol: "KBC.BR", company: "KBC Group", group: "BEL20" },
  { symbol: "LOTB.BR", company: "Lotus Bakeries", group: "BEL20" },
  { symbol: "MELE.BR", company: "Melexis", group: "BEL20" },
  { symbol: "MONT.BR", company: "Montea", group: "BEL20" },
  { symbol: "PROX.BR", company: "Proximus", group: "BEL20" },
  { symbol: "SOF.BR", company: "Sofina", group: "BEL20" },
  { symbol: "SOLB.BR", company: "Solvay", group: "BEL20" },
  { symbol: "SYENS.BR", company: "Syensqo", group: "BEL20" },
  { symbol: "UCB.BR", company: "UCB", group: "BEL20" },
  { symbol: "UMI.BR", company: "Umicore", group: "BEL20" },
  { symbol: "WDP.BR", company: "WDP", group: "BEL20" },

  // Well-known global stocks
  { symbol: "AAPL", company: "Apple", group: "GLOBAL" },
  { symbol: "MSFT", company: "Microsoft", group: "GLOBAL" },
  { symbol: "NVDA", company: "NVIDIA", group: "GLOBAL" },
  { symbol: "AMZN", company: "Amazon", group: "GLOBAL" },
  { symbol: "GOOGL", company: "Alphabet", group: "GLOBAL" },
  { symbol: "META", company: "Meta Platforms", group: "GLOBAL" },
  { symbol: "TSLA", company: "Tesla", group: "GLOBAL" },
  { symbol: "AVGO", company: "Broadcom", group: "GLOBAL" },
  { symbol: "AMD", company: "AMD", group: "GLOBAL" },
  { symbol: "MU", company: "Micron", group: "GLOBAL" },
  { symbol: "CRDO", company: "Credo", group: "GLOBAL" },
  { symbol: "CRWV", company: "CoreWeave", group: "GLOBAL" },
  { symbol: "SNDK", company: "Sandisk", group: "GLOBAL" },
  { symbol: "ASML.AS", company: "ASML", group: "GLOBAL" },
  { symbol: "MC.PA", company: "LVMH", group: "GLOBAL" },
  { symbol: "SAP.DE", company: "SAP", group: "GLOBAL" },
  { symbol: "NOVO-B.CO", company: "Novo Nordisk", group: "GLOBAL" },
];

const symbolCache = new Map<string, { expiresAt: number; data: SymbolMarketSnapshot }>();

function createYahooClient() {
  return new YahooFinance({
    suppressNotices: ["yahooSurvey", "ripHistorical"],
  });
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function computeBelowPct(high: number | null, close: number | null): number | null {
  if (high === null || close === null || high <= 0) return null;
  const pct = ((high - close) / high) * 100;
  return Math.round(Math.max(0, pct) * 10) / 10;
}

function normalizeDate(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === "string" || typeof value === "number") {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  return null;
}

async function fetchSymbolSnapshot(
  yf: InstanceType<typeof YahooFinance>,
  symbol: string,
  forceRefresh = false,
): Promise<SymbolMarketSnapshot> {
  const key = symbol.toUpperCase();
  const cached = symbolCache.get(key);
  if (!forceRefresh && cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  try {
    const [quote, chart] = await Promise.all([
      yf.quote(key),
      yf.chart(key, { period1: "1970-01-01", interval: "1mo" }).catch(() => null),
    ]);

    const closePrice =
      typeof quote?.regularMarketPrice === "number" && Number.isFinite(quote.regularMarketPrice)
        ? round2(quote.regularMarketPrice)
        : typeof quote?.regularMarketPreviousClose === "number" &&
            Number.isFinite(quote.regularMarketPreviousClose)
          ? round2(quote.regularMarketPreviousClose)
          : null;

    const oneYearHigh =
      typeof quote?.fiftyTwoWeekHigh === "number" && Number.isFinite(quote.fiftyTwoWeekHigh)
        ? round2(quote.fiftyTwoWeekHigh)
        : null;

    const historicalHighs = (chart?.quotes ?? [])
      .map((pt) => pt.high)
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0);

    const candidateHighs = [
      ...historicalHighs,
      ...(oneYearHigh !== null ? [oneYearHigh] : []),
      ...(closePrice !== null ? [closePrice] : []),
    ];

    const allTimeHigh =
      candidateHighs.length > 0 ? round2(Math.max(...candidateHighs)) : null;

    const snapshot: SymbolMarketSnapshot = {
      company: quote?.shortName ?? quote?.longName ?? null,
      currency: quote?.currency ?? "USD",
      oneYearHigh,
      allTimeHigh,
      closePrice,
      closeDate: normalizeDate(quote?.regularMarketTime),
    };

    symbolCache.set(key, {
      expiresAt: Date.now() + SYMBOL_CACHE_TTL_MS,
      data: snapshot,
    });

    return snapshot;
  } catch {
    return {
      company: null,
      currency: "USD",
      oneYearHigh: null,
      allTimeHigh: null,
      closePrice: null,
      closeDate: null,
    };
  }
}

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (nextIndex < items.length) {
      const idx = nextIndex++;
      results[idx] = await worker(items[idx]!);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => runWorker());
  await Promise.all(workers);
  return results;
}

export async function getCustomScreenerStocks(
  db: PlatformDb,
  userId: string,
): Promise<CustomStockEntry[]> {
  const [row] = await db
    .select()
    .from(appPreferences)
    .where(and(eq(appPreferences.userId, userId), eq(appPreferences.key, CUSTOM_SCREENER_KEY)))
    .limit(1);

  if (!row) return [];

  try {
    const parsed = JSON.parse(row.valueJson) as unknown;
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const entries: CustomStockEntry[] = [];
    for (const item of parsed) {
      if (typeof item === "string" && item.trim()) {
        const sym = item.trim().toUpperCase();
        if (!seen.has(sym)) {
          seen.add(sym);
          entries.push({ symbol: sym });
        }
      } else if (item && typeof item === "object" && "symbol" in item) {
        const rawSym = (item as { symbol?: unknown }).symbol;
        const rawComp = (item as { company?: unknown }).company;
        if (typeof rawSym === "string" && rawSym.trim()) {
          const sym = rawSym.trim().toUpperCase();
          if (!seen.has(sym)) {
            seen.add(sym);
            entries.push({
              symbol: sym,
              company: typeof rawComp === "string" && rawComp.trim() ? rawComp.trim() : undefined,
            });
          }
        }
      }
    }
    return entries;
  } catch {
    return [];
  }
}

async function saveCustomScreenerStocks(
  db: PlatformDb,
  userId: string,
  entries: CustomStockEntry[],
): Promise<void> {
  const now = new Date().toISOString();
  const valueJson = JSON.stringify(entries);

  const [existing] = await db
    .select()
    .from(appPreferences)
    .where(and(eq(appPreferences.userId, userId), eq(appPreferences.key, CUSTOM_SCREENER_KEY)))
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
      key: CUSTOM_SCREENER_KEY,
      valueJson,
      updatedAt: now,
    });
  }
}

function buildScreenerItem(
  symbol: string,
  fallbackCompany: string,
  group: ScreenerGroup,
  isCustom: boolean,
  snap: SymbolMarketSnapshot,
): ScreenerStockItem {
  return {
    symbol,
    company: fallbackCompany || snap.company || symbol,
    group,
    currency: snap.currency,
    oneYearHigh: snap.oneYearHigh,
    allTimeHigh: snap.allTimeHigh,
    closePrice: snap.closePrice,
    closeDate: snap.closeDate,
    belowOneYearHighPct: computeBelowPct(snap.oneYearHigh, snap.closePrice),
    belowAllTimeHighPct: computeBelowPct(snap.allTimeHigh, snap.closePrice),
    isCustom,
  };
}

export async function getScreenerData(
  db: PlatformDb,
  userId: string,
  forceRefresh = false,
): Promise<ScreenerResponse> {
  const customEntries = await getCustomScreenerStocks(db, userId);
  const curatedSet = new Set(CURATED_SCREENER_STOCKS.map((s) => s.symbol.toUpperCase()));

  const combined: Array<{
    symbol: string;
    company: string;
    group: ScreenerGroup;
    isCustom: boolean;
  }> = [
    ...CURATED_SCREENER_STOCKS.map((s) => ({
      symbol: s.symbol,
      company: s.company,
      group: s.group,
      isCustom: false,
    })),
    ...customEntries
      .filter((c) => !curatedSet.has(c.symbol.toUpperCase()))
      .map((c) => ({
        symbol: c.symbol.toUpperCase(),
        company: c.company ?? "",
        group: "CUSTOM" as const,
        isCustom: true,
      })),
  ];

  const yf = createYahooClient();
  const items = await mapWithConcurrency(combined, FETCH_CONCURRENCY, async (entry) => {
    const snap = await fetchSymbolSnapshot(yf, entry.symbol, forceRefresh);
    return buildScreenerItem(
      entry.symbol,
      entry.company,
      entry.group,
      entry.isCustom,
      snap,
    );
  });

  return {
    items,
    updatedAt: new Date().toISOString(),
  };
}

export async function addCustomScreenerStock(
  db: PlatformDb,
  userId: string,
  rawSymbol: string,
  rawCompany?: string,
): Promise<ScreenerStockItem> {
  const symbol = rawSymbol.trim().toUpperCase();
  if (!symbol) {
    throw new Error("Ticker symbol is required");
  }

  const existingCurated = CURATED_SCREENER_STOCKS.find(
    (s) => s.symbol.toUpperCase() === symbol,
  );
  const yf = createYahooClient();
  const snap = await fetchSymbolSnapshot(yf, symbol, true);

  if (snap.closePrice === null && snap.oneYearHigh === null && !snap.company) {
    throw new Error(`Could not find market data for ticker "${symbol}"`);
  }

  if (existingCurated) {
    return buildScreenerItem(
      existingCurated.symbol,
      existingCurated.company,
      existingCurated.group,
      false,
      snap,
    );
  }

  const company = rawCompany?.trim() || snap.company || symbol;
  const current = await getCustomScreenerStocks(db, userId);
  if (!current.some((c) => c.symbol.toUpperCase() === symbol)) {
    await saveCustomScreenerStocks(db, userId, [...current, { symbol, company }]);
  }

  return buildScreenerItem(symbol, company, "CUSTOM", true, snap);
}

export async function removeCustomScreenerStock(
  db: PlatformDb,
  userId: string,
  rawSymbol: string,
): Promise<void> {
  const symbol = rawSymbol.trim().toUpperCase();
  const current = await getCustomScreenerStocks(db, userId);
  const next = current.filter((c) => c.symbol.toUpperCase() !== symbol);
  if (next.length !== current.length) {
    await saveCustomScreenerStocks(db, userId, next);
  }
}

export async function searchScreenerStocks(query: string): Promise<ScreenerSearchResult[]> {
  const q = query.trim();
  if (q.length < 1) return [];

  const yf = createYahooClient();
  const result = await yf.search(q).catch(() => null);
  const quotes = result?.quotes ?? [];

  return quotes
    .filter((item): item is typeof item & { symbol: string } => {
      if (!("symbol" in item) || typeof item.symbol !== "string") return false;
      const qt = "quoteType" in item ? String(item.quoteType ?? "") : "";
      return qt === "EQUITY" || qt === "ETF" || qt === "";
    })
    .slice(0, 8)
    .map((item) => ({
      symbol: item.symbol,
      company:
        ("shortname" in item && typeof item.shortname === "string" && item.shortname) ||
        ("longname" in item && typeof item.longname === "string" && item.longname) ||
        item.symbol,
      exchange: "exchange" in item && typeof item.exchange === "string" ? item.exchange : "",
      quoteType: "quoteType" in item && typeof item.quoteType === "string" ? item.quoteType : "EQUITY",
    }));
}
