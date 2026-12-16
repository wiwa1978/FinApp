import YahooFinance from "yahoo-finance2";
import type {
  EcbFxRateQuote,
  HistoricalCloseQuote,
  LatestMarketQuote,
  MarketDataProvider,
  TickerSearchCandidate,
} from "./types";

const PREFERRED_EURONEXT_SUFFIXES = new Set([".BR", ".AS", ".PA", ".DE"]);
const ISIN_ALIAS_RE = /^[A-Z]{2}[A-Z0-9]{10}\./i;
const NAME_NOISE_TOKENS = new Set([
  "etf",
  "ucits",
  "plc",
  "usd",
  "eur",
  "gbp",
  "chf",
  "acc",
  "dist",
  "dis",
  "inc",
  "hedged",
  "unhedged",
  "fund",
  "funds",
  "trust",
  "etfs",
  "iii",
  "ii",
  "iv",
  "v",
  "a",
  "b",
  "c",
  "r",
  "e",
]);

function getSymbolSuffix(symbol: string): string {
  const dot = symbol.lastIndexOf(".");
  return dot >= 0 ? symbol.slice(dot).toUpperCase() : "";
}

function getBaseSymbol(symbol: string): string {
  const dot = symbol.indexOf(".");
  return (dot >= 0 ? symbol.slice(0, dot) : symbol).trim().toUpperCase();
}

function extractNameTokens(name: string | undefined): string[] {
  if (!name) return [];
  return name
    .toLowerCase()
    .replace(/s&p/g, "sp500ref")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((t) => t.length > 0 && !NAME_NOISE_TOKENS.has(t));
}

function hasWord(name: string | undefined, pattern: RegExp): boolean {
  return Boolean(name && pattern.test(name));
}

