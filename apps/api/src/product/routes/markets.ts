import { Hono } from "hono";
import YahooFinance from "yahoo-finance2";
import type {
  FlagCode,
  MarketCategory,
  MarketNewsItem,
  MarketQuoteItem,
  MarketRegion,
} from "@product/contracts";

const REGION_INDICES: Array<{
  region: MarketRegion;
  symbol: string;
  name: string;
  flag: FlagCode;
}> = [
  { region: "BE", symbol: "^BFX", name: "BEL20 Index", flag: "BE" },
  { region: "BE", symbol: "ABI.BR", name: "AB InBev", flag: "BE" },
  { region: "BE", symbol: "ARGX.BR", name: "argenx", flag: "BE" },
  { region: "BE", symbol: "^AEX", name: "AEX Index", flag: "NL" },
  { region: "BE", symbol: "^FCHI", name: "CAC 40 Index", flag: "FR" },

  { region: "NA", symbol: "^GSPC", name: "S&P 500", flag: "US" },
  { region: "NA", symbol: "^NDX", name: "Nasdaq 100", flag: "US" },
  { region: "NA", symbol: "^DJI", name: "Dow Jones", flag: "US" },
  { region: "NA", symbol: "^RUT", name: "Russell 2000", flag: "US" },
  { region: "NA", symbol: "^GSPTSE", name: "S&P/TSX", flag: "CA" },

  { region: "EU", symbol: "^STOXX50E", name: "Euro Stoxx 50", flag: "EU" },
  { region: "EU", symbol: "^GDAXI", name: "DAX", flag: "DE" },
  { region: "EU", symbol: "^FTSE", name: "FTSE 100", flag: "GB" },
  { region: "EU", symbol: "^SSMI", name: "SMI", flag: "EU" },
  { region: "EU", symbol: "^IBEX", name: "IBEX 35", flag: "EU" },

  { region: "APAC", symbol: "^N225", name: "Nikkei 225", flag: "JP" },
  { region: "APAC", symbol: "^HSI", name: "Hang Seng", flag: "HK" },
  { region: "APAC", symbol: "^AXJO", name: "ASX 200", flag: "AU" },
  { region: "APAC", symbol: "^KS11", name: "KOSPI", flag: "KR" },
  { region: "APAC", symbol: "000001.SS", name: "Shanghai Composite", flag: "CN" },
];

const CATEGORY_ITEMS: Array<{
  category: MarketCategory;
  symbol: string;
  name: string;
  flag: FlagCode;
}> = [
  { category: "stocks", symbol: "AAPL", name: "Apple", flag: "US" },
  { category: "stocks", symbol: "MSFT", name: "Microsoft", flag: "US" },
  { category: "stocks", symbol: "NVDA", name: "Nvidia", flag: "US" },
  { category: "stocks", symbol: "ASML.AS", name: "ASML", flag: "NL" },
  { category: "stocks", symbol: "MC.PA", name: "LVMH", flag: "FR" },

  { category: "etfs", symbol: "IWDA.AS", name: "iShares Core MSCI World", flag: "GLOBAL" },
  { category: "etfs", symbol: "VWCE.DE", name: "Vanguard FTSE All-World", flag: "EU" },
  { category: "etfs", symbol: "CSPX.AS", name: "iShares Core S&P 500", flag: "US" },
  { category: "etfs", symbol: "EMIM.AS", name: "iShares Core MSCI EM", flag: "GLOBAL" },
  { category: "etfs", symbol: "SWRD.AS", name: "SPDR MSCI World", flag: "GLOBAL" },

  { category: "bonds", symbol: "^TNX", name: "US 10Y Treasury Yield", flag: "US" },
  { category: "bonds", symbol: "^TYX", name: "US 30Y Treasury Yield", flag: "US" },
  { category: "bonds", symbol: "^FVX", name: "US 5Y Treasury Yield", flag: "US" },
  { category: "bonds", symbol: "IEAG.AS", name: "iShares Euro Govt Bond", flag: "EU" },
  { category: "bonds", symbol: "EUNA.DE", name: "iShares Global Agg Bond", flag: "GLOBAL" },

  { category: "commodities", symbol: "GC=F", name: "Goud (Gold)", flag: "GLOBAL" },
  { category: "commodities", symbol: "SI=F", name: "Zilver (Silver)", flag: "GLOBAL" },
  { category: "commodities", symbol: "BZ=F", name: "Brent Olie", flag: "GLOBAL" },
  { category: "commodities", symbol: "EURUSD=X", name: "EUR / USD", flag: "EU" },
  { category: "commodities", symbol: "BTC-EUR", name: "Bitcoin (EUR)", flag: "GLOBAL" },
];

const TICKER_STRIP_SYMBOLS = [
  "^BFX",
  "^GDAXI",
  "^FCHI",
  "^FTSE",
  "^GSPC",
  "^NDX",
  "^DJI",
  "^N225",
  "^STOXX50E",
  "^AEX",
];

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function cleanSnippet(rawDesc: string, title: string, source: string): string {
  const decoded = decodeHtmlEntities(rawDesc);
  const stripped = decoded.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (!stripped || stripped === title || stripped === source) return "";
  if (stripped.startsWith(title)) {
    const rest = stripped.slice(title.length).replace(source, "").trim();
    return rest.length > 20 ? rest : "";
  }
  return stripped;
}

