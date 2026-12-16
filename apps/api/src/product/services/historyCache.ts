import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import YahooFinance from "yahoo-finance2";
import type { PlatformDb } from "@platform/platform-db";
import {
  instrumentMetadataCache,
  instruments,
  priceHistoryCache,
} from "@product/db";
import type { DailyPricePoint } from "@product/core";

export interface WeightedItem {
  name: string;
  symbol?: string;
  weightPct: number;
}

export interface InstrumentMetadataRecord {
  isin: string;
  sector: string | null;
  region: string | null;
  country: string | null;
  exchange: string | null;
  peRatio: number | null;
  ter: number | null;
  dividendYieldTtm: number | null;
  isBondMixed: boolean;
  holdings: WeightedItem[];
  sectors: WeightedItem[];
  regions: WeightedItem[];
  manualOverride: boolean;
  fetchedAt: string;
}

export interface InstrumentMetadataInput {
  isin: string;
  sector?: string | null;
  region?: string | null;
  country?: string | null;
  exchange?: string | null;
  peRatio?: number | null;
  ter?: number | null;
  dividendYieldTtm?: number | null;
  isBondMixed?: boolean;
  holdings?: WeightedItem[];
  sectors?: WeightedItem[];
  regions?: WeightedItem[];
  manualOverride?: boolean;
}

export const BENCHMARK_TICKERS = {
  MSCI_WORLD: { key: "BENCH:MSCI_WORLD", ticker: "IWDA.AS", name: "MSCI World" },
  SP500: { key: "BENCH:SP500", ticker: "^GSPC", name: "S&P 500" },
  BEL20: { key: "BENCH:BEL20", ticker: "^BFX", name: "BEL 20" },
} as const;

const HISTORY_TTL_MS = 24 * 60 * 60 * 1000;

function nowIso(): string {
  return new Date().toISOString();
}

function safeParseWeightedList(raw: string | null): WeightedItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (item): item is WeightedItem =>
          item &&
          typeof item.name === "string" &&
          typeof item.weightPct === "number"
      );
    }
  } catch {
    // ignore malformed json
  }
  return [];
}

function mapMetadataRow(
  row: typeof instrumentMetadataCache.$inferSelect
): InstrumentMetadataRecord {
  return {
    isin: row.isin,
    sector: row.sector,
    region: row.region,
    country: row.country,
    exchange: row.exchange,
    peRatio: row.peRatio,
    ter: row.ter,
    dividendYieldTtm: row.dividendYieldTtm,
    isBondMixed: row.isBondMixed,
    holdings: safeParseWeightedList(row.holdingsJson),
    sectors: safeParseWeightedList(row.sectorsJson),
    regions: safeParseWeightedList(row.regionsJson),
    manualOverride: row.manualOverride,
    fetchedAt: row.fetchedAt,
  };
}

