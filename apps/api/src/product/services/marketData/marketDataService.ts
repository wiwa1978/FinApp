import { and, asc, eq, inArray, isNull, lt, lte, ne, or } from "drizzle-orm";
import type { PlatformDb } from "@platform/platform-db";
import { accounts, fxRatesCache, instruments, transactions } from "@product/db";
import type {
  FxBackfillResult,
  InstrumentMarketView,
  InstrumentOverrideInput,
  MarketDataProvider,
  MarketDataSyncResult,
  PriceRefreshResult,
  TickerSearchCandidate,
} from "./types";

const EUR_EXCHANGE_SUFFIXES = new Set([
  ".BR",
  ".AS",
  ".PA",
  ".DE",
  ".MI",
  ".MC",
  ".VI",
  ".LS",
  ".IR",
  ".HE",
  ".F",
  ".SG",
  ".DU",
  ".MU",
  ".BE",
  ".HM",
  ".HA",
]);

const EUR_EXCHANGE_CODES = new Set([
  "BRU",
  "AMS",
  "PAR",
  "GER",
  "XETRA",
  "FRA",
  "MIL",
  "MCE",
  "VIE",
  "LIS",
  "ISE",
  "HEL",
  "MUN",
  "DUS",
  "STU",
  "BER",
  "HAM",
  "HAN",
]);

const OTHER_EUROPEAN_SUFFIXES = new Set([".L", ".SW", ".ST", ".CO", ".OL"]);
const OTHER_EUROPEAN_CODES = new Set(["LSE", "IOB", "EBS", "SWX", "STO", "CPH", "OSL"]);

const PRIMARY_TRADED_QUOTE_TYPES = new Set(["EQUITY", "ETF"]);
const SECONDARY_QUOTE_TYPES = new Set(["MUTUALFUND", "CRYPTOCURRENCY", "INDEX"]);
const ISIN_PREFIXED_SYMBOL_RE = /^[A-Z]{2}[A-Z0-9]{10}\./i;

function getSuffix(symbol: string): string {
  const dotIdx = symbol.lastIndexOf(".");
  return dotIdx >= 0 ? symbol.slice(dotIdx).toUpperCase() : "";
}

function rankTickerCandidate(candidate: TickerSearchCandidate): number {
  const suffix = getSuffix(candidate.symbol);
  const exchange = candidate.exchange.toUpperCase();
  const currency = candidate.currency?.toUpperCase();

  let tierScore = 0;

  if (
    EUR_EXCHANGE_SUFFIXES.has(suffix) ||
    EUR_EXCHANGE_CODES.has(exchange)
  ) {
    tierScore += 1000;
    // Preference for Euronext Brussels/Amsterdam/Paris then XETRA for Belgian investors
    if (suffix === ".BR" || exchange === "BRU") tierScore += 40;
    else if (suffix === ".AS" || exchange === "AMS") tierScore += 30;
    else if (suffix === ".PA" || exchange === "PAR") tierScore += 25;
    else if (suffix === ".DE" || exchange === "GER" || exchange === "XETRA")
      tierScore += 20;
  } else if (
    OTHER_EUROPEAN_SUFFIXES.has(suffix) ||
    OTHER_EUROPEAN_CODES.has(exchange)
  ) {
    tierScore += 400;
  }

  if (currency === "EUR") {
    tierScore += 500;
  }

  const quoteType = candidate.quoteType?.toUpperCase();
  if (quoteType && PRIMARY_TRADED_QUOTE_TYPES.has(quoteType)) {
    tierScore += 200;
  } else if (quoteType && SECONDARY_QUOTE_TYPES.has(quoteType)) {
    tierScore += 50;
  }

  // Regional ISIN-alias symbols (e.g. IE00BMC38736.SG, US19260Q1076.SG) frequently lack
  // historical chart bars on Yahoo Finance; always prefer any real exchange ticker first.
  if (ISIN_PREFIXED_SYMBOL_RE.test(candidate.symbol.trim())) {
    tierScore -= 2000;
  }

  return tierScore;
}

export function rankTickerCandidates(
  candidates: TickerSearchCandidate[]
): TickerSearchCandidate[] {
  const valid = candidates.filter((c) => c.symbol.trim().length > 0);
  if (valid.length === 0) return [];

  return [...valid].sort((a, b) => {
    const rankDiff = rankTickerCandidate(b) - rankTickerCandidate(a);
    if (rankDiff !== 0) return rankDiff;
    return (b.score ?? 0) - (a.score ?? 0);
  });
}

