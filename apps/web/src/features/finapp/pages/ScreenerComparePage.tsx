"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowLeft,
  Loader2,
  Plus,
  Search,
  X,
} from "lucide-react";
import { finappFetch, finappHref } from "@/features/finapp/lib/api";
import { useApp } from "@/features/finapp/components/AppProvider";
import type {
  ScreenerChartRange,
  ScreenerChartResponse,
  ScreenerSearchResult,
  ScreenerStockDetail,
} from "@product/contracts";

const RANGES: readonly ScreenerChartRange[] = [
  "1W",
  "1M",
  "3M",
  "6M",
  "YTD",
  "1YR",
  "5YR",
  "10YR",
  "ALL",
];

const LINE_COLORS = [
  "#10b981", // emerald
  "#3b82f6", // blue
  "#f59e0b", // amber
  "#ec4899", // pink
  "#8b5cf6", // violet
];

const MAX_COMPARE = 5;

function currencySymbol(currency: string): string {
  switch (currency) {
    case "EUR":
      return "€";
    case "USD":
      return "$";
    case "GBP":
      return "£";
    default:
      return `${currency} `;
  }
}

function formatPrice(value: number | null, currency: string, isNl: boolean): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const formatted = new Intl.NumberFormat(isNl ? "nl-BE" : "en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
  return `${currencySymbol(currency)}${formatted}`;
}

function formatCompactNumber(value: number | null, currency?: string): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const prefix = currency ? currencySymbol(currency) : "";
  if (value >= 1e12) return `${prefix}${(value / 1e12).toFixed(2)}T`;
  if (value >= 1e9) return `${prefix}${(value / 1e9).toFixed(2)}B`;
  if (value >= 1e6) return `${prefix}${(value / 1e6).toFixed(2)}M`;
  if (value >= 1e3) return `${prefix}${(value / 1e3).toFixed(1)}K`;
  return `${prefix}${value.toFixed(0)}`;
}