export async function getPriceHistory(
  db: PlatformDb,
  isin: string,
  startDate?: string,
  endDate?: string
): Promise<DailyPricePoint[]> {
  const conditions = [eq(priceHistoryCache.isin, isin)];
  if (startDate) conditions.push(gte(priceHistoryCache.date, startDate));
  if (endDate) conditions.push(lte(priceHistoryCache.date, endDate));

  const rows = await db
    .select()
    .from(priceHistoryCache)
    .where(and(...conditions));

  return rows
    .map((r) => ({ date: r.date, closeEur: r.closeEur }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export async function getPriceHistoryMap(
  db: PlatformDb,
  isins: readonly string[]
): Promise<Record<string, DailyPricePoint[]>> {
  const uniqueIsins = [...new Set(isins.filter(Boolean))];
  const result: Record<string, DailyPricePoint[]> = {};
  for (const isin of uniqueIsins) result[isin] = [];
  if (uniqueIsins.length === 0) return result;

  const rows = await db
    .select({
      isin: priceHistoryCache.isin,
      date: priceHistoryCache.date,
      closeEur: priceHistoryCache.closeEur,
    })
    .from(priceHistoryCache)
    .where(inArray(priceHistoryCache.isin, uniqueIsins))
    .orderBy(asc(priceHistoryCache.date));

  for (const r of rows) {
    (result[r.isin] ??= []).push({ date: r.date, closeEur: r.closeEur });
  }
  return result;
}

export async function upsertPriceHistory(
  db: PlatformDb,
  rows: Array<{
    isin: string;
    date: string;
    closeEur: number;
    closeOriginal?: number;
    currency?: string;
    source?: string;
  }>
): Promise<number> {
  const now = nowIso();
  const validRows = rows
    .filter((r) => Number.isFinite(r.closeEur) && r.closeEur > 0)
    .map((r) => ({
      id: `${r.isin}:${r.date}`,
      isin: r.isin,
      date: r.date,
      closeEur: r.closeEur,
      closeOriginal: r.closeOriginal ?? r.closeEur,
      currency: r.currency ?? "EUR",
      source: r.source ?? "YAHOO",
      fetchedAt: now,
    }));

  for (const row of validRows) {
    await db
      .insert(priceHistoryCache)
      .values(row)
      .onConflictDoUpdate({
        target: priceHistoryCache.id,
        set: {
          closeEur: row.closeEur,
          closeOriginal: row.closeOriginal,
          currency: row.currency,
          source: row.source,
          fetchedAt: row.fetchedAt,
        },
      });
  }
  return validRows.length;
}

export async function getInstrumentMetadata(
  db: PlatformDb,
  isin: string
): Promise<InstrumentMetadataRecord | null> {
  const [row] = await db
    .select()
    .from(instrumentMetadataCache)
    .where(eq(instrumentMetadataCache.isin, isin))
    .limit(1);
  return row ? mapMetadataRow(row) : null;
}

export async function listInstrumentMetadata(db: PlatformDb): Promise<InstrumentMetadataRecord[]> {
  const rows = await db.select().from(instrumentMetadataCache);
  return rows.map(mapMetadataRow);
}

export async function upsertInstrumentMetadata(
  db: PlatformDb,
  input: InstrumentMetadataInput
): Promise<InstrumentMetadataRecord> {
  const [existing] = await db
    .select()
    .from(instrumentMetadataCache)
    .where(eq(instrumentMetadataCache.isin, input.isin))
    .limit(1);

  const now = nowIso();
  const nextRow = {
    isin: input.isin,
    sector: input.sector !== undefined ? input.sector : (existing?.sector ?? null),
    region: input.region !== undefined ? input.region : (existing?.region ?? null),
    country:
      input.country !== undefined ? input.country : (existing?.country ?? null),
    exchange:
      input.exchange !== undefined ? input.exchange : (existing?.exchange ?? null),
    peRatio:
      input.peRatio !== undefined ? input.peRatio : (existing?.peRatio ?? null),
    ter: input.ter !== undefined ? input.ter : (existing?.ter ?? null),
    dividendYieldTtm:
      input.dividendYieldTtm !== undefined
        ? input.dividendYieldTtm
        : (existing?.dividendYieldTtm ?? null),
    isBondMixed:
      input.isBondMixed !== undefined
        ? input.isBondMixed
        : (existing?.isBondMixed ?? false),
    holdingsJson:
      input.holdings !== undefined
        ? JSON.stringify(input.holdings)
        : (existing?.holdingsJson ?? null),
    sectorsJson:
      input.sectors !== undefined
        ? JSON.stringify(input.sectors)
        : (existing?.sectorsJson ?? null),
    regionsJson:
      input.regions !== undefined
        ? JSON.stringify(input.regions)
        : (existing?.regionsJson ?? null),
    manualOverride:
      input.manualOverride !== undefined
        ? input.manualOverride
        : (existing?.manualOverride ?? false),
    fetchedAt: now,
  };

  await db
    .insert(instrumentMetadataCache)
    .values(nextRow)
    .onConflictDoUpdate({
      target: instrumentMetadataCache.isin,
      set: nextRow,
    });

  return mapMetadataRow(nextRow);
}

export async function isHistoryStale(db: PlatformDb, isin: string): Promise<boolean> {
  const rows = await db
    .select({ fetchedAt: priceHistoryCache.fetchedAt })
    .from(priceHistoryCache)
    .where(eq(priceHistoryCache.isin, isin));
  if (rows.length === 0) return true;
  const latestFetched = rows.reduce(
    (max, r) => (r.fetchedAt > max ? r.fetchedAt : max),
    ""
  );
  if (!latestFetched) return true;
  return Date.now() - Date.parse(latestFetched) > HISTORY_TTL_MS;
}

/**
 * Lazily fetches 5-year daily close history + metadata from Yahoo Finance for
 * instruments (and benchmarks) whose SQLite cache is stale or when `force` is true.
 */
export async function refreshHistoryAndMetadata(
  db: PlatformDb,
  options: { force?: boolean; isins?: string[] } = {}
): Promise<{
  instrumentsSynced: number;
  benchmarksSynced: number;
  pointsStored: number;
  warnings: string[];
}> {
  const yf = new YahooFinance({
    suppressNotices: ["yahooSurvey", "ripHistorical"],
  });

  const allInst = await db.select().from(instruments);
  const targetInst = options.isins
    ? allInst.filter((i) => options.isins!.includes(i.isin))
    : allInst;

  const fiveYearsAgo = new Date();
  fiveYearsAgo.setUTCFullYear(fiveYearsAgo.getUTCFullYear() - 5);
  const period1 = fiveYearsAgo.toISOString().slice(0, 10);
  const period2 = new Date().toISOString().slice(0, 10);

  let instrumentsSynced = 0;
  let benchmarksSynced = 0;
  let pointsStored = 0;
  const warnings: string[] = [];

  // Helper to fetch FX ratio for non-EUR series (spot fallback)
  const fxCache = new Map<string, number>([["EUR", 1]]);
  async function getSpotRateToEur(currency: string): Promise<number> {
    const ccy = currency.toUpperCase();
    if (fxCache.has(ccy)) return fxCache.get(ccy)!;
    try {
      const q = await yf.quote(`${ccy}EUR=X`);
      const rate =
        q && typeof q.regularMarketPrice === "number" && q.regularMarketPrice > 0
          ? q.regularMarketPrice
          : 1;
      fxCache.set(ccy, rate);
      return rate;
    } catch {
      return 1;
    }
  }

  for (const inst of targetInst) {
    if (!inst.ticker) continue;
    if (!options.force && !(await isHistoryStale(db, inst.isin))) continue;

    try {
      const chart = await yf.chart(inst.ticker, {
        period1,
        period2,
        interval: "1d",
      });
      const currency = (chart.meta?.currency ?? inst.currency ?? "EUR").toUpperCase();
      const rateToEur = await getSpotRateToEur(currency);

      const rows = (chart.quotes ?? [])
        .filter((q) => q.date && typeof q.close === "number" && q.close > 0)
        .map((q) => ({
          isin: inst.isin,
          date: q.date.toISOString().slice(0, 10),
          closeEur: q.close! * rateToEur,
          closeOriginal: q.close!,
          currency,
          source: "YAHOO",
        }));

      pointsStored += await upsertPriceHistory(db, rows);
      instrumentsSynced += 1;
    } catch (err) {
      warnings.push(
        `History fetch failed for ${inst.ticker}: ${err instanceof Error ? err.message : "unknown"}`
      );
    }

    // Metadata (skip overwriting manual overrides)
    const existingMeta = await getInstrumentMetadata(db, inst.isin);
    if (!existingMeta?.manualOverride) {
      try {
        const summary = await yf.quoteSummary(inst.ticker, {
          modules: [
            "assetProfile",
            "summaryDetail",
            "fundProfile",
            "topHoldings",
            "price",
          ],
        });
        const profile = summary.assetProfile;
        const detail = summary.summaryDetail;
        const fundProfile = summary.fundProfile;
        const topHoldings = summary.topHoldings;
        const priceInfo = summary.price;

        const holdings: WeightedItem[] = (topHoldings?.holdings ?? [])
          .filter((h) => h.holdingName && typeof h.holdingPercent === "number")
          .slice(0, 10)
          .map((h) => ({
            name: h.holdingName!,
            symbol: h.symbol ?? undefined,
            weightPct: Math.round(h.holdingPercent! * 10000) / 100,
          }));

        const sectors: WeightedItem[] = [];
        for (const sObj of topHoldings?.sectorWeightings ?? []) {
          for (const [k, v] of Object.entries(sObj)) {
            if (typeof v === "number" && v > 0) {
              sectors.push({
                name: k.replace(/_/g, " "),
                weightPct: Math.round(v * 10000) / 100,
              });
            }
          }
        }

        const bondPosition = topHoldings?.bondPosition ?? 0;
        const isBondMixed =
          inst.assetType === "BOND" ||
          (typeof bondPosition === "number" && bondPosition > 0.1);

        const terRaw =
          fundProfile?.feesExpensesInvestment?.annualReportExpenseRatio ??
          fundProfile?.feesExpensesInvestment?.netExpRatio ??
          null;

        await upsertInstrumentMetadata(db, {
          isin: inst.isin,
          sector: profile?.sector ?? (sectors[0]?.name ?? null),
          country: profile?.country ?? null,
          region: profile?.country
            ? mapCountryToRegion(profile.country)
            : null,
          exchange: priceInfo?.exchangeName ?? null,
          peRatio:
            typeof detail?.trailingPE === "number" ? detail.trailingPE : null,
          ter: typeof terRaw === "number" ? terRaw : null,
          dividendYieldTtm:
            typeof detail?.dividendYield === "number"
              ? detail.dividendYield
              : typeof detail?.trailingAnnualDividendYield === "number"
                ? detail.trailingAnnualDividendYield
                : null,
          isBondMixed,
          holdings,
          sectors,
          manualOverride: false,
        });
      } catch {
        // Metadata is best-effort; ignore partial Yahoo failures
      }
    }
  }

  // Benchmarks
  for (const bench of Object.values(BENCHMARK_TICKERS)) {
    if (!options.force && !(await isHistoryStale(db, bench.key))) continue;
    try {
      const chart = await yf.chart(bench.ticker, {
        period1,
        period2,
        interval: "1d",
      });
      const currency = (chart.meta?.currency ?? "EUR").toUpperCase();
      const rateToEur = await getSpotRateToEur(currency);
      const rows = (chart.quotes ?? [])
        .filter((q) => q.date && typeof q.close === "number" && q.close > 0)
        .map((q) => ({
          isin: bench.key,
          date: q.date.toISOString().slice(0, 10),
          closeEur: q.close! * rateToEur,
          closeOriginal: q.close!,
          currency,
          source: "YAHOO_BENCHMARK",
        }));
      pointsStored += await upsertPriceHistory(db, rows);
      benchmarksSynced += 1;
    } catch (err) {
      warnings.push(
        `Benchmark ${bench.name} failed: ${err instanceof Error ? err.message : "unknown"}`
      );
    }
  }

  return { instrumentsSynced, benchmarksSynced, pointsStored, warnings };
}

export function mapCountryToRegion(country: string): string {
  const c = country.toLowerCase();
  if (["united states", "canada", "mexico"].some((x) => c.includes(x))) {
    return "Noord-Amerika";
  }
  if (
    [
      "belgium",
      "netherlands",
      "france",
      "germany",
      "united kingdom",
      "switzerland",
      "ireland",
      "luxembourg",
      "spain",
      "italy",
      "sweden",
      "denmark",
      "norway",
      "finland",
      "austria",
      "portugal",
    ].some((x) => c.includes(x))
  ) {
    return "Europa";
  }
  if (
    ["japan", "australia", "singapore", "hong kong", "new zealand"].some((x) =>
      c.includes(x)
    )
  ) {
    return "Azië-Pacific";
  }
  if (
    ["china", "taiwan", "india", "korea", "brazil", "south africa"].some((x) =>
      c.includes(x)
    )
  ) {
    return "Opkomende markten";
  }
  return "Wereld / Overig";
}
