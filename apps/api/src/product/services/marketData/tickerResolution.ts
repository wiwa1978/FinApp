import { eq } from "drizzle-orm";
import type { PlatformDb } from "@platform/platform-db";
import { instruments } from "@product/db";
import type { MarketDataProvider, TickerSearchCandidate } from "./types";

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
const OTHER_EUROPEAN_CODES = new Set([
  "LSE",
  "IOB",
  "EBS",
  "SWX",
  "STO",
  "CPH",
  "OSL",
]);

const PRIMARY_TRADED_QUOTE_TYPES = new Set(["EQUITY", "ETF"]);
const SECONDARY_QUOTE_TYPES = new Set([
  "MUTUALFUND",
  "CRYPTOCURRENCY",
  "INDEX",
]);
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

export function isIsinPrefixedAliasTicker(
  ticker: string | null | undefined
): boolean {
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
    await db
      .update(instruments)
      .set({
        ticker: best.symbol,
        updatedAt: now,
      })
      .where(eq(instruments.isin, isin));
  }

  return best.symbol;
}
