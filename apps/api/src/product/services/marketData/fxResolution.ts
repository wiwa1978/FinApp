import { and, eq, inArray, isNull, lte, ne, or } from "drizzle-orm";
import type { PlatformDb } from "@platform/platform-db";
import { accounts, fxRatesCache, transactions } from "@product/db";
import type { FxBackfillResult, MarketDataProvider } from "./types";

export function roundTo(value: number, decimals: number): number {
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
  if (
    !fetched ||
    !Number.isFinite(fetched.rateToEur) ||
    fetched.rateToEur <= 0
  ) {
    return null;
  }

  const now = new Date().toISOString();
  await db
    .insert(fxRatesCache)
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

    const rate = await resolveFxRateToEur(
      db,
      provider,
      tx.date,
      lookupCurrency
    );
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

    await db
      .update(transactions)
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
