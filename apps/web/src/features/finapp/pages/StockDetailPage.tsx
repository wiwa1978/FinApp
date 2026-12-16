"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowLeft,
  ExternalLink,
  Loader2,
  Scissors,
  Star,
} from "lucide-react";
import { finappFetch, finappHref } from "@/features/finapp/lib/api";
import { useApp } from "@/features/finapp/components/AppProvider";
import { useWatchlistToggle } from "@/features/finapp/hooks/useWatchlistToggle";
import { StockFundamentalsSection } from "@/features/finapp/components/screener/StockFundamentalsSection";
import type {
  ScreenerChartRange,
  ScreenerChartResponse,
  ScreenerSplitEvent,
  ScreenerStockDetail,
} from "@product/contracts";

const RANGES: readonly ScreenerChartRange[] = [
  "1D",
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

export default function StockDetailPage() {
  const searchParams = useSearchParams();
  const symbol = (searchParams.get("symbol") ?? "").trim().toUpperCase();
  const { locale } = useApp();
  const isNl = locale === "nl";
  const { isStarred, togglingSymbol, toggleWatchlist } = useWatchlistToggle();

  const [detail, setDetail] = useState<ScreenerStockDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(true);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [range, setRange] = useState<ScreenerChartRange>("1D");
  const [showSplits, setShowSplits] = useState(false);
  const [chart, setChart] = useState<ScreenerChartResponse | null>(null);
  const [chartLoading, setChartLoading] = useState(true);

  useEffect(() => {
    if (!symbol) {
      setDetailLoading(false);
      setDetailError(isNl ? "Geen ticker opgegeven." : "No ticker symbol specified.");
      return;
    }

    let cancelled = false;
    async function loadDetail() {
      try {
        setDetailLoading(true);
        setDetailError(null);
        const res = await finappFetch(
          `/api/screener/stock/${encodeURIComponent(symbol)}`,
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as ScreenerStockDetail;
        if (!cancelled) setDetail(data);
      } catch (err) {
        if (!cancelled) {
          setDetailError(
            err instanceof Error ? err.message : "Failed to load stock details",
          );
        }
      } finally {
        if (!cancelled) setDetailLoading(false);
      }
    }
    void loadDetail();
    return () => {
      cancelled = true;
    };
  }, [symbol, isNl]);

  useEffect(() => {
    if (!symbol) return;
    let cancelled = false;
    async function loadChart() {
      try {
        setChartLoading(true);
        const res = await finappFetch(
          `/api/screener/stock/${encodeURIComponent(symbol)}/chart?range=${range}`,
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as ScreenerChartResponse;
        if (!cancelled) setChart(data);
      } catch {
        if (!cancelled) setChart(null);
      } finally {
        if (!cancelled) setChartLoading(false);
      }
    }
    void loadChart();
    return () => {
      cancelled = true;
    };
  }, [symbol, range]);

  const points = useMemo(() => chart?.points ?? [], [chart]);
  const currency = detail?.currency ?? chart?.currency ?? "USD";

  const chartStats = useMemo(() => {
    if (points.length === 0) {
      return {
        isPositive: true,
        lastClose: detail?.price ?? null,
        refPrice: chart?.referencePrice ?? null,
        periodChange: null as number | null,
        periodChangePct: null as number | null,
        yMin: 0,
        yMax: 100,
      };
    }

    const closes = points.map((p) => p.close);
    const lastClose = closes[closes.length - 1]!;
    const refPrice = chart?.referencePrice ?? closes[0]!;
    const periodChange = Math.round((lastClose - refPrice) * 100) / 100;
    const periodChangePct =
      refPrice > 0 ? Math.round(((lastClose - refPrice) / refPrice) * 10000) / 100 : null;
    const isPositive = lastClose >= refPrice;

    const minVal = Math.min(...closes, refPrice);
    const maxVal = Math.max(...closes, refPrice);
    const pad = Math.max((maxVal - minVal) * 0.08, maxVal * 0.005);

    return {
      isPositive,
      lastClose,
      refPrice,
      periodChange,
      periodChangePct,
      yMin: Math.max(0, minVal - pad),
      yMax: maxVal + pad,
    };
  }, [points, chart, detail]);

  const splitMarkers = useMemo(() => {
    if (!showSplits || points.length === 0) return [];
    const splits = chart?.splits ?? detail?.splits ?? [];
    if (splits.length === 0) return [];

    const firstDate = points[0]!.timestamp.slice(0, 10);
    const lastDate = points[points.length - 1]!.timestamp.slice(0, 10);

    const matched: Array<ScreenerSplitEvent & { label: string }> = [];
    for (const sp of splits) {
      if (sp.date < firstDate || sp.date > lastDate) continue;
      const closest = points.find((pt) => pt.timestamp.slice(0, 10) >= sp.date);
      if (closest) {
        matched.push({ ...sp, label: closest.label });
      }
    }
    return matched;
  }, [showSplits, points, chart, detail]);

  const strokeColor = chartStats.isPositive ? "#16a34a" : "#c2410c";
  const gradientId = `priceGrad-${symbol || "stock"}`;

  const rangePositionPct = useMemo(() => {
    if (
      detail?.price === null ||
      detail?.oneYearLow === null ||
      detail?.oneYearHigh === null ||
      !detail
    ) {
      return null;
    }
    const span = detail.oneYearHigh - detail.oneYearLow;
    if (span <= 0) return null;
    return Math.min(100, Math.max(0, ((detail.price - detail.oneYearLow) / span) * 100));
  }, [detail]);

  return (
    <div className="space-y-6">
      {/* Back navigation */}
      <div>
        <Link
          href={finappHref("/screener")}
          className="inline-flex items-center gap-1.5 text-sm font-medium transition hover:opacity-80"
          style={{ color: "var(--app-text-muted)" }}
        >
          <ArrowLeft className="h-4 w-4" />
          {isNl ? "Terug naar Stock screener" : "Back to Stock screener"}
        </Link>
      </div>

      {detailLoading ? (
        <div
          className="flex items-center justify-center gap-2 rounded-xl border py-20 text-sm"
          style={{
            backgroundColor: "var(--app-surface)",
            borderColor: "var(--app-border)",
            color: "var(--app-text-muted)",
          }}
        >
          <Loader2 className="h-5 w-5 animate-spin text-emerald-500" />
          {isNl ? "Bedrijfsgegevens laden..." : "Loading company details..."}
        </div>
      ) : detailError || !detail ? (
        <div
          className="rounded-xl border p-8 text-center text-sm text-rose-500"
          style={{
            backgroundColor: "var(--app-surface)",
            borderColor: "var(--app-border)",
          }}
        >
          {detailError ?? "Stock not found"}
        </div>
      ) : (
        <>
          {/* Company Header */}
          <div
            className="rounded-xl border p-5"
            style={{
              backgroundColor: "var(--app-surface)",
              borderColor: "var(--app-border)",
            }}
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void toggleWatchlist(detail.symbol, detail.company)}
                    disabled={togglingSymbol === detail.symbol.toUpperCase()}
                    title={
                      isStarred(detail.symbol)
                        ? isNl
                          ? "Verwijderen uit volglijst"
                          : "Remove from watchlist"
                        : isNl
                          ? "Toevoegen aan volglijst"
                          : "Add to watchlist"
                    }
                    className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition hover:opacity-85 disabled:opacity-50"
                    style={{
                      borderColor: "var(--app-border)",
                      backgroundColor: "var(--app-bg)",
                      color: "var(--app-text)",
                    }}
                  >
                    {togglingSymbol === detail.symbol.toUpperCase() ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                    ) : (
                      <Star
                        className={`h-3.5 w-3.5 ${
                          isStarred(detail.symbol)
                            ? "fill-amber-400 text-amber-400"
                            : "text-slate-400"
                        }`}
                      />
                    )}
                    {isStarred(detail.symbol)
                      ? isNl
                        ? "In volglijst"
                        : "Watchlisted"
                      : isNl
                        ? "Volgen"
                        : "Watchlist"}
                  </button>
                  <span className="rounded-md bg-emerald-500/15 px-2.5 py-1 font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    {detail.symbol}
                  </span>
                  {detail.exchange && (
                    <span
                      className="rounded-md border px-2 py-0.5 text-xs"
                      style={{
                        borderColor: "var(--app-border)",
                        color: "var(--app-text-muted)",
                      }}
                    >
                      {detail.exchange}
                    </span>
                  )}
                  {detail.sector && (
                    <span
                      className="rounded-md border px-2 py-0.5 text-xs"
                      style={{
                        borderColor: "var(--app-border)",
                        color: "var(--app-text-muted)",
                      }}
                    >
                      {detail.sector}
                    </span>
                  )}
                </div>

                <h1
                  className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl"
                  style={{ color: "var(--app-text)" }}
                >
                  {detail.company}
                </h1>
                {detail.industry && (
                  <p className="mt-0.5 text-sm" style={{ color: "var(--app-text-muted)" }}>
                    {detail.industry}
                    {detail.country ? ` · ${detail.country}` : ""}
                  </p>
                )}
              </div>

              <div className="sm:text-right">
                <div
                  className="text-3xl font-bold tabular-nums tracking-tight"
                  style={{ color: "var(--app-text)" }}
                >
                  {formatPrice(detail.price, currency, isNl)}
                </div>
                {chartStats.periodChange !== null && chartStats.periodChangePct !== null ? (
                  <div
                    className={`mt-1 text-sm font-semibold tabular-nums ${
                      chartStats.isPositive ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {chartStats.periodChange >= 0 ? "+" : ""}
                    {formatPrice(chartStats.periodChange, currency, isNl)} (
                    {chartStats.periodChangePct >= 0 ? "+" : ""}
                    {chartStats.periodChangePct.toFixed(2)}%) · {range}
                  </div>
                ) : (
                  detail.dayChange !== null &&
                  detail.dayChangePct !== null && (
                    <div
                      className={`mt-1 text-sm font-semibold tabular-nums ${
                        detail.dayChange >= 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {detail.dayChange >= 0 ? "+" : ""}
                      {formatPrice(detail.dayChange, currency, isNl)} (
                      {detail.dayChangePct >= 0 ? "+" : ""}
                      {detail.dayChangePct.toFixed(2)}%)
                    </div>
                  )
                )}
                {detail.marketTime && (
                  <div className="mt-0.5 text-xs" style={{ color: "var(--app-text-muted)" }}>
                    {isNl ? "Laatste koers:" : "Last close:"} {detail.marketTime}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Main Price Chart Card (matching screenshot style) */}
          <div
            className="rounded-xl border p-5 space-y-4"
            style={{
              backgroundColor: "var(--app-surface)",
              borderColor: "var(--app-border)",
            }}
          >
            {/* Controls: Timeframe Tabs + Show Splits toggle */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
                      className={`px-3 py-1.5 font-mono text-xs font-semibold transition ${
                        active
                          ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                          : "hover:bg-black/5 dark:hover:bg-white/5"
                      }`}
                      style={
                        active
                          ? undefined
                          : { color: "var(--app-text)" }
                      }
                    >
                      {r}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-3">
                {chartStats.lastClose !== null && (
                  <span className="rounded bg-slate-900 px-2.5 py-1 font-mono text-xs font-semibold text-white dark:bg-slate-100 dark:text-slate-900">
                    {formatPrice(chartStats.lastClose, currency, isNl)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setShowSplits((prev) => !prev)}
                  className="inline-flex items-center gap-2 text-xs font-medium"
                  style={{ color: "var(--app-text)" }}
                >
                  <span className="font-mono">Show Splits</span>
                  <span
                    className={`inline-flex h-5 w-9 items-center rounded border p-0.5 transition ${
                      showSplits
                        ? "border-slate-900 bg-slate-900 dark:border-slate-100 dark:bg-slate-100"
                        : ""
                    }`}
                    style={
                      showSplits
                        ? undefined
                        : {
                            borderColor: "var(--app-border)",
                            backgroundColor: "var(--app-bg)",
                          }
                    }
                  >
                    <span
                      className={`h-3.5 w-3.5 rounded-sm transition-transform ${
                        showSplits
                          ? "translate-x-3.5 bg-white dark:bg-slate-900"
                          : "translate-x-0 bg-slate-400"
                      }`}
                    />
                  </span>
                </button>
              </div>
            </div>

            {/* Price Area Chart */}
            <div className="h-[340px] w-full">
              {chartLoading ? (
                <div
                  className="flex h-full items-center justify-center gap-2 text-sm"
                  style={{ color: "var(--app-text-muted)" }}
                >
                  <Loader2 className="h-5 w-5 animate-spin text-emerald-500" />
                  {isNl ? "Grafiek laden..." : "Loading chart..."}
                </div>
              ) : points.length === 0 ? (
                <div
                  className="flex h-full items-center justify-center text-sm"
                  style={{ color: "var(--app-text-muted)" }}
                >
                  {isNl
                    ? "Geen koershistoriek beschikbaar voor deze periode."
                    : "No price history available for this timeframe."}
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={points}
                    margin={{ top: 12, right: 16, left: 4, bottom: 4 }}
                  >
                    <defs>
                      <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={strokeColor} stopOpacity={0.28} />
                        <stop offset="100%" stopColor={strokeColor} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="currentColor"
                      opacity={0.14}
                    />
                    <XAxis
                      dataKey="label"
                      minTickGap={42}
                      tick={{ fontSize: 11, fill: "currentColor", opacity: 0.65 }}
                      tickLine={false}
                      axisLine={{ stroke: "currentColor", opacity: 0.25 }}
                    />
                    <YAxis
                      domain={[chartStats.yMin, chartStats.yMax]}
                      tickFormatter={(v: number) =>
                        `${currencySymbol(currency)}${v.toFixed(v >= 100 ? 0 : 2)}`
                      }
                      tick={{ fontSize: 11, fill: "currentColor", opacity: 0.65 }}
                      tickLine={false}
                      axisLine={{ stroke: "currentColor", opacity: 0.25 }}
                      width={64}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const pt = payload[0]!.payload as (typeof points)[number];
                        return (
                          <div
                            className="rounded-lg border px-3 py-2 text-xs shadow-lg"
                            style={{
                              backgroundColor: "var(--app-surface)",
                              borderColor: "var(--app-border)",
                              color: "var(--app-text)",
                            }}
                          >
                            <div className="font-semibold">
                              {formatPrice(pt.close, currency, isNl)}
                            </div>
                            <div style={{ color: "var(--app-text-muted)" }}>
                              {pt.label} ({pt.timestamp.slice(0, 10)})
                            </div>
                            {pt.volume !== null && pt.volume > 0 && (
                              <div style={{ color: "var(--app-text-muted)" }}>
                                Vol: {formatCompactNumber(pt.volume)}
                              </div>
                            )}
                          </div>
                        );
                      }}
                    />
                    {chartStats.refPrice !== null && (
                      <ReferenceLine
                        y={chartStats.refPrice}
                        stroke="currentColor"
                        strokeDasharray="4 4"
                        strokeOpacity={0.55}
                      />
                    )}
                    {splitMarkers.map((sp) => (
                      <ReferenceLine
                        key={`${sp.date}-${sp.splitRatio}`}
                        x={sp.label}
                        stroke="#6366f1"
                        strokeDasharray="3 3"
                        label={{
                          value: `Split ${sp.splitRatio}`,
                          position: "top",
                          fill: "#6366f1",
                          fontSize: 10,
                        }}
                      />
                    ))}
                    <Area
                      type="monotone"
                      dataKey="close"
                      stroke={strokeColor}
                      strokeWidth={2}
                      fill={`url(#${gradientId})`}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* Split History Pills when Show Splits is enabled */}
            {showSplits && detail.splits.length > 0 && (
              <div
                className="flex flex-wrap items-center gap-2 border-t pt-3 text-xs"
                style={{ borderColor: "var(--app-border)" }}
              >
                <span
                  className="inline-flex items-center gap-1 font-medium"
                  style={{ color: "var(--app-text)" }}
                >
                  <Scissors className="h-3.5 w-3.5 text-indigo-500" />
                  {isNl ? "Aandelensplitsingen:" : "Stock splits:"}
                </span>
                {detail.splits.map((sp) => (
                  <span
                    key={`${sp.date}-${sp.splitRatio}`}
                    className="rounded-md border border-indigo-500/25 bg-indigo-500/10 px-2 py-0.5 font-mono text-[11px] text-indigo-700 dark:text-indigo-300"
                  >
                    {sp.date} · {sp.splitRatio}
                  </span>
                ))}
              </div>
            )}
            {showSplits && detail.splits.length === 0 && (
              <div
                className="border-t pt-3 text-xs"
                style={{ borderColor: "var(--app-border)", color: "var(--app-text-muted)" }}
              >
                {isNl
                  ? "Geen aandelensplitsingen geregistreerd voor dit aandeel."
                  : "No stock splits recorded for this stock."}
              </div>
            )}
          </div>

          {/* Volume Chart + 52W / ATH Drawdown */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Volume Bar Chart */}
            <div
              className="rounded-xl border p-5"
              style={{
                backgroundColor: "var(--app-surface)",
                borderColor: "var(--app-border)",
              }}
            >
              <h2
                className="mb-3 text-sm font-semibold"
                style={{ color: "var(--app-text)" }}
              >
                {isNl ? `Handelsvolume (${range})` : `Trading Volume (${range})`}
              </h2>
              <div className="h-44 w-full">
                {points.some((p) => (p.volume ?? 0) > 0) ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={points}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="currentColor"
                        opacity={0.12}
                        vertical={false}
                      />
                      <XAxis
                        dataKey="label"
                        minTickGap={40}
                        tick={{ fontSize: 10, fill: "currentColor", opacity: 0.6 }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        tickFormatter={(v: number) => formatCompactNumber(v)}
                        tick={{ fontSize: 10, fill: "currentColor", opacity: 0.6 }}
                        tickLine={false}
                        axisLine={false}
                        width={48}
                      />
                      <Tooltip
                        formatter={(v) => [
                          formatCompactNumber(typeof v === "number" ? v : Number(v)),
                          "Volume",
                        ]}
                        contentStyle={{
                          backgroundColor: "var(--app-surface)",
                          borderColor: "var(--app-border)",
                          fontSize: "12px",
                        }}
                      />
                      <Bar
                        dataKey="volume"
                        fill="#10b981"
                        opacity={0.7}
                        radius={[2, 2, 0, 0]}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div
                    className="flex h-full items-center justify-center text-xs"
                    style={{ color: "var(--app-text-muted)" }}
                  >
                    {isNl ? "Geen volumedata beschikbaar" : "No volume data available"}
                  </div>
                )}
              </div>
            </div>

            {/* 52-Week & All-Time High Range */}
            <div
              className="rounded-xl border p-5 space-y-5"
              style={{
                backgroundColor: "var(--app-surface)",
                borderColor: "var(--app-border)",
              }}
            >
              <h2
                className="text-sm font-semibold"
                style={{ color: "var(--app-text)" }}
              >
                {isNl ? "Koersbereik & Pieken" : "Price Range & Highs"}
              </h2>

              {/* 52W Range Bar */}
              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <span style={{ color: "var(--app-text-muted)" }}>
                    {isNl ? "1-jaars laag:" : "1Y Low:"}{" "}
                    <strong style={{ color: "var(--app-text)" }}>
                      {formatPrice(detail.oneYearLow, currency, isNl)}
                    </strong>
                  </span>
                  <span style={{ color: "var(--app-text-muted)" }}>
                    {isNl ? "1-jaars hoog:" : "1Y High:"}{" "}
                    <strong style={{ color: "var(--app-text)" }}>
                      {formatPrice(detail.oneYearHigh, currency, isNl)}
                    </strong>
                  </span>
                </div>
                <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  {rangePositionPct !== null && (
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${rangePositionPct}%` }}
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div
                  className="rounded-lg border p-3"
                  style={{ borderColor: "var(--app-border)", backgroundColor: "var(--app-bg)" }}
                >
                  <div className="text-xs" style={{ color: "var(--app-text-muted)" }}>
                    {isNl ? "Onder 1-jaars hoog" : "Below 1Y High"}
                  </div>
                  <div className="mt-1 text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {detail.belowOneYearHighPct !== null
                      ? `${detail.belowOneYearHighPct.toFixed(1)}%`
                      : "—"}
                  </div>
                </div>
                <div
                  className="rounded-lg border p-3"
                  style={{ borderColor: "var(--app-border)", backgroundColor: "var(--app-bg)" }}
                >
                  <div className="text-xs" style={{ color: "var(--app-text-muted)" }}>
                    {isNl ? "Onder All-Time High" : "Below All-Time High"}
                  </div>
                  <div className="mt-1 text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {detail.belowAllTimeHighPct !== null
                      ? `${detail.belowAllTimeHighPct.toFixed(1)}%`
                      : "—"}
                  </div>
                  <div className="text-[11px]" style={{ color: "var(--app-text-muted)" }}>
                    ATH: {formatPrice(detail.allTimeHigh, currency, isNl)}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Key Statistics Grid */}
          <div
            className="rounded-xl border p-5"
            style={{
              backgroundColor: "var(--app-surface)",
              borderColor: "var(--app-border)",
            }}
          >
            <h2
              className="mb-4 text-sm font-semibold"
              style={{ color: "var(--app-text)" }}
            >
              {isNl ? "Kerncijfers" : "Key Statistics"}
            </h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {[
                {
                  label: isNl ? "Marktkapitalisatie" : "Market Cap",
                  value: formatCompactNumber(detail.marketCap, currency),
                },
                {
                  label: "P/E (TTM)",
                  value: formatRatio(detail.trailingPE),
                },
                {
                  label: "Forward P/E",
                  value: formatRatio(detail.forwardPE),
                },
                {
                  label: isNl ? "Dividendrendement" : "Dividend Yield",
                  value:
                    detail.dividendYieldPct !== null
                      ? `${detail.dividendYieldPct.toFixed(2)}%`
                      : "—",
                },
                {
                  label: "Beta",
                  value: formatRatio(detail.beta),
                },
                {
                  label: isNl ? "Vorige slotkoers" : "Previous Close",
                  value: formatPrice(detail.previousClose, currency, isNl),
                },
                {
                  label: "50D Average",
                  value: formatPrice(detail.fiftyDayAverage, currency, isNl),
                },
                {
                  label: "200D Average",
                  value: formatPrice(detail.twoHundredDayAverage, currency, isNl),
                },
                {
                  label: isNl ? "Volume" : "Volume",
                  value: formatCompactNumber(detail.volume),
                },
                {
                  label: isNl ? "Gem. volume" : "Avg Volume",
                  value: formatCompactNumber(detail.avgVolume),
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-lg border p-3"
                  style={{ borderColor: "var(--app-border)", backgroundColor: "var(--app-bg)" }}
                >
                  <div className="text-xs" style={{ color: "var(--app-text-muted)" }}>
                    {stat.label}
                  </div>
                  <div
                    className="mt-1 text-sm font-semibold tabular-nums"
                    style={{ color: "var(--app-text)" }}
                  >
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* StockTaper-style Fundamentals, Statements, Analyst Consensus & Insider Activity */}
          <StockFundamentalsSection detail={detail} isNl={isNl} />

          {/* Company Description */}
          {detail.description && (
            <div
              className="rounded-xl border p-5 space-y-2"
              style={{
                backgroundColor: "var(--app-surface)",
                borderColor: "var(--app-border)",
              }}
            >
              <div className="flex items-center justify-between">
                <h2
                  className="text-sm font-semibold"
                  style={{ color: "var(--app-text)" }}
                >
                  {isNl ? `Over ${detail.company}` : `About ${detail.company}`}
                </h2>
                {detail.website && (
                  <a
                    href={detail.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                  >
                    Website
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
              <p
                className="text-sm leading-relaxed"
                style={{ color: "var(--app-text-muted)" }}
              >
                {detail.description}
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
