import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import YahooFinance from "yahoo-finance2";
import type { PlatformDb } from "@platform/platform-db";
import { appPreferences } from "@product/db";
import { resolveEtfIndexProfile } from "@product/core";
import type {
  EtfDiversityProfile,
  EtfDiversityResponse,
  EtfScreenerCategory,
  EtfScreenerItem,
  EtfScreenerResponse,
  EtfTopHoldingItem,
  EtfWeightBreakdownItem,
  ScreenerAnalystConsensus,
  ScreenerAnnualFinancial,
  ScreenerChartPoint,
  ScreenerChartRange,
  ScreenerChartResponse,
  ScreenerGroup,
  ScreenerInsiderTransaction,
  ScreenerOwnership,
  ScreenerResponse,
  ScreenerSearchResult,
  ScreenerSplitEvent,
  ScreenerStockDetail,
  ScreenerStockItem,
} from "@product/contracts";

const CUSTOM_SCREENER_KEY = "stock_screener_custom";
const CUSTOM_ETF_SCREENER_KEY = "etf_screener_custom";
const SYMBOL_CACHE_TTL_MS = 5 * 60 * 1000;
const FETCH_CONCURRENCY = 8;

interface CuratedStock {
  symbol: string;
  company: string;
  group: Exclude<ScreenerGroup, "CUSTOM">;
}

interface CuratedEtf {
  symbol: string;
  name: string;
  category: Exclude<EtfScreenerCategory, "CUSTOM">;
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

  // Major European blue-chips
  { symbol: "ASML.AS", company: "ASML", group: "EUROPE" },
  { symbol: "ADYEN.AS", company: "Adyen", group: "EUROPE" },
  { symbol: "INGA.AS", company: "ING Group", group: "EUROPE" },
  { symbol: "HEIA.AS", company: "Heineken", group: "EUROPE" },
  { symbol: "SHELL.AS", company: "Shell", group: "EUROPE" },
  { symbol: "MC.PA", company: "LVMH", group: "EUROPE" },
  { symbol: "OR.PA", company: "L'Oréal", group: "EUROPE" },
  { symbol: "RMS.PA", company: "Hermès", group: "EUROPE" },
  { symbol: "AIR.PA", company: "Airbus", group: "EUROPE" },
  { symbol: "SU.PA", company: "Schneider Electric", group: "EUROPE" },
  { symbol: "TTE.PA", company: "TotalEnergies", group: "EUROPE" },
  { symbol: "SAN.PA", company: "Sanofi", group: "EUROPE" },
  { symbol: "SAP.DE", company: "SAP", group: "EUROPE" },
  { symbol: "SIE.DE", company: "Siemens", group: "EUROPE" },
  { symbol: "ALV.DE", company: "Allianz", group: "EUROPE" },
  { symbol: "DTE.DE", company: "Deutsche Telekom", group: "EUROPE" },
  { symbol: "NOVO-B.CO", company: "Novo Nordisk", group: "EUROPE" },
  { symbol: "NESN.SW", company: "Nestlé", group: "EUROPE" },
  { symbol: "NOVN.SW", company: "Novartis", group: "EUROPE" },
  { symbol: "ROG.SW", company: "Roche", group: "EUROPE" },
  { symbol: "AZN.L", company: "AstraZeneca", group: "EUROPE" },
  { symbol: "IBE.MC", company: "Iberdrola", group: "EUROPE" },
  { symbol: "RACE.MI", company: "Ferrari", group: "EUROPE" },

  // Well-known global / US stocks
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
];