function formatRatio(value: number | null, suffix = ""): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${value.toFixed(2)}${suffix}`;
}

export default function ScreenerComparePage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { locale } = useApp();
  const isNl = locale === "nl";

  const initialSymbols = useMemo(() => {
    const raw = searchParams.get("symbols") ?? "";
    const parsed = raw
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    return Array.from(new Set(parsed)).slice(0, MAX_COMPARE);
  }, [searchParams]);

  const [symbols, setSymbols] = useState<string[]>(initialSymbols);
  const [range, setRange] = useState<ScreenerChartRange>("1YR");

  const [detailsMap, setDetailsMap] = useState<Record<string, ScreenerStockDetail>>({});
  const [chartsMap, setChartsMap] = useState<Record<string, ScreenerChartResponse>>({});
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [loadingCharts, setLoadingCharts] = useState(false);

  // Add ticker search
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<ScreenerSearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  // Keep URL in sync when symbols change
  const updateSymbols = (next: string[]) => {
    const unique = Array.from(new Set(next.map((s) => s.trim().toUpperCase()).filter(Boolean))).slice(
      0,
      MAX_COMPARE,
    );
    setSymbols(unique);
    const qs = unique.length > 0 ? `?symbols=${encodeURIComponent(unique.join(","))}` : "";
    router.replace(finappHref(`/screener/compare${qs}`), { scroll: false });
  };

  useEffect(() => {
    setSymbols(initialSymbols);
  }, [initialSymbols]);

  // Fetch details for any missing symbols
  useEffect(() => {
    if (symbols.length === 0) return;
    const missing = symbols.filter((s) => !detailsMap[s]);
    if (missing.length === 0) return;

    let cancelled = false;
    async function load() {
      setLoadingDetails(true);
      try {
        const entries = await Promise.all(
          missing.map(async (sym) => {
            const res = await finappFetch(`/api/screener/stock/${encodeURIComponent(sym)}`);
            if (!res.ok) return null;
            return (await res.json()) as ScreenerStockDetail;
          }),
        );
        if (cancelled) return;
        setDetailsMap((prev) => {
          const next = { ...prev };
          for (const item of entries) {
            if (item) next[item.symbol] = item;
          }
          return next;
        });
      } finally {
        if (!cancelled) setLoadingDetails(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [symbols, detailsMap]);

  // Fetch charts for all selected symbols when symbols or range change
  useEffect(() => {
    if (symbols.length === 0) {
      setChartsMap({});
      return;
    }

    let cancelled = false;
    async function load() {
      setLoadingCharts(true);
      try {
        const entries = await Promise.all(
          symbols.map(async (sym) => {
            const res = await finappFetch(
              `/api/screener/stock/${encodeURIComponent(sym)}/chart?range=${range}`,
            );
            if (!res.ok) return null;
            return (await res.json()) as ScreenerChartResponse;
          }),
        );
        if (cancelled) return;
        const next: Record<string, ScreenerChartResponse> = {};
        for (const item of entries) {
          if (item) next[item.symbol] = item;
        }
        setChartsMap(next);
      } finally {
        if (!cancelled) setLoadingCharts(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [symbols, range]);

  // Live search for adding tickers
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        setSearching(true);
        const res = await finappFetch(`/api/screener/search?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = (await res.json()) as { results?: ScreenerSearchResult[] };
          setSearchResults(data.results ?? []);
        }
      } catch {
        // Ignore transient search errors
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  // Build normalized % return series aligned by date key
  const { chartData, periodReturns } = useMemo(() => {
    if (symbols.length === 0) {
      return {
        chartData: [] as Array<Record<string, string | number>>,
        periodReturns: {} as Record<string, number | null>,
      };
    }

    const useHourKey = range === "1W";
    const toKey = (ts: string) => (useHourKey ? ts.slice(0, 13) : ts.slice(0, 10));

    // Collect all date keys & base prices
    const dateSet = new Set<string>();
    const labelByKey = new Map<string, string>();
    const seriesBySymbol = new Map<string, Map<string, number>>();
    const baseBySymbol = new Map<string, number>();

    for (const sym of symbols) {
      const c = chartsMap[sym];
      if (!c || c.points.length === 0) continue;
      const firstClose = c.points[0]!.close;
      if (!firstClose || firstClose <= 0) continue;
      baseBySymbol.set(sym, firstClose);

      const map = new Map<string, number>();
      for (const pt of c.points) {
        const key = toKey(pt.timestamp);
        dateSet.add(key);
        if (!labelByKey.has(key)) labelByKey.set(key, pt.label);
        const pct = ((pt.close - firstClose) / firstClose) * 100;
        map.set(key, Math.round(pct * 100) / 100);
      }
      seriesBySymbol.set(sym, map);
    }

    const sortedKeys = Array.from(dateSet).sort();
    const lastKnown: Record<string, number> = {};
    const rows: Array<Record<string, string | number>> = [];

    for (const key of sortedKeys) {
      const row: Record<string, string | number> = {
        key,
        label: labelByKey.get(key) ?? key,
      };
      for (const sym of symbols) {
        const val = seriesBySymbol.get(sym)?.get(key);
        if (val !== undefined) {
          lastKnown[sym] = val;
          row[sym] = val;
        } else if (lastKnown[sym] !== undefined) {
          row[sym] = lastKnown[sym];
        }
      }
      rows.push(row);
    }

    const returns: Record<string, number | null> = {};
    for (const sym of symbols) {
      const c = chartsMap[sym];
      if (!c || c.points.length < 2) {
        returns[sym] = null;
      } else {
        const first = c.points[0]!.close;
        const last = c.points[c.points.length - 1]!.close;
        returns[sym] = first > 0 ? Math.round(((last - first) / first) * 10000) / 100 : null;
      }
    }

    return { chartData: rows, periodReturns: returns };
  }, [symbols, chartsMap, range]);

  const addSymbol = (sym: string) => {
    const clean = sym.trim().toUpperCase();
    if (!clean || symbols.includes(clean) || symbols.length >= MAX_COMPARE) return;
    updateSymbols([...symbols, clean]);
    setQuery("");
    setSearchResults([]);
  };

  const removeSymbol = (sym: string) => {
    updateSymbols(symbols.filter((s) => s !== sym));
  };

  const maxBelow1Y = useMemo(() => {
    const vals = symbols
      .map((s) => detailsMap[s]?.belowOneYearHighPct ?? null)
      .filter((v): v is number => v !== null);
    return vals.length > 0 ? Math.max(...vals) : null;
  }, [symbols, detailsMap]);

  const maxBelowAth = useMemo(() => {
    const vals = symbols
      .map((s) => detailsMap[s]?.belowAllTimeHighPct ?? null)
      .filter((v): v is number => v !== null);
    return vals.length > 0 ? Math.max(...vals) : null;
  }, [symbols, detailsMap]);

  return (
    <div className="space-y-6">
      {/* Back + Title */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href={finappHref("/screener")}
            className="inline-flex items-center gap-1.5 text-sm font-medium transition hover:opacity-80"
            style={{ color: "var(--app-text-muted)" }}
          >
            <ArrowLeft className="h-4 w-4" />
            {isNl ? "Terug naar Stock screener" : "Back to Stock screener"}
          </Link>
          <h1
            className="mt-2 text-2xl font-semibold tracking-tight"
            style={{ color: "var(--app-text)" }}
          >
            {isNl ? "Aandelen vergelijken" : "Compare stocks"}
          </h1>
          <p className="mt-0.5 text-sm" style={{ color: "var(--app-text-muted)" }}>
            {isNl
              ? "Vergelijk tot 5 aandelen op genormaliseerd rendement (%) en kerncijfers."
              : "Compare up to 5 stocks side-by-side on normalized performance (%) and key metrics."}
          </p>
        </div>
      </div>

      {/* Selected Chips + Add Stock Search */}
      <div
        className="rounded-xl border p-4 space-y-3"
        style={{
          backgroundColor: "var(--app-surface)",
          borderColor: "var(--app-border)",
        }}
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {symbols.length === 0 ? (
              <span className="text-sm" style={{ color: "var(--app-text-muted)" }}>
                {isNl
                  ? "Voeg minstens 2 aandelen toe om te vergelijken."
                  : "Add at least 2 stocks to compare."}
              </span>
            ) : (
              symbols.map((sym, idx) => {
                const color = LINE_COLORS[idx % LINE_COLORS.length]!;
                const ret = periodReturns[sym];
                return (
                  <div
                    key={sym}
                    className="inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium"
                    style={{
                      borderColor: "var(--app-border)",
                      backgroundColor: "var(--app-bg)",
                      color: "var(--app-text)",
                    }}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    <span className="font-mono font-semibold">{sym}</span>
                    {detailsMap[sym]?.company && (
                      <span className="hidden sm:inline" style={{ color: "var(--app-text-muted)" }}>
                        {detailsMap[sym]!.company}
                      </span>
                    )}
                    {ret !== null && ret !== undefined && (
                      <span
                        className={`font-mono font-semibold ${
                          ret >= 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {ret >= 0 ? "+" : ""}
                        {ret.toFixed(1)}%
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => removeSymbol(sym)}
                      className="rounded p-0.5 text-slate-400 hover:text-rose-500"
                      title={isNl ? "Verwijderen" : "Remove"}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* Search to add up to 5 */}
          {symbols.length < MAX_COMPARE && (
            <div className="relative w-full max-w-xs">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (query.trim()) addSymbol(query.trim());
                }}
                className="flex items-center gap-1.5"
              >
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
                    style={{ color: "var(--app-text-muted)" }}
                  />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      isNl ? "Aandeel toevoegen..." : "Add ticker to compare..."
                    }
                    className="w-full rounded-lg border py-1.5 pl-8 pr-2.5 text-xs outline-none focus:ring-2 focus:ring-emerald-500/40"
                    style={{
                      backgroundColor: "var(--app-bg)",
                      borderColor: "var(--app-border)",
                      color: "var(--app-text)",
                    }}
                  />
                </div>
                <button
                  type="submit"
                  disabled={!query.trim()}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {isNl ? "Toevoegen" : "Add"}
                </button>
              </form>

              {(searchResults.length > 0 || searching) && query.trim().length >= 2 && (
                <div
                  className="absolute left-0 right-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-lg border shadow-lg"
                  style={{
                    backgroundColor: "var(--app-surface)",
                    borderColor: "var(--app-border)",
                  }}
                >
                  {searching && (
                    <div
                      className="flex items-center gap-2 px-3 py-2 text-xs"
                      style={{ color: "var(--app-text-muted)" }}
                    >
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {isNl ? "Zoeken..." : "Searching..."}
                    </div>
                  )}
                  {searchResults.map((res) => (
                    <button
                      key={res.symbol}
                      type="button"
                      onClick={() => addSymbol(res.symbol)}
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-xs transition hover:bg-emerald-500/10"
                    >
                      <div>
                        <span className="font-semibold" style={{ color: "var(--app-text)" }}>
                          {res.symbol}
                        </span>
                        <span className="ml-2" style={{ color: "var(--app-text-muted)" }}>
                          {res.company}
                        </span>
                      </div>
                      <span style={{ color: "var(--app-text-muted)" }}>
                        {res.exchange}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Normalized Performance Chart */}
      <div
        className="rounded-xl border p-5 space-y-4"
        style={{
          backgroundColor: "var(--app-surface)",
          borderColor: "var(--app-border)",
        }}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold" style={{ color: "var(--app-text)" }}>
              {isNl ? "Genormaliseerd rendement (%)" : "Normalized Performance (%)"}
            </h2>
            <p className="text-xs" style={{ color: "var(--app-text-muted)" }}>
              {isNl
                ? `Procentuele koersontwikkeling vanaf het begin van de periode (${range})`
                : `Percentage return from start of selected period (${range})`}
            </p>
          </div>

          <div
            className="inline-flex flex-wrap overflow-hidden rounded-lg border"
            style={{ borderColor: "var(--app-border)" }}
          >
            {RANGES.map((r) => {
              const active = range === r;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`px-2.5 py-1.5 font-mono text-xs font-semibold transition ${
                    active
                      ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                      : "hover:bg-black/5 dark:hover:bg-white/5"
                  }`}
                  style={active ? undefined : { color: "var(--app-text)" }}
                >
                  {r}
                </button>
              );
            })}
          </div>
        </div>

        <div className="h-[340px] w-full">
          {symbols.length === 0 ? (
            <div
              className="flex h-full items-center justify-center text-sm"
              style={{ color: "var(--app-text-muted)" }}
            >
              {isNl
                ? "Selecteer of voeg aandelen toe om de grafiek te tonen."
                : "Select or add stocks above to view the comparison chart."}
            </div>
          ) : loadingCharts ? (
            <div
              className="flex h-full items-center justify-center gap-2 text-sm"
              style={{ color: "var(--app-text-muted)" }}
            >
              <Loader2 className="h-5 w-5 animate-spin text-emerald-500" />
              {isNl ? "Grafieken vergelijken..." : "Loading comparison chart..."}
            </div>
          ) : chartData.length === 0 ? (
            <div
              className="flex h-full items-center justify-center text-sm"
              style={{ color: "var(--app-text-muted)" }}
            >
              {isNl
                ? "Geen koersdata beschikbaar voor deze selectie."
                : "No chart data available for this selection."}
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chartData}
                margin={{ top: 12, right: 16, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.14} />
                <XAxis
                  dataKey="label"
                  minTickGap={42}
                  tick={{ fontSize: 11, fill: "currentColor", opacity: 0.65 }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(0)}%`}
                  tick={{ fontSize: 11, fill: "currentColor", opacity: 0.65 }}
                  tickLine={false}
                  width={56}
                />
                <ReferenceLine y={0} stroke="currentColor" strokeDasharray="4 4" opacity={0.45} />
                <Tooltip
                  formatter={(value, name) => {
                    const num = typeof value === "number" ? value : Number(value);
                    const formatted = `${num >= 0 ? "+" : ""}${num.toFixed(2)}%`;
                    return [formatted, String(name)];
                  }}
                  contentStyle={{
                    backgroundColor: "var(--app-surface)",
                    borderColor: "var(--app-border)",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                {symbols.map((sym, idx) => (
                  <Line
                    key={sym}
                    type="monotone"
                    dataKey={sym}
                    stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Side-by-Side Comparison Table */}
      {symbols.length > 0 && (
        <div
          className="overflow-hidden rounded-xl border"
          style={{
            backgroundColor: "var(--app-surface)",
            borderColor: "var(--app-border)",
          }}
        >
          <div
            className="flex items-center justify-between border-b px-5 py-3.5"
            style={{ borderColor: "var(--app-border)" }}
          >
            <h2 className="text-sm font-semibold" style={{ color: "var(--app-text)" }}>
              {isNl ? "Kerncijfers naast elkaar" : "Side-by-Side Metrics"}
            </h2>
            {loadingDetails && (
              <Loader2 className="h-4 w-4 animate-spin text-emerald-500" />
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr
                  className="border-b text-left text-xs font-semibold uppercase tracking-wider"
                  style={{
                    borderColor: "var(--app-border)",
                    backgroundColor: "var(--app-bg)",
                    color: "var(--app-text-muted)",
                  }}
                >
                  <th className="px-4 py-3">{isNl ? "Kenmerk" : "Metric"}</th>
                  {symbols.map((sym, idx) => (
                    <th key={sym} className="px-4 py-3 text-right">
                      <Link
                        href={finappHref(`/screener/stock?symbol=${encodeURIComponent(sym)}`)}
                        className="inline-flex items-center gap-1.5 hover:underline"
                        style={{ color: "var(--app-text)" }}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: LINE_COLORS[idx % LINE_COLORS.length] }}
                        />
                        {sym}
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--app-border)" }}>
                {[
                  {
                    label: isNl ? "Bedrijf" : "Company",
                    render: (d?: ScreenerStockDetail) => d?.company ?? "—",
                  },
                  {
                    label: isNl ? "Koers" : "Close / Price",
                    render: (d?: ScreenerStockDetail) =>
                      d ? formatPrice(d.price, d.currency, isNl) : "—",
                  },
                  {
                    label: isNl ? "1-jaars hoog" : "1-year high",
                    render: (d?: ScreenerStockDetail) =>
                      d ? formatPrice(d.oneYearHigh, d.currency, isNl) : "—",
                  },
                  {
                    label: "All Time High",
                    render: (d?: ScreenerStockDetail) =>
                      d ? formatPrice(d.allTimeHigh, d.currency, isNl) : "—",
                  },
                  {
                    label: isNl ? "Onder 1J hoog" : "Below 1Y high",
                    render: (d?: ScreenerStockDetail) =>
                      d?.belowOneYearHighPct !== null && d?.belowOneYearHighPct !== undefined
                        ? `${d.belowOneYearHighPct.toFixed(1)}%`
                        : "—",
                    highlight: (d?: ScreenerStockDetail) =>
                      maxBelow1Y !== null && d?.belowOneYearHighPct === maxBelow1Y,
                  },
                  {
                    label: isNl ? "Onder ATH" : "Below ATH",
                    render: (d?: ScreenerStockDetail) =>
                      d?.belowAllTimeHighPct !== null && d?.belowAllTimeHighPct !== undefined
                        ? `${d.belowAllTimeHighPct.toFixed(1)}%`
                        : "—",
                    highlight: (d?: ScreenerStockDetail) =>
                      maxBelowAth !== null && d?.belowAllTimeHighPct === maxBelowAth,
                  },
                  {
                    label: isNl ? "Marktkapitalisatie" : "Market Cap",
                    render: (d?: ScreenerStockDetail) =>
                      d ? formatCompactNumber(d.marketCap, d.currency) : "—",
                  },
                  {
                    label: "P/E (TTM)",
                    render: (d?: ScreenerStockDetail) =>
                      d ? formatRatio(d.trailingPE) : "—",
                  },
                  {
                    label: "Forward P/E",
                    render: (d?: ScreenerStockDetail) =>
                      d ? formatRatio(d.forwardPE) : "—",
                  },
                  {
                    label: isNl ? "Dividendrendement" : "Dividend Yield",
                    render: (d?: ScreenerStockDetail) =>
                      d?.dividendYieldPct !== null && d?.dividendYieldPct !== undefined
                        ? `${d.dividendYieldPct.toFixed(2)}%`
                        : "—",
                  },
                  {
                    label: "Beta",
                    render: (d?: ScreenerStockDetail) => (d ? formatRatio(d.beta) : "—"),
                  },
                  {
                    label: "50D Average",
                    render: (d?: ScreenerStockDetail) =>
                      d ? formatPrice(d.fiftyDayAverage, d.currency, isNl) : "—",
                  },
                  {
                    label: "200D Average",
                    render: (d?: ScreenerStockDetail) =>
                      d ? formatPrice(d.twoHundredDayAverage, d.currency, isNl) : "—",
                  },
                  {
                    label: "Sector",
                    render: (d?: ScreenerStockDetail) => d?.sector ?? "—",
                  },
                ].map((metric) => (
                  <tr key={metric.label} style={{ borderColor: "var(--app-border)" }}>
                    <td
                      className="px-4 py-2.5 text-xs font-medium"
                      style={{ color: "var(--app-text-muted)" }}
                    >
                      {metric.label}
                    </td>
                    {symbols.map((sym) => {
                      const d = detailsMap[sym];
                      const isHi = metric.highlight?.(d) ?? false;
                      return (
                        <td
                          key={sym}
                          className={`px-4 py-2.5 text-right tabular-nums ${
                            isHi
                              ? "bg-emerald-500/15 font-semibold text-emerald-700 dark:text-emerald-300"
                              : ""
                          }`}
                          style={isHi ? undefined : { color: "var(--app-text)" }}
                        >
                          {metric.render(d)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