export function buildEuronextNameQuery(name: string | undefined): string | null {
  if (!name) return null;
  const cleaned = name
    .replace(/\b(USD|EUR|GBP|CHF)\b/gi, " ")
    .replace(/\((Acc|Dist|Dis|Inc)\)/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  const words = cleaned.split(" ").slice(0, 6).join(" ").trim();
  return words.length >= 6 ? words : null;
}

export function isMatchingEuronextSibling(
  primary: TickerSearchCandidate,
  candidate: TickerSearchCandidate
): boolean {
  const suffix = getSymbolSuffix(candidate.symbol);
  if (!PREFERRED_EURONEXT_SUFFIXES.has(suffix)) return false;
  if (ISIN_ALIAS_RE.test(candidate.symbol.trim())) return false;

  if (
    primary.quoteType &&
    candidate.quoteType &&
    primary.quoteType.toUpperCase() !== candidate.quoteType.toUpperCase()
  ) {
    return false;
  }

  // Fast-path: identical base ticker on a preferred EUR Euronext/XETRA exchange
  if (getBaseSymbol(primary.symbol) === getBaseSymbol(candidate.symbol)) {
    return true;
  }

  const primaryName = primary.longName || primary.shortName;
  const candidateName = candidate.longName || candidate.shortName;
  if (!primaryName || !candidateName) return false;

  // Guard against mixing Acc vs Dist or Hedged vs Unhedged share classes
  const primaryDist = hasWord(primaryName, /\b(dist|dis|inc|distributing)\b/i);
  const candidateDist = hasWord(candidateName, /\b(dist|dis|inc|distributing)\b/i);
  const primaryAcc = hasWord(primaryName, /\b(acc|accumulating)\b/i);
  const candidateAcc = hasWord(candidateName, /\b(acc|accumulating)\b/i);
  if (primaryAcc && candidateDist) return false;
  if (primaryDist && candidateAcc) return false;

  const primaryHedged = hasWord(primaryName, /\bhedged\b/i);
  const candidateHedged = hasWord(candidateName, /\bhedged\b/i);
  if (primaryHedged !== candidateHedged) return false;

  const primaryTokens = extractNameTokens(primaryName);
  const candidateTokenSet = new Set(extractNameTokens(candidateName));
  if (primaryTokens.length < 2 || candidateTokenSet.size < 2) return false;

  // Issuer/leading token must match
  if (!candidateTokenSet.has(primaryTokens[0]!)) return false;

  const matched = primaryTokens.filter((t) => candidateTokenSet.has(t)).length;
  return matched >= 2 && matched / primaryTokens.length >= 0.75;
}

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const d = new Date(`${isoDate}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

/**
 * Parses ECB Data Portal CSV response (EXR/D.{CCY}.EUR.SP00.A) and returns the
 * latest valid reference rate on or before `targetDate`.
 * ECB publishes foreign currency units per 1 EUR, so `rateToEur = 1 / obsValue`.
 */
export function parseEcbCsvRate(
  csvText: string,
  targetDate: string,
  currency: string
): EcbFxRateQuote | null {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length < 2) return null;

  const headers = lines[0]!.split(",").map((h) => h.trim().replace(/^"|"$/g, ""));
  const timeIdx = headers.indexOf("TIME_PERIOD");
  const valueIdx = headers.indexOf("OBS_VALUE");
  if (timeIdx < 0 || valueIdx < 0) return null;

  let bestDate = "";
  let bestRate: number | null = null;

  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i]!.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    const obsDate = cols[timeIdx] ?? "";
    const rawValue = cols[valueIdx] ?? "";
    if (!obsDate || obsDate > targetDate) continue;

    const foreignPerEur = Number.parseFloat(rawValue);
    if (!Number.isFinite(foreignPerEur) || foreignPerEur <= 0) continue;

    if (obsDate >= bestDate) {
      bestDate = obsDate;
      bestRate = 1 / foreignPerEur;
    }
  }

  if (bestRate === null || !bestDate) return null;

  return {
    date: bestDate,
    currency: currency.toUpperCase(),
    rateToEur: bestRate,
  };
}

export interface LiveProviderOptions {
  fetchFn?: typeof fetch;
}

export function createLiveMarketDataProvider(
  options: LiveProviderOptions = {}
): MarketDataProvider {
  const fetchFn = options.fetchFn ?? fetch;
  let yfClient: InstanceType<typeof YahooFinance> | null = null;

  function getYahooClient(): InstanceType<typeof YahooFinance> {
    if (!yfClient) {
      yfClient = new YahooFinance({
        suppressNotices: ["yahooSurvey", "ripHistorical"],
      });
    }
    return yfClient;
  }

  return {
    async searchByIsin(isin: string): Promise<TickerSearchCandidate[]> {
      const yf = getYahooClient();

      const result = await yf.search(isin, {
        quotesCount: 10,
        newsCount: 0,
      });

      const mapQuotes = (
        quotes: typeof result.quotes
      ): TickerSearchCandidate[] => {
        const mapped: TickerSearchCandidate[] = [];
        for (const quote of quotes) {
          if (!quote.isYahooFinance) continue;
          if (!quote.symbol || !quote.exchange) continue;
          mapped.push({
            symbol: quote.symbol,
            exchange: quote.exchange,
            quoteType: "quoteType" in quote ? String(quote.quoteType) : undefined,
            shortName:
              "shortname" in quote && typeof quote.shortname === "string"
                ? quote.shortname
                : undefined,
            longName:
              "longname" in quote && typeof quote.longname === "string"
                ? quote.longname
                : undefined,
            score: typeof quote.score === "number" ? quote.score : undefined,
          });
        }
        return mapped;
      };

      const candidates = mapQuotes(result.quotes);
      const seenSymbols = new Set(
        candidates.map((c) => c.symbol.trim().toUpperCase())
      );

      // Yahoo's ISIN search often returns only a single exchange listing (e.g. IWDA.L or CSSPX.MI).
      // When no Euronext EUR (.BR / .AS / .PA) listing is returned yet, expand safely using the
      // ISIN-verified primary candidate's base symbol and name to find EUR Euronext siblings.
      const hasPreferredEuronext = candidates.some((c) => {
        const suffix = getSymbolSuffix(c.symbol);
        return suffix === ".BR" || suffix === ".AS" || suffix === ".PA";
      });

      const primary = candidates.find(
        (c) => !ISIN_ALIAS_RE.test(c.symbol.trim())
      );

      if (!hasPreferredEuronext && primary) {
        const addMatches = (extra: TickerSearchCandidate[]) => {
          for (const cand of extra) {
            const key = cand.symbol.trim().toUpperCase();
            if (seenSymbols.has(key)) continue;
            if (!isMatchingEuronextSibling(primary, cand)) continue;
            seenSymbols.add(key);
            candidates.push(cand);
          }
        };

        const baseSym = getBaseSymbol(primary.symbol);
        if (baseSym.length >= 2) {
          try {
            const baseRes = await yf.search(baseSym, {
              quotesCount: 10,
              newsCount: 0,
            });
            addMatches(mapQuotes(baseRes.quotes));
          } catch {
            // Non-fatal: keep ISIN candidates
          }
        }

        const stillNeedsEuronext = !candidates.some((c) => {
          const suffix = getSymbolSuffix(c.symbol);
          return suffix === ".BR" || suffix === ".AS" || suffix === ".PA";
        });

        if (stillNeedsEuronext) {
          const nameQuery = buildEuronextNameQuery(
            primary.longName || primary.shortName
          );
          if (nameQuery) {
            try {
              const nameRes = await yf.search(nameQuery, {
                quotesCount: 10,
                newsCount: 0,
              });
              addMatches(mapQuotes(nameRes.quotes));
            } catch {
              // Non-fatal: keep ISIN candidates
            }
          }
        }
      }

      return candidates;
    },

    async getHistoricalClose(
      ticker: string,
      onOrBeforeDate: string
    ): Promise<HistoricalCloseQuote | null> {
      const yf = getYahooClient();
      const period1 = shiftIsoDate(onOrBeforeDate, -14);
      const period2 = shiftIsoDate(onOrBeforeDate, 2);

      const chart = await yf.chart(ticker, {
        period1,
        period2,
        interval: "1d",
      });

      const currency = chart.meta?.currency ?? "EUR";
      let latestBar: { date: string; close: number } | null = null;

      for (const bar of chart.quotes) {
        if (bar.close === null || bar.close === undefined || !Number.isFinite(bar.close)) {
          continue;
        }
        const barDate =
          bar.date instanceof Date
            ? bar.date.toISOString().slice(0, 10)
            : String(bar.date).slice(0, 10);

        if (barDate > onOrBeforeDate) continue;
        if (!latestBar || barDate >= latestBar.date) {
          latestBar = { date: barDate, close: bar.close };
        }
      }

      if (!latestBar) return null;

      return {
        date: latestBar.date,
        close: latestBar.close,
        currency,
      };
    },

    async getLatestQuote(ticker: string): Promise<LatestMarketQuote | null> {
      const yf = getYahooClient();
      const quote = await yf.quote(ticker);
      if (!quote) return null;

      const price = quote.regularMarketPrice;
      if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) {
        return null;
      }

      const quotedAt =
        quote.regularMarketTime instanceof Date
          ? quote.regularMarketTime.toISOString()
          : new Date().toISOString();

      return {
        price,
        currency: quote.currency ?? "EUR",
        quotedAt,
      };
    },

    async getEcbRateToEur(
      date: string,
      currency: string
    ): Promise<EcbFxRateQuote | null> {
      const normalized = currency.trim().toUpperCase();
      if (normalized === "EUR") {
        return { date, currency: "EUR", rateToEur: 1 };
      }

      const startPeriod = shiftIsoDate(date, -10);
      const url =
        `https://data-api.ecb.europa.eu/service/data/EXR/D.${encodeURIComponent(normalized)}.EUR.SP00.A` +
        `?startPeriod=${encodeURIComponent(startPeriod)}&endPeriod=${encodeURIComponent(date)}&format=csvdata`;

      const response = await fetchFn(url, {
        headers: {
          Accept: "text/csv",
        },
      });

      if (!response.ok) {
        return null;
      }

      const csvText = await response.text();
      return parseEcbCsvRate(csvText, date, normalized);
    },
  };
}