export const CURATED_SCREENER_ETFS: readonly CuratedEtf[] = [
  // World / All-World UCITS
  { symbol: "IWDA.AS", name: "iShares Core MSCI World (Acc)", category: "WORLD" },
  { symbol: "VWCE.DE", name: "Vanguard FTSE All-World (Acc)", category: "WORLD" },
  { symbol: "SWRD.AS", name: "SPDR MSCI World (Acc)", category: "WORLD" },
  { symbol: "IMIE.PA", name: "SPDR MSCI ACWI IMI (Acc)", category: "WORLD" },
  { symbol: "EUNL.DE", name: "iShares Core MSCI World EUR", category: "WORLD" },
  { symbol: "WSML.AS", name: "iShares MSCI World Small Cap", category: "WORLD" },

  // US Equity UCITS
  { symbol: "CSPX.AS", name: "iShares Core S&P 500 (Acc)", category: "US" },
  { symbol: "VUAA.DE", name: "Vanguard S&P 500 (Acc)", category: "US" },
  { symbol: "EQQQ.DE", name: "Invesco EQQQ Nasdaq-100", category: "US" },
  { symbol: "CNDX.AS", name: "iShares Nasdaq 100 (Acc)", category: "US" },
  { symbol: "ZPRV.DE", name: "SPDR MSCI USA Small Cap Value", category: "US" },

  // Europe & Emerging Markets UCITS
  { symbol: "IMEU.AS", name: "iShares Core MSCI Europe", category: "EUROPE" },
  { symbol: "MEUD.PA", name: "Amundi Stoxx Europe 600", category: "EUROPE" },
  { symbol: "EMIM.AS", name: "iShares Core MSCI EM IMI (Acc)", category: "EM" },
  { symbol: "IS3N.DE", name: "iShares Core MSCI EM IMI EUR", category: "EM" },

  // Thematic / Sector
  { symbol: "IUIT.L", name: "iShares S&P 500 Info Tech", category: "THEMATIC" },
  { symbol: "SMH.DE", name: "VanEck Semiconductor UCITS", category: "THEMATIC" },

  // Bonds
  { symbol: "EUNA.DE", name: "iShares Core Global Agg Bond", category: "BONDS" },
  { symbol: "IEAG.AS", name: "iShares Core Euro Govt Bond", category: "BONDS" },
  { symbol: "AGGH.L", name: "iShares Core Global Aggregate Bond EUR-H", category: "BONDS" },
  { symbol: "VHYL.AS", name: "Vanguard FTSE All-World High Div", category: "WORLD" },

  // Commodities
  { symbol: "4GLD.DE", name: "Xetra-Gold ETC", category: "COMMODITIES" },
  { symbol: "EGLN.L", name: "iShares Physical Gold ETC", category: "COMMODITIES" },
  { symbol: "SSLN.L", name: "iShares Physical Silver ETC", category: "COMMODITIES" },
  { symbol: "COMM.AS", name: "Invesco Bloomberg Commodity UCITS", category: "COMMODITIES" },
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

export async function getCustomEntries(
  db: PlatformDb,
  userId: string,
  prefKey: string,
): Promise<CustomStockEntry[]> {
  const [row] = await db
    .select()
    .from(appPreferences)
    .where(and(eq(appPreferences.userId, userId), eq(appPreferences.key, prefKey)))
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

async function saveCustomEntries(
  db: PlatformDb,
  userId: string,
  prefKey: string,
  entries: CustomStockEntry[],
): Promise<void> {
  const now = new Date().toISOString();
  const valueJson = JSON.stringify(entries);

  const [existing] = await db
    .select()
    .from(appPreferences)
    .where(and(eq(appPreferences.userId, userId), eq(appPreferences.key, prefKey)))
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
      key: prefKey,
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
  const customEntries = await getCustomEntries(db, userId, CUSTOM_SCREENER_KEY);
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
  const current = await getCustomEntries(db, userId, CUSTOM_SCREENER_KEY);
  if (!current.some((c) => c.symbol.toUpperCase() === symbol)) {
    await saveCustomEntries(db, userId, CUSTOM_SCREENER_KEY, [...current, { symbol, company }]);
  }

  return buildScreenerItem(symbol, company, "CUSTOM", true, snap);
}

export async function removeCustomScreenerStock(
  db: PlatformDb,
  userId: string,
  rawSymbol: string,
): Promise<void> {
  const symbol = rawSymbol.trim().toUpperCase();
  const current = await getCustomEntries(db, userId, CUSTOM_SCREENER_KEY);
  const next = current.filter((c) => c.symbol.toUpperCase() !== symbol);
  if (next.length !== current.length) {
    await saveCustomEntries(db, userId, CUSTOM_SCREENER_KEY, next);
  }
}

function buildEtfItem(
  symbol: string,
  fallbackName: string,
  category: EtfScreenerCategory,
  isCustom: boolean,
  snap: SymbolMarketSnapshot,
): EtfScreenerItem {
  return {
    symbol,
    name: fallbackName || snap.company || symbol,
    category,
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

export async function getEtfScreenerData(
  db: PlatformDb,
  userId: string,
  forceRefresh = false,
): Promise<EtfScreenerResponse> {
  const customEntries = await getCustomEntries(db, userId, CUSTOM_ETF_SCREENER_KEY);
  const curatedSet = new Set(CURATED_SCREENER_ETFS.map((e) => e.symbol.toUpperCase()));

  const combined: Array<{
    symbol: string;
    name: string;
    category: EtfScreenerCategory;
    isCustom: boolean;
  }> = [
    ...CURATED_SCREENER_ETFS.map((e) => ({
      symbol: e.symbol,
      name: e.name,
      category: e.category,
      isCustom: false,
    })),
    ...customEntries
      .filter((c) => !curatedSet.has(c.symbol.toUpperCase()))
      .map((c) => ({
        symbol: c.symbol.toUpperCase(),
        name: c.company ?? "",
        category: "CUSTOM" as const,
        isCustom: true,
      })),
  ];

  const yf = createYahooClient();
  const items = await mapWithConcurrency(combined, FETCH_CONCURRENCY, async (entry) => {
    const snap = await fetchSymbolSnapshot(yf, entry.symbol, forceRefresh);
    return buildEtfItem(entry.symbol, entry.name, entry.category, entry.isCustom, snap);
  });

  return {
    items,
    updatedAt: new Date().toISOString(),
  };
}

export async function addCustomEtfScreenerItem(
  db: PlatformDb,
  userId: string,
  rawSymbol: string,
  rawName?: string,
): Promise<EtfScreenerItem> {
  const symbol = rawSymbol.trim().toUpperCase();
  if (!symbol) {
    throw new Error("Ticker symbol is required");
  }

  const existingCurated = CURATED_SCREENER_ETFS.find(
    (e) => e.symbol.toUpperCase() === symbol,
  );
  const yf = createYahooClient();
  const snap = await fetchSymbolSnapshot(yf, symbol, true);

  if (snap.closePrice === null && snap.oneYearHigh === null && !snap.company) {
    throw new Error(`Could not find market data for ETF "${symbol}"`);
  }

  if (existingCurated) {
    return buildEtfItem(
      existingCurated.symbol,
      existingCurated.name,
      existingCurated.category,
      false,
      snap,
    );
  }

  const name = rawName?.trim() || snap.company || symbol;
  const current = await getCustomEntries(db, userId, CUSTOM_ETF_SCREENER_KEY);
  if (!current.some((c) => c.symbol.toUpperCase() === symbol)) {
    await saveCustomEntries(db, userId, CUSTOM_ETF_SCREENER_KEY, [
      ...current,
      { symbol, company: name },
    ]);
  }

  return buildEtfItem(symbol, name, "CUSTOM", true, snap);
}

export async function removeCustomEtfScreenerItem(
  db: PlatformDb,
  userId: string,
  rawSymbol: string,
): Promise<void> {
  const symbol = rawSymbol.trim().toUpperCase();
  const current = await getCustomEntries(db, userId, CUSTOM_ETF_SCREENER_KEY);
  const next = current.filter((c) => c.symbol.toUpperCase() !== symbol);
  if (next.length !== current.length) {
    await saveCustomEntries(db, userId, CUSTOM_ETF_SCREENER_KEY, next);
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

const detailCache = new Map<string, { expiresAt: number; data: ScreenerStockDetail }>();
const chartCache = new Map<string, { expiresAt: number; data: ScreenerChartResponse }>();

function finiteOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function getRangeConfig(range: ScreenerChartRange): {
  period1: Date | string;
  interval: "5m" | "1h" | "1d" | "1wk" | "1mo";
} {
  const now = new Date();
  switch (range) {
    case "1D":
      return { period1: new Date(now.getTime() - 5 * 86400_000), interval: "5m" };
    case "1W":
      return { period1: new Date(now.getTime() - 7 * 86400_000), interval: "1h" };
    case "1M":
      return { period1: new Date(now.getTime() - 31 * 86400_000), interval: "1d" };
    case "3M":
      return { period1: new Date(now.getTime() - 92 * 86400_000), interval: "1d" };
    case "6M":
      return { period1: new Date(now.getTime() - 183 * 86400_000), interval: "1d" };
    case "YTD":
      return { period1: `${now.getUTCFullYear()}-01-01`, interval: "1d" };
    case "1YR":
      return { period1: new Date(now.getTime() - 366 * 86400_000), interval: "1d" };
    case "5YR":
      return { period1: new Date(now.getTime() - 5 * 365.25 * 86400_000), interval: "1wk" };
    case "10YR":
      return { period1: new Date(now.getTime() - 10 * 365.25 * 86400_000), interval: "1wk" };
    case "ALL":
      return { period1: "1970-01-01", interval: "1mo" };
  }
}

function formatChartLabel(date: Date, range: ScreenerChartRange): string {
  if (range === "1D") {
    return date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
  }
  if (range === "1W") {
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
    });
  }
  if (range === "5YR" || range === "10YR" || range === "ALL") {
    return date.toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
    });
  }
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function extractSplits(rawSplits: unknown): ScreenerSplitEvent[] {
  if (!Array.isArray(rawSplits)) return [];
  const splits: ScreenerSplitEvent[] = [];
  for (const s of rawSplits) {
    if (!s || typeof s !== "object") continue;
    const item = s as {
      date?: unknown;
      splitRatio?: unknown;
      numerator?: unknown;
      denominator?: unknown;
    };
    const iso = normalizeDate(item.date);
    if (!iso) continue;
    splits.push({
      date: iso,
      splitRatio:
        typeof item.splitRatio === "string"
          ? item.splitRatio
          : `${Number(item.numerator ?? 1)}:${Number(item.denominator ?? 1)}`,
      numerator: typeof item.numerator === "number" ? item.numerator : 1,
      denominator: typeof item.denominator === "number" ? item.denominator : 1,
    });
  }
  return splits;
}

export async function getScreenerStockDetail(rawSymbol: string): Promise<ScreenerStockDetail> {
  const symbol = rawSymbol.trim().toUpperCase();
  const cached = detailCache.get(symbol);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  const yf = createYahooClient();
  const fiveYearsAgo = `${new Date().getUTCFullYear() - 5}-01-01`;
  const [quote, summary, allChart, fundamentals] = await Promise.all([
    yf.quote(symbol).catch(() => null),
    yf
      .quoteSummary(symbol, {
        modules: [
          "assetProfile",
          "summaryDetail",
          "price",
          "financialData",
          "recommendationTrend",
          "majorHoldersBreakdown",
          "insiderTransactions",
        ],
      })
      .catch(() => null),
    yf
      .chart(symbol, {
        period1: "1970-01-01",
        interval: "1mo",
        events: "split",
      })
      .catch(() => null),
    yf
      .fundamentalsTimeSeries(symbol, {
        period1: fiveYearsAgo,
        type: "annual",
        module: "all",
      })
      .catch(() => []),
  ]);

  const curated = CURATED_SCREENER_STOCKS.find(
    (s) => s.symbol.toUpperCase() === symbol,
  );

  const price =
    finiteOrNull(quote?.regularMarketPrice) ??
    finiteOrNull(summary?.price?.regularMarketPrice) ??
    null;
  const previousClose =
    finiteOrNull(quote?.regularMarketPreviousClose) ??
    finiteOrNull(summary?.summaryDetail?.previousClose) ??
    null;

  const dayChange =
    price !== null && previousClose !== null
      ? round2(price - previousClose)
      : finiteOrNull(quote?.regularMarketChange);
  const dayChangePct =
    price !== null && previousClose !== null && previousClose > 0
      ? round2(((price - previousClose) / previousClose) * 100)
      : finiteOrNull(quote?.regularMarketChangePercent);

  const oneYearHigh =
    finiteOrNull(quote?.fiftyTwoWeekHigh) ??
    finiteOrNull(summary?.summaryDetail?.fiftyTwoWeekHigh);
  const oneYearLow =
    finiteOrNull(quote?.fiftyTwoWeekLow) ??
    finiteOrNull(summary?.summaryDetail?.fiftyTwoWeekLow);

  const historicalHighs = (allChart?.quotes ?? [])
    .map((pt) => pt.high)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0);
  const candidateHighs = [
    ...historicalHighs,
    ...(oneYearHigh !== null ? [oneYearHigh] : []),
    ...(price !== null ? [price] : []),
  ];
  const allTimeHigh =
    candidateHighs.length > 0 ? round2(Math.max(...candidateHighs)) : null;

  const rawDivYield = finiteOrNull(summary?.summaryDetail?.dividendYield);
  const dividendYieldPct =
    rawDivYield !== null ? Math.round(rawDivYield * 10000) / 100 : null;

  const pctFromRatio = (val: unknown): number | null => {
    const n = finiteOrNull(val);
    return n !== null ? Math.round(n * 1000) / 10 : null;
  };

  const fd = summary?.financialData;
  const currentTrend = summary?.recommendationTrend?.trend?.[0];
  const analystConsensus: ScreenerAnalystConsensus | null =
    fd || currentTrend
      ? {
          targetLow: finiteOrNull(fd?.targetLowPrice),
          targetMean: finiteOrNull(fd?.targetMeanPrice),
          targetHigh: finiteOrNull(fd?.targetHighPrice),
          recommendationKey: fd?.recommendationKey ?? null,
          numberOfAnalysts: finiteOrNull(fd?.numberOfAnalystOpinions),
          strongBuy: currentTrend?.strongBuy ?? 0,
          buy: currentTrend?.buy ?? 0,
          hold: currentTrend?.hold ?? 0,
          sell: currentTrend?.sell ?? 0,
          strongSell: currentTrend?.strongSell ?? 0,
        }
      : null;

  const holders = summary?.majorHoldersBreakdown;
  const ownership: ScreenerOwnership | null = holders
    ? {
        insidersPct: pctFromRatio(holders.insidersPercentHeld),
        institutionsPct: pctFromRatio(holders.institutionsPercentHeld),
        institutionsCount: finiteOrNull(holders.institutionsCount),
      }
    : null;

  const insiderTransactions: ScreenerInsiderTransaction[] = (
    summary?.insiderTransactions?.transactions ?? []
  )
    .slice(0, 10)
    .map((tx) => ({
      filerName: tx.filerName ?? "Insider",
      filerRelation: tx.filerRelation ?? null,
      date: normalizeDate(tx.startDate),
      shares: finiteOrNull(tx.shares),
      value: finiteOrNull(tx.value),
      transactionText: tx.transactionText ?? "",
    }));

  const annualFinancials: ScreenerAnnualFinancial[] = (fundamentals ?? [])
    .map((row) => {
      const r = row as Record<string, unknown>;
      const iso = normalizeDate(r.date);
      const revenue = finiteOrNull(r.operatingRevenue) ?? finiteOrNull(r.totalRevenue);
      const operatingIncome = finiteOrNull(r.operatingIncome);
      const netIncome = finiteOrNull(r.netIncome);
      const operatingCashFlow = finiteOrNull(r.operatingCashFlow);
      const freeCashFlow = finiteOrNull(r.freeCashFlow);
      const cash = finiteOrNull(r.cashAndCashEquivalents);
      const debt = finiteOrNull(r.totalDebt);
      return {
        year: iso ? iso.slice(0, 4) : "",
        revenue,
        operatingIncome,
        netIncome,
        operatingCashFlow,
        freeCashFlow,
        cash,
        debt,
      };
    })
    .filter(
      (f) =>
        f.year &&
        (f.revenue !== null ||
          f.netIncome !== null ||
          f.freeCashFlow !== null ||
          f.cash !== null),
    );

  const detail: ScreenerStockDetail = {
    symbol,
    company:
      curated?.company ??
      quote?.longName ??
      quote?.shortName ??
      summary?.price?.longName ??
      summary?.price?.shortName ??
      symbol,
    exchange:
      quote?.fullExchangeName ??
      quote?.exchange ??
      summary?.price?.exchangeName ??
      null,
    currency: quote?.currency ?? summary?.price?.currency ?? "USD",
    price: price !== null ? round2(price) : null,
    previousClose: previousClose !== null ? round2(previousClose) : null,
    dayChange,
    dayChangePct,
    marketTime: normalizeDate(quote?.regularMarketTime),
    oneYearHigh: oneYearHigh !== null ? round2(oneYearHigh) : null,
    oneYearLow: oneYearLow !== null ? round2(oneYearLow) : null,
    allTimeHigh,
    belowOneYearHighPct: computeBelowPct(oneYearHigh, price),
    belowAllTimeHighPct: computeBelowPct(allTimeHigh, price),
    fiftyDayAverage: finiteOrNull(summary?.summaryDetail?.fiftyDayAverage),
    twoHundredDayAverage: finiteOrNull(summary?.summaryDetail?.twoHundredDayAverage),
    marketCap:
      finiteOrNull(quote?.marketCap) ?? finiteOrNull(summary?.price?.marketCap),
    trailingPE:
      finiteOrNull(quote?.trailingPE) ?? finiteOrNull(summary?.summaryDetail?.trailingPE),
    forwardPE:
      finiteOrNull(quote?.forwardPE) ?? finiteOrNull(summary?.summaryDetail?.forwardPE),
    dividendYieldPct,
    beta: finiteOrNull(summary?.summaryDetail?.beta),
    volume: finiteOrNull(quote?.regularMarketVolume) ?? finiteOrNull(summary?.summaryDetail?.volume),
    avgVolume:
      finiteOrNull(quote?.averageDailyVolume3Month) ??
      finiteOrNull(summary?.summaryDetail?.averageVolume),
    sector: summary?.assetProfile?.sector ?? null,
    industry: summary?.assetProfile?.industry ?? null,
    country: summary?.assetProfile?.country ?? null,
    website: summary?.assetProfile?.website ?? null,
    description: summary?.assetProfile?.longBusinessSummary ?? null,
    splits: extractSplits(allChart?.events?.splits),
    profitMarginsPct: pctFromRatio(fd?.profitMargins),
    operatingMarginsPct: pctFromRatio(fd?.operatingMargins),
    returnOnEquityPct: pctFromRatio(fd?.returnOnEquity),
    debtToEquity: finiteOrNull(fd?.debtToEquity),
    currentRatio: finiteOrNull(fd?.currentRatio),
    freeCashflow: finiteOrNull(fd?.freeCashflow),
    totalCash: finiteOrNull(fd?.totalCash),
    totalDebt: finiteOrNull(fd?.totalDebt),
    revenueGrowthPct: pctFromRatio(fd?.revenueGrowth),
    earningsGrowthPct: pctFromRatio(fd?.earningsGrowth),
    analystConsensus,
    ownership,
    insiderTransactions,
    annualFinancials,
  };

  detailCache.set(symbol, {
    expiresAt: Date.now() + SYMBOL_CACHE_TTL_MS,
    data: detail,
  });

  return detail;
}

export async function getScreenerStockChart(
  rawSymbol: string,
  range: ScreenerChartRange,
): Promise<ScreenerChartResponse> {
  const symbol = rawSymbol.trim().toUpperCase();
  const cacheKey = `${symbol}:${range}`;
  const cached = chartCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  const yf = createYahooClient();
  const cfg = getRangeConfig(range);
  const chart = await yf
    .chart(symbol, {
      period1: cfg.period1,
      interval: cfg.interval,
      events: "split",
    })
    .catch(() => null);

  let rawQuotes = (chart?.quotes ?? []).filter(
    (q) => q.date instanceof Date && typeof q.close === "number" && Number.isFinite(q.close),
  );

  // For 1D, keep only the most recent trading day present in the bars
  if (range === "1D" && rawQuotes.length > 0) {
    const latestDay = rawQuotes[rawQuotes.length - 1]!.date.toISOString().slice(0, 10);
    const sameDay = rawQuotes.filter(
      (q) => q.date.toISOString().slice(0, 10) === latestDay,
    );
    if (sameDay.length > 0) {
      rawQuotes = sameDay;
    }
  }

  const points: ScreenerChartPoint[] = rawQuotes.map((q) => ({
    timestamp: q.date.toISOString(),
    label: formatChartLabel(q.date, range),
    close: round2(q.close as number),
    open: finiteOrNull(q.open) !== null ? round2(q.open as number) : null,
    high: finiteOrNull(q.high) !== null ? round2(q.high as number) : null,
    low: finiteOrNull(q.low) !== null ? round2(q.low as number) : null,
    volume: finiteOrNull(q.volume),
  }));

  const referencePrice =
    range === "1D"
      ? (finiteOrNull(chart?.meta?.chartPreviousClose) ??
          finiteOrNull(chart?.meta?.previousClose) ??
          points[0]?.open ??
          points[0]?.close ??
          null)
      : (points[0]?.close ?? null);

  const response: ScreenerChartResponse = {
    symbol,
    range,
    currency: chart?.meta?.currency ?? "USD",
    referencePrice: referencePrice !== null ? round2(referencePrice) : null,
    points,
    splits: extractSplits(chart?.events?.splits),
  };

  chartCache.set(cacheKey, {
    expiresAt: Date.now() + 2 * 60 * 1000,
    data: response,
  });

  return response;
}

const etfDiversityCache = new Map<
  string,
  { expiresAt: number; data: EtfDiversityProfile }
>();

const SECTOR_DISPLAY_MAP: Record<string, string> = {
  technology: "Technology",
  financial_services: "Financials",
  healthcare: "Healthcare",
  industrials: "Industrials",
  consumer_cyclical: "Consumer Cyclical",
  communication_services: "Communication",
  consumer_defensive: "Consumer Defensive",
  energy: "Energy",
  basic_materials: "Basic Materials",
  utilities: "Utilities",
  realestate: "Real Estate",
};

function resolveEtfCountriesAndGeo(
  symbol: string,
  name: string,
  category?: EtfScreenerCategory,
): {
  countries: EtfWeightBreakdownItem[];
  regions: EtfWeightBreakdownItem[];
  currencies: EtfWeightBreakdownItem[];
  constituentCount: number | null;
} {
  const upper = `${symbol} ${name}`.toUpperCase();
  const baseProfile = resolveEtfIndexProfile("", name);

  if (
    upper.includes("GOLD") ||
    upper.includes("4GLD") ||
    upper.includes("SILVER")
  ) {
    return {
      countries: [{ name: "Global (Physical Bullion)", weightPct: 100 }],
      regions: [{ name: "Global Commodities", weightPct: 100 }],
      currencies: [{ name: "USD", weightPct: 100 }],
      constituentCount: 1,
    };
  }

  if (upper.includes("EURO GOVT") || upper.includes("IEAG")) {
    return {
      countries: [
        { name: "France", weightPct: 24.5 },
        { name: "Italy", weightPct: 21.5 },
        { name: "Germany", weightPct: 19.0 },
        { name: "Spain", weightPct: 14.5 },
        { name: "Belgium", weightPct: 5.5 },
        { name: "Netherlands", weightPct: 5.0 },
        { name: "Other Eurozone", weightPct: 10.0 },
      ],
      regions: [{ name: "Eurozone", weightPct: 100 }],
      currencies: [{ name: "EUR", weightPct: 100 }],
      constituentCount: 390,
    };
  }

  if (upper.includes("AGG BOND") || upper.includes("EUNA")) {
    return {
      countries: [
        { name: "United States", weightPct: 45.0 },
        { name: "Japan", weightPct: 10.5 },
        { name: "France", weightPct: 6.5 },
        { name: "Germany", weightPct: 5.5 },
        { name: "United Kingdom", weightPct: 4.5 },
        { name: "China", weightPct: 7.0 },
        { name: "Other", weightPct: 21.0 },
      ],
      regions: [
        { name: "North America", weightPct: 48.0 },
        { name: "Europe", weightPct: 26.0 },
        { name: "Asia-Pacific", weightPct: 21.0 },
        { name: "Other", weightPct: 5.0 },
      ],
      currencies: [
        { name: "USD", weightPct: 46.0 },
        { name: "EUR", weightPct: 22.0 },
        { name: "JPY", weightPct: 10.5 },
        { name: "CNY", weightPct: 7.0 },
        { name: "GBP", weightPct: 4.5 },
        { name: "Other", weightPct: 10.0 },
      ],
      constituentCount: 11000,
    };
  }

  if (
    upper.includes("ALL-WORLD") ||
    upper.includes("ACWI") ||
    upper.includes("VWCE") ||
    upper.includes("IMIE")
  ) {
    return {
      countries: [
        { name: "United States", weightPct: 61.5 },
        { name: "Japan", weightPct: 5.5 },
        { name: "United Kingdom", weightPct: 3.5 },
        { name: "China", weightPct: 2.8 },
        { name: "Canada", weightPct: 2.7 },
        { name: "France", weightPct: 2.4 },
        { name: "Switzerland", weightPct: 2.2 },
        { name: "Taiwan", weightPct: 2.1 },
        { name: "Germany", weightPct: 2.0 },
        { name: "India", weightPct: 2.0 },
        { name: "Other", weightPct: 13.3 },
      ],
      regions: baseProfile?.regions ?? [],
      currencies: baseProfile?.currencies ?? [],
      constituentCount: baseProfile?.constituentCount ?? 3650,
    };
  }

  if (
    upper.includes("MSCI WORLD") ||
    upper.includes("IWDA") ||
    upper.includes("SWRD") ||
    upper.includes("EUNL") ||
    upper.includes("WSML")
  ) {
    return {
      countries: [
        { name: "United States", weightPct: 70.5 },
        { name: "Japan", weightPct: 5.8 },
        { name: "United Kingdom", weightPct: 3.7 },
        { name: "Canada", weightPct: 3.1 },
        { name: "France", weightPct: 2.8 },
        { name: "Switzerland", weightPct: 2.5 },
        { name: "Germany", weightPct: 2.3 },
        { name: "Australia", weightPct: 1.9 },
        { name: "Netherlands", weightPct: 1.3 },
        { name: "Other", weightPct: 6.1 },
      ],
      regions: baseProfile?.regions ?? [],
      currencies: baseProfile?.currencies ?? [],
      constituentCount: baseProfile?.constituentCount ?? 1395,
    };
  }

  if (
    upper.includes("S&P 500") ||
    upper.includes("NASDAQ") ||
    upper.includes("USA") ||
    category === "US"
  ) {
    return {
      countries: [{ name: "United States", weightPct: 100 }],
      regions: [{ name: "North America", weightPct: 100 }],
      currencies: [{ name: "USD", weightPct: 100 }],
      constituentCount: baseProfile?.constituentCount ?? 500,
    };
  }

  if (upper.includes("EUROPE") || upper.includes("IMEU") || upper.includes("MEUD") || category === "EUROPE") {
    return {
      countries: [
        { name: "United Kingdom", weightPct: 22.0 },
        { name: "France", weightPct: 17.5 },
        { name: "Switzerland", weightPct: 15.0 },
        { name: "Germany", weightPct: 14.0 },
        { name: "Netherlands", weightPct: 7.5 },
        { name: "Denmark", weightPct: 5.0 },
        { name: "Sweden", weightPct: 4.5 },
        { name: "Spain", weightPct: 4.0 },
        { name: "Italy", weightPct: 4.0 },
        { name: "Other Europe", weightPct: 6.5 },
      ],
      regions: baseProfile?.regions ?? [{ name: "Europe", weightPct: 100 }],
      currencies: baseProfile?.currencies ?? [
        { name: "EUR", weightPct: 52.0 },
        { name: "GBP", weightPct: 22.0 },
        { name: "CHF", weightPct: 15.0 },
        { name: "Other", weightPct: 11.0 },
      ],
      constituentCount: baseProfile?.constituentCount ?? 420,
    };
  }

  if (upper.includes("EMERGING") || upper.includes("MSCI EM") || upper.includes("EMIM") || upper.includes("IS3N") || category === "EM") {
    return {
      countries: [
        { name: "China", weightPct: 25.5 },
        { name: "Taiwan", weightPct: 19.0 },
        { name: "India", weightPct: 18.5 },
        { name: "South Korea", weightPct: 10.5 },
        { name: "Brazil", weightPct: 4.5 },
        { name: "Saudi Arabia", weightPct: 3.8 },
        { name: "South Africa", weightPct: 3.0 },
        { name: "Mexico", weightPct: 2.2 },
        { name: "Other EM", weightPct: 13.0 },
      ],
      regions: baseProfile?.regions ?? [],
      currencies: baseProfile?.currencies ?? [],
      constituentCount: baseProfile?.constituentCount ?? 3100,
    };
  }

  if (upper.includes("SEMICONDUCTOR") || upper.includes("SMH")) {
    return {
      countries: [
        { name: "United States", weightPct: 74.0 },
        { name: "Taiwan", weightPct: 12.0 },
        { name: "Netherlands", weightPct: 9.0 },
        { name: "South Korea", weightPct: 5.0 },
      ],
      regions: baseProfile?.regions ?? [],
      currencies: baseProfile?.currencies ?? [],
      constituentCount: 25,
    };
  }

  return {
    countries: [{ name: "Global / Mixed", weightPct: 100 }],
    regions: baseProfile?.regions ?? [{ name: "Global", weightPct: 100 }],
    currencies: baseProfile?.currencies ?? [{ name: "USD", weightPct: 100 }],
    constituentCount: baseProfile?.constituentCount ?? null,
  };
}

export async function getEtfDiversityProfiles(
  rawSymbols: string[],
): Promise<EtfDiversityResponse> {
  const symbols = Array.from(
    new Set(rawSymbols.map((s) => s.trim().toUpperCase()).filter(Boolean)),
  ).slice(0, 6);

  const yf = createYahooClient();
  const etfs = await mapWithConcurrency(symbols, FETCH_CONCURRENCY, async (symbol) => {
    const cached = etfDiversityCache.get(symbol);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.data;
    }

    const curated = CURATED_SCREENER_ETFS.find(
      (e) => e.symbol.toUpperCase() === symbol,
    );

    const qs = await yf
      .quoteSummary(symbol, {
        modules: ["topHoldings", "fundProfile", "price"],
      })
      .catch(() => null);

    const name =
      curated?.name ??
      qs?.price?.longName ??
      qs?.price?.shortName ??
      symbol;
    const currency = qs?.price?.currency ?? "EUR";

    // Sectors from topHoldings.sectorWeightings
    const sectors: EtfWeightBreakdownItem[] = [];
    for (const item of qs?.topHoldings?.sectorWeightings ?? []) {
      for (const [rawKey, rawVal] of Object.entries(item)) {
        if (typeof rawVal === "number" && Number.isFinite(rawVal) && rawVal > 0) {
          sectors.push({
            name: SECTOR_DISPLAY_MAP[rawKey] ?? rawKey.replace(/_/g, " "),
            weightPct: Math.round(rawVal * 1000) / 10,
          });
        }
      }
    }
    sectors.sort((a, b) => b.weightPct - a.weightPct);

    // Top holdings
    const topHoldings: EtfTopHoldingItem[] = (qs?.topHoldings?.holdings ?? [])
      .filter(
        (h) =>
          typeof h.holdingPercent === "number" &&
          Number.isFinite(h.holdingPercent) &&
          h.holdingPercent > 0,
      )
      .slice(0, 10)
      .map((h) => ({
        symbol: h.symbol ?? "",
        name: h.holdingName ?? h.symbol ?? "Holding",
        weightPct: Math.round((h.holdingPercent ?? 0) * 10000) / 100,
      }));

    const geo = resolveEtfCountriesAndGeo(symbol, name, curated?.category);
    const rawTer = finiteOrNull(
      qs?.fundProfile?.feesExpensesInvestment?.annualReportExpenseRatio,
    );

    const profile: EtfDiversityProfile = {
      symbol,
      name,
      currency,
      family: qs?.fundProfile?.family ?? null,
      expenseRatioPct:
        rawTer !== null ? Math.round(rawTer * 10000) / 100 : null,
      constituentCount: geo.constituentCount,
      sectors,
      countries: geo.countries,
      regions: geo.regions,
      currencies: geo.currencies,
      topHoldings,
    };

    etfDiversityCache.set(symbol, {
      expiresAt: Date.now() + 15 * 60 * 1000,
      data: profile,
    });

    return profile;
  });

  return { etfs };
}