async function fetchBelgianFinanceNews(): Promise<MarketNewsItem[]> {
  try {
    const url =
      "https://news.google.com/rss/search?q=beurs+OR+aandelen+OR+ETF+Belgie&hl=nl&gl=BE&ceid=BE:nl";
    const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (!res.ok) return [];
    const xml = await res.text();
    const items: MarketNewsItem[] = [];
    const regex = /<item>([\s\S]*?)<\/item>/g;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(xml)) !== null && items.length < 8) {
      const b = m[1]!;
      const rawTitle =
        /<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/.exec(b)?.[1]?.trim() ?? "";
      const link = /<link>([\s\S]*?)<\/link>/.exec(b)?.[1]?.trim() ?? "";
      const pubDate = /<pubDate>([\s\S]*?)<\/pubDate>/.exec(b)?.[1]?.trim() ?? "";
      const source = decodeHtmlEntities(
        /<source[^>]*>([\s\S]*?)<\/source>/.exec(b)?.[1]?.trim() ?? "Beursnieuws"
      );
      const rawDesc =
        /<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/.exec(b)?.[1]?.trim() ??
        "";

      let title = decodeHtmlEntities(rawTitle);
      const suffix = ` - ${source}`;
      if (title.endsWith(suffix)) {
        title = title.slice(0, -suffix.length).trim();
      }
      const snippet = cleanSnippet(rawDesc, title, source);

      if (title && link) {
        items.push({ title, link, source, pubDate, snippet });
      }
    }
    return items;
  } catch {
    return [];
  }
}

interface QuoteData {
  price: number | null;
  changePct: number | null;
  currency: string;
  sparkline: number[];
}

let cachedPayload: {
  expiresAt: number;
  data: {
    indices: MarketQuoteItem[];
    categories: MarketQuoteItem[];
    tickerStrip: MarketQuoteItem[];
    news: MarketNewsItem[];
  };
} | null = null;

export function createMarketsRouter() {
  const app = new Hono();

  app.get("/markets", async (c) => {
    if (cachedPayload && Date.now() < cachedPayload.expiresAt) {
      return c.json(cachedPayload.data);
    }

    const yf = new YahooFinance({
      suppressNotices: ["yahooSurvey", "ripHistorical"],
    });

    const uniqueSymbols = Array.from(
      new Set([
        ...REGION_INDICES.map((i) => i.symbol),
        ...CATEGORY_ITEMS.map((c) => c.symbol),
      ])
    );

    const indexSymbolSet = new Set(REGION_INDICES.map((i) => i.symbol));
    const period1 = new Date(Date.now() - 5 * 86400 * 1000);

    const [quoteEntries, news] = await Promise.all([
      Promise.all(
        uniqueSymbols.map(async (symbol): Promise<[string, QuoteData]> => {
          try {
            const [q, chart] = await Promise.all([
              yf.quote(symbol),
              indexSymbolSet.has(symbol)
                ? yf.chart(symbol, { period1, interval: "1h" }).catch(() => null)
                : Promise.resolve(null),
            ]);

            const sparkline = (chart?.quotes ?? [])
              .map((pt) => pt.close)
              .filter((v): v is number => typeof v === "number" && Number.isFinite(v))
              .slice(-28);

            return [
              symbol,
              {
                price:
                  typeof q?.regularMarketPrice === "number"
                    ? q.regularMarketPrice
                    : null,
                changePct:
                  typeof q?.regularMarketChangePercent === "number"
                    ? Math.round(q.regularMarketChangePercent * 100) / 100
                    : null,
                currency: q?.currency ?? "EUR",
                sparkline,
              },
            ];
          } catch {
            return [
              symbol,
              { price: null, changePct: null, currency: "EUR", sparkline: [] },
            ];
          }
        })
      ),
      fetchBelgianFinanceNews(),
    ]);

    const quoteMap = new Map<string, QuoteData>(quoteEntries);

    const indices: MarketQuoteItem[] = REGION_INDICES.map((item) => {
      const q = quoteMap.get(item.symbol);
      return {
        region: item.region,
        symbol: item.symbol,
        name: item.name,
        flag: item.flag,
        price: q?.price ?? null,
        changePct: q?.changePct ?? null,
        currency: q?.currency ?? "EUR",
        sparkline: q?.sparkline ?? [],
      };
    });

    const categories: MarketQuoteItem[] = CATEGORY_ITEMS.map((item) => {
      const q = quoteMap.get(item.symbol);
      return {
        category: item.category,
        symbol: item.symbol,
        name: item.name,
        flag: item.flag,
        price: q?.price ?? null,
        changePct: q?.changePct ?? null,
        currency: q?.currency ?? "EUR",
        sparkline: q?.sparkline ?? [],
      };
    });

    const tickerStrip: MarketQuoteItem[] = TICKER_STRIP_SYMBOLS.map((sym) => {
      const meta = REGION_INDICES.find((i) => i.symbol === sym)!;
      const q = quoteMap.get(sym);
      return {
        symbol: sym,
        name: meta.name.replace(" Index", ""),
        flag: meta.flag,
        price: q?.price ?? null,
        changePct: q?.changePct ?? null,
        currency: q?.currency ?? "EUR",
        sparkline: [],
      };
    });

    const data = { indices, categories, tickerStrip, news };
    cachedPayload = {
      expiresAt: Date.now() + 60_000,
      data,
    };

    return c.json(data);
  });

  return app;
}