export function selectPreferredTicker(
  candidates: TickerSearchCandidate[]
): TickerSearchCandidate | null {
  return rankTickerCandidates(candidates)[0] ?? null;
}

export function isIsinPrefixedAliasTicker(ticker: string | null | undefined): boolean {
  return Boolean(ticker && ISIN_PREFIXED_SYMBOL_RE.test(ticker.trim()));
}

export async function resolveInstrumentTicker(
  db: PlatformDb,
  provider: MarketDataProvider,
  isin: string,
  options: { force?: boolean } = {}
): Promise<string | null> {
  const [existing] = await db
    .select()
    .from(instruments)
    .where(eq(instruments.isin, isin))
    .limit(1);

  if (!existing) {
    throw new Error(`Instrument not found: ${isin}`);
  }

  const trimmedTicker = existing.ticker?.trim() ?? "";
  if (
    !options.force &&
    trimmedTicker.length > 0 &&
    !isIsinPrefixedAliasTicker(trimmedTicker)
  ) {
    return trimmedTicker;
  }

  const candidates = await provider.searchByIsin(isin);
  const best = selectPreferredTicker(candidates);
  if (!best) {
    return trimmedTicker.length > 0 ? trimmedTicker : null;
  }

  if (best.symbol !== trimmedTicker) {
    const now = new Date().toISOString();
    await db.update(instruments)
      .set({
        ticker: best.symbol,
        updatedAt: now,
      })
      .where(eq(instruments.isin, isin));
  }

  return best.symbol;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export async function resolveFxRateToEur(
  db: PlatformDb,
  provider: MarketDataProvider,
  date: string,
  currency: string
): Promise<number | null> {
  const normalizedCurrency = currency.trim().toUpperCase();
  if (!normalizedCurrency || normalizedCurrency === "EUR") {
    return 1;
  }

  const [cached] = await db
    .select()
    .from(fxRatesCache)
    .where(
      and(
        eq(fxRatesCache.date, date),
        eq(fxRatesCache.currency, normalizedCurrency)
      )
    )
    .limit(1);

  if (cached) {
    return cached.rateToEur;
  }

  const fetched = await provider.getEcbRateToEur(date, normalizedCurrency);
  if (!fetched || !Number.isFinite(fetched.rateToEur) || fetched.rateToEur <= 0) {
    return null;
  }

  const now = new Date().toISOString();
  await db.insert(fxRatesCache)
    .values({
      id: `${date}_${normalizedCurrency}`,
      date,
      currency: normalizedCurrency,
      rateToEur: fetched.rateToEur,
      source: "ECB",
      fetchedAt: now,
    })
    .onConflictDoUpdate({
      target: [fxRatesCache.date, fxRatesCache.currency],
      set: {
        rateToEur: fetched.rateToEur,
        source: "ECB",
        fetchedAt: now,
      },
    });

  return fetched.rateToEur;
}

export async function resolveMissingTransactionFxRates(
  db: PlatformDb,
  provider: MarketDataProvider,
  userId?: string
): Promise<FxBackfillResult> {
  const conditions = [
    ne(transactions.originalCurrency, "EUR"),
    or(
      isNull(transactions.fxRateToEur),
      lte(transactions.fxRateToEur, 0)
    ),
  ];
  if (userId) {
    const userAccounts = await db
      .select({ id: accounts.id })
      .from(accounts)
      .where(eq(accounts.userId, userId));
    const accountIds = userAccounts.map((a) => a.id);
    if (accountIds.length === 0) return { updated: 0, failed: [] };
    conditions.push(inArray(transactions.accountId, accountIds));
  }

  const pending = await db
    .select()
    .from(transactions)
    .where(and(...conditions));

  let updated = 0;
  const failed: FxBackfillResult["failed"] = [];

  for (const tx of pending) {
    if (tx.type === "SPLIT") {
      continue;
    }

    const rawCurrency = tx.originalCurrency.trim();
    const isSubunitGbp = rawCurrency === "GBp" || rawCurrency === "GBX";
    const lookupCurrency = isSubunitGbp ? "GBP" : rawCurrency.toUpperCase();
    const unitScale = isSubunitGbp ? 0.01 : 1;

    const rate = await resolveFxRateToEur(db, provider, tx.date, lookupCurrency);
    if (rate === null) {
      failed.push({
        transactionId: tx.id,
        reason: `No ECB FX rate available for ${lookupCurrency} on ${tx.date}`,
      });
      continue;
    }

    const effectiveRate = rate * unitScale;
    const baseOriginalPrice = tx.originalUnitPrice ?? tx.unitPriceEur;
    const convertedEur = roundTo(baseOriginalPrice * effectiveRate, 6);

    await db.update(transactions)
      .set({
        fxRateToEur: effectiveRate,
        unitPriceEur: convertedEur,
        originalUnitPrice: baseOriginalPrice,
      })
      .where(eq(transactions.id, tx.id));

    updated += 1;
  }

  return { updated, failed };
}

export const SNAPSHOT_DATE = "2025-12-31";

async function convertAmountToEur(
  db: PlatformDb,
  provider: MarketDataProvider,
  amount: number,
  rawCurrency: string,
  fxDate: string
): Promise<number | null> {
  const trimmed = rawCurrency.trim();
  const isSubunitGbp = trimmed === "GBp" || trimmed === "GBX";
  const lookupCurrency = isSubunitGbp ? "GBP" : trimmed.toUpperCase();
  const scaledAmount = isSubunitGbp ? amount * 0.01 : amount;

  const rate = await resolveFxRateToEur(db, provider, fxDate, lookupCurrency);
  if (rate === null) {
    return null;
  }

  return roundTo(scaledAmount * rate, 6);
}

async function tryGetHistoricalCloseSafe(
  provider: MarketDataProvider,
  ticker: string,
  onOrBeforeDate: string
) {
  try {
    const closeQuote = await provider.getHistoricalClose(ticker, onOrBeforeDate);
    if (!closeQuote || !Number.isFinite(closeQuote.close) || closeQuote.close <= 0) {
      return null;
    }
    return closeQuote;
  } catch {
    return null;
  }
}

async function tryGetLatestQuoteSafe(
  provider: MarketDataProvider,
  ticker: string
) {
  try {
    const quote = await provider.getLatestQuote(ticker);
    if (!quote || !Number.isFinite(quote.price) || quote.price <= 0) {
      return null;
    }
    return quote;
  } catch {
    return null;
  }
}

export async function fetchInstrumentSnapshotPrice(
  db: PlatformDb,
  provider: MarketDataProvider,
  isin: string,
  options: { force?: boolean } = {}
): Promise<number | null> {
  const [existing] = await db
    .select()
    .from(instruments)
    .where(eq(instruments.isin, isin))
    .limit(1);

  if (!existing) {
    throw new Error(`Instrument not found: ${isin}`);
  }

  if (
    !options.force &&
    existing.snapshotPriceManual &&
    existing.snapshotPrice2025Eur !== null
  ) {
    return existing.snapshotPrice2025Eur;
  }

  const tried = new Set<string>();
  const existingTicker = existing.ticker?.trim() || null;

  let resolvedTicker: string | null = null;
  let closeQuote: Awaited<ReturnType<typeof tryGetHistoricalCloseSafe>> = null;

  if (existingTicker && !isIsinPrefixedAliasTicker(existingTicker)) {
    tried.add(existingTicker.toUpperCase());
    const quote = await tryGetHistoricalCloseSafe(
      provider,
      existingTicker,
      SNAPSHOT_DATE
    );
    if (quote) {
      resolvedTicker = existingTicker;
      closeQuote = quote;
    }
  }

  if (!closeQuote) {
    let rankedCandidates: TickerSearchCandidate[] = [];
    try {
      const candidates = await provider.searchByIsin(isin);
      rankedCandidates = rankTickerCandidates(candidates);
    } catch {
      rankedCandidates = [];
    }

    for (const candidate of rankedCandidates) {
      const sym = candidate.symbol.trim();
      if (!sym || tried.has(sym.toUpperCase())) continue;
      tried.add(sym.toUpperCase());

      const quote = await tryGetHistoricalCloseSafe(provider, sym, SNAPSHOT_DATE);
      if (quote) {
        resolvedTicker = sym;
        closeQuote = quote;
        break;
      }
    }
  }

  if (!closeQuote || !resolvedTicker) {
    return null;
  }

  const priceEur = await convertAmountToEur(
    db,
    provider,
    closeQuote.close,
    closeQuote.currency,
    SNAPSHOT_DATE
  );

  if (priceEur === null) {
    return null;
  }

  const now = new Date().toISOString();
  await db.update(instruments)
    .set({
      ticker: resolvedTicker,
      snapshotPrice2025Eur: priceEur,
      snapshotPriceManual: false,
      updatedAt: now,
    })
    .where(eq(instruments.isin, isin));

  return priceEur;
}

const PRE_2026_CUTOFF = "2026-01-01";

async function computePre2026HeldIsins(db: PlatformDb, userId?: string): Promise<Set<string>> {
  const conditions = [lt(transactions.date, PRE_2026_CUTOFF)];
  if (userId) {
    const userAccounts = await db
      .select({ id: accounts.id })
      .from(accounts)
      .where(eq(accounts.userId, userId));
    const accountIds = userAccounts.map((a) => a.id);
    if (accountIds.length === 0) return new Set();
    conditions.push(inArray(transactions.accountId, accountIds));
  }

  const pre2026Txs = await db
    .select()
    .from(transactions)
    .where(and(...conditions))
    .orderBy(asc(transactions.date), asc(transactions.createdAt));

  // Track per (accountId, isin) to accurately model per-account holdings at 2025-12-31
  const qtyByAccountIsin = new Map<string, number>();

  for (const tx of pre2026Txs) {
    const key = `${tx.accountId}::${tx.isin}`;
    const current = qtyByAccountIsin.get(key) ?? 0;

    if (tx.type === "BUY" || tx.type === "TRANSFER_IN") {
      qtyByAccountIsin.set(key, current + tx.quantity);
    } else if (tx.type === "SELL" || tx.type === "TRANSFER_OUT") {
      qtyByAccountIsin.set(key, Math.max(0, current - tx.quantity));
    } else if (tx.type === "SPLIT") {
      const ratio = tx.splitRatio ?? 1;
      qtyByAccountIsin.set(key, current * ratio);
    }
  }

  const held = new Set<string>();
  for (const [key, qty] of qtyByAccountIsin.entries()) {
    if (qty > 1e-9) {
      const isin = key.split("::")[1];
      if (isin) held.add(isin);
    }
  }

  return held;
}

function toInstrumentMarketView(
  row: typeof instruments.$inferSelect,
  hasPre2026Holding: boolean
): InstrumentMarketView {
  const missingTicker = !row.ticker || row.ticker.trim().length === 0;
  const missingSnapshot =
    hasPre2026Holding && row.snapshotPrice2025Eur === null;

  return {
    isin: row.isin,
    ticker: row.ticker,
    name: row.name,
    assetType: row.assetType,
    currency: row.currency,
    tobRate: row.tobRate,
    tobCapEur: row.tobCapEur,
    snapshotPrice2025Eur: row.snapshotPrice2025Eur,
    snapshotPriceManual: row.snapshotPriceManual,
    currentPriceEur: row.currentPriceEur,
    currentPriceManual: row.currentPriceManual,
    currentPriceUpdatedAt: row.currentPriceUpdatedAt,
    hasPre2026Holding,
    missingSnapshot,
    missingTicker,
  };
}

export async function getInstrumentMarketView(
  db: PlatformDb,
  isin: string,
  userId?: string
): Promise<InstrumentMarketView | null> {
  const [row] = await db
    .select()
    .from(instruments)
    .where(eq(instruments.isin, isin))
    .limit(1);
  if (!row) return null;

  const pre2026Held = await computePre2026HeldIsins(db, userId);
  return toInstrumentMarketView(row, pre2026Held.has(row.isin));
}

export async function listInstrumentsWithMarketStatus(
  db: PlatformDb,
  userId?: string
): Promise<InstrumentMarketView[]> {
  const rows = await db
    .select()
    .from(instruments)
    .orderBy(asc(instruments.name), asc(instruments.isin));

  const pre2026Held = await computePre2026HeldIsins(db, userId);
  return rows.map((row) =>
    toInstrumentMarketView(row, pre2026Held.has(row.isin))
  );
}

export async function overrideInstrumentMarketData(
  db: PlatformDb,
  isin: string,
  input: InstrumentOverrideInput,
  userId?: string
): Promise<InstrumentMarketView> {
  const [existing] = await db
    .select()
    .from(instruments)
    .where(eq(instruments.isin, isin))
    .limit(1);

  if (!existing) {
    throw new Error(`Instrument not found: ${isin}`);
  }

  const now = new Date().toISOString();
  const patch: Partial<typeof instruments.$inferInsert> = {
    updatedAt: now,
  };

  if (input.ticker !== undefined) {
    const trimmed = input.ticker === null ? "" : input.ticker.trim().toUpperCase();
    patch.ticker = trimmed.length > 0 ? trimmed : null;
  }

  if (input.snapshotPrice2025Eur !== undefined) {
    if (input.snapshotPrice2025Eur === null) {
      patch.snapshotPrice2025Eur = null;
      patch.snapshotPriceManual = false;
    } else {
      if (
        !Number.isFinite(input.snapshotPrice2025Eur) ||
        input.snapshotPrice2025Eur < 0
      ) {
        throw new Error("Snapshot Price must be a non-negative number");
      }
      patch.snapshotPrice2025Eur = roundTo(input.snapshotPrice2025Eur, 6);
      patch.snapshotPriceManual = true;
    }
  }

  if (input.currentPriceEur !== undefined) {
    if (input.currentPriceEur === null) {
      patch.currentPriceEur = null;
      patch.currentPriceManual = false;
      patch.currentPriceUpdatedAt = null;
    } else {
      if (!Number.isFinite(input.currentPriceEur) || input.currentPriceEur < 0) {
        throw new Error("Current market price must be a non-negative number");
      }
      patch.currentPriceEur = roundTo(input.currentPriceEur, 6);
      patch.currentPriceManual = true;
      patch.currentPriceUpdatedAt = now;
    }
  }

  await db.update(instruments).set(patch).where(eq(instruments.isin, isin));

  const [updated] = await db
    .select()
    .from(instruments)
    .where(eq(instruments.isin, isin))
    .limit(1);
  if (!updated) throw new Error(`Instrument not found: ${isin}`);

  const pre2026Held = await computePre2026HeldIsins(db, userId);
  return toInstrumentMarketView(updated, pre2026Held.has(updated.isin));
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function refreshCurrentPrices(
  db: PlatformDb,
  provider: MarketDataProvider,
  options: {
    isins?: string[];
    forceOverwriteManual?: boolean;
    asOfDate?: string;
  } = {}
): Promise<PriceRefreshResult> {
  const allRows = await db.select().from(instruments);
  const targetIsins = options.isins ? new Set(options.isins) : null;
  const targets = targetIsins
    ? allRows.filter((row) => targetIsins.has(row.isin))
    : allRows;

  const fxDate = options.asOfDate ?? todayIsoDate();
  let updated = 0;
  let skippedManual = 0;
  const failed: PriceRefreshResult["failed"] = [];

  for (const row of targets) {
    if (
      !options.forceOverwriteManual &&
      row.currentPriceManual &&
      row.currentPriceEur !== null
    ) {
      skippedManual += 1;
      continue;
    }

    const initialTicker =
      row.ticker && !isIsinPrefixedAliasTicker(row.ticker)
        ? row.ticker.trim()
        : await resolveInstrumentTicker(db, provider, row.isin);

    try {
      const tried = new Set<string>();
      let resolvedTicker = initialTicker;
      let quote: Awaited<ReturnType<typeof tryGetLatestQuoteSafe>> = null;

      if (initialTicker) {
        tried.add(initialTicker.toUpperCase());
        quote = await tryGetLatestQuoteSafe(provider, initialTicker);
      }

      if (!quote) {
        let rankedCandidates: TickerSearchCandidate[] = [];
        try {
          const candidates = await provider.searchByIsin(row.isin);
          rankedCandidates = rankTickerCandidates(candidates);
        } catch {
          rankedCandidates = [];
        }

        for (const candidate of rankedCandidates) {
          const sym = candidate.symbol.trim();
          if (!sym || tried.has(sym.toUpperCase())) continue;
          tried.add(sym.toUpperCase());
          const fallbackQuote = await tryGetLatestQuoteSafe(provider, sym);
          if (fallbackQuote) {
            resolvedTicker = sym;
            quote = fallbackQuote;
            break;
          }
        }
      }

      if (!resolvedTicker) {
        failed.push({
          isin: row.isin,
          reason: "Unresolved ticker",
        });
        continue;
      }

      if (!quote) {
        failed.push({
          isin: row.isin,
          reason: `No market quote returned for ${resolvedTicker}`,
        });
        continue;
      }

      const priceEur = await convertAmountToEur(
        db,
        provider,
        quote.price,
        quote.currency,
        fxDate
      );

      if (priceEur === null) {
        failed.push({
          isin: row.isin,
          reason: `Missing ECB FX rate for ${quote.currency} on ${fxDate}`,
        });
        continue;
      }

      const now = quote.quotedAt ?? new Date().toISOString();
      await db.update(instruments)
        .set({
          ticker: resolvedTicker,
          currentPriceEur: priceEur,
          currentPriceManual: false,
          currentPriceUpdatedAt: now,
          updatedAt: now,
        })
        .where(eq(instruments.isin, row.isin));

      updated += 1;
    } catch (error) {
      failed.push({
        isin: row.isin,
        reason: error instanceof Error ? error.message : "Failed to fetch quote",
      });
    }
  }

  return { updated, skippedManual, failed };
}

export async function syncMarketData(
  db: PlatformDb,
  provider: MarketDataProvider,
  options: { asOfDate?: string; userId?: string } = {}
): Promise<MarketDataSyncResult> {
  const warnings: MarketDataSyncResult["warnings"] = [];
  let tickersResolved = 0;
  let snapshotsFetched = 0;

  const pre2026Held = await computePre2026HeldIsins(db, options.userId);
  const allInstruments = await db.select().from(instruments);

  // 1. Resolve missing or ISIN-alias tickers (e.g. *.SG)
  for (const inst of allInstruments) {
    const needsTickerResolution =
      !inst.ticker ||
      inst.ticker.trim().length === 0 ||
      isIsinPrefixedAliasTicker(inst.ticker);

    if (needsTickerResolution) {
      try {
        const ticker = await resolveInstrumentTicker(db, provider, inst.isin);
        if (ticker && ticker !== inst.ticker) {
          tickersResolved += 1;
        } else if (!ticker) {
          warnings.push({
            isin: inst.isin,
            message: `Could not auto-resolve Yahoo Finance ticker for ${inst.isin}`,
          });
        }
      } catch (error) {
        warnings.push({
          isin: inst.isin,
          message:
            error instanceof Error
              ? error.message
              : `Ticker resolution failed for ${inst.isin}`,
        });
      }
    }
  }

  // 2. Fetch 2025-12-31 Snapshot Prices for pre-2026 Instruments
  const refreshedInstruments = await db.select().from(instruments);
  for (const inst of refreshedInstruments) {
    if (!pre2026Held.has(inst.isin)) {
      continue;
    }
    if (inst.snapshotPriceManual && inst.snapshotPrice2025Eur !== null) {
      continue;
    }
    if (inst.snapshotPrice2025Eur !== null) {
      continue;
    }

    try {
      const price = await fetchInstrumentSnapshotPrice(db, provider, inst.isin);
      if (price !== null) {
        snapshotsFetched += 1;
      } else {
        warnings.push({
          isin: inst.isin,
          message: `Missing 2025-12-31 Snapshot Price for pre-2026 Instrument ${inst.isin}`,
        });
      }
    } catch (error) {
      warnings.push({
        isin: inst.isin,
        message:
          error instanceof Error
            ? error.message
            : `Snapshot fetch failed for ${inst.isin}`,
      });
    }
  }

  // 3. Backfill missing ECB FX rates on non-EUR transactions
  const fxResult = await resolveMissingTransactionFxRates(db, provider, options.userId);
  for (const fail of fxResult.failed) {
    warnings.push({
      transactionId: fail.transactionId,
      message: fail.reason,
    });
  }

  // 4. Refresh current market prices in EUR
  const priceResult = await refreshCurrentPrices(db, provider, {
    asOfDate: options.asOfDate,
  });
  for (const fail of priceResult.failed) {
    warnings.push({
      isin: fail.isin,
      message: fail.reason,
    });
  }

  return {
    tickersResolved,
    snapshotsFetched,
    currentPricesUpdated: priceResult.updated,
    fxRatesBackfilled: fxResult.updated,
    warnings,
  };
}
