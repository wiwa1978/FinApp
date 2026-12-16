"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowLeft,
  Loader2,
  Plus,
  Scale,
  Search,
  X,
} from "lucide-react";
import { finappFetch, finappHref } from "@/features/finapp/lib/api";
import { useApp } from "@/features/finapp/components/AppProvider";
import type {
  EtfDiversityProfile,
  EtfDiversityResponse,
  EtfWeightBreakdownItem,
  ScreenerSearchResult,
} from "@product/contracts";

const PALETTE = [
  "#10b981",
  "#3b82f6",
  "#8b5cf6",
  "#f59e0b",
  "#ec4899",
  "#06b6d4",
  "#f97316",
  "#6366f1",
  "#84cc16",
  "#14b8a6",
  "#64748b",
];

const MAX_ETFS = 6;

function aggregateWeights(
  etfs: EtfDiversityProfile[],
  normalizedWeights: Record<string, number>,
  getter: (etf: EtfDiversityProfile) => EtfWeightBreakdownItem[],
): EtfWeightBreakdownItem[] {
  const totals = new Map<string, number>();
  for (const etf of etfs) {
    const alloc = normalizedWeights[etf.symbol] ?? 0;
    if (alloc <= 0) continue;
    for (const item of getter(etf)) {
      const prev = totals.get(item.name) ?? 0;
      totals.set(item.name, prev + (item.weightPct * alloc));
    }
  }
  return Array.from(totals.entries())
    .map(([name, weightPct]) => ({
      name,
      weightPct: Math.round(weightPct * 10) / 10,
    }))
    .filter((i) => i.weightPct >= 0.1)
    .sort((a, b) => b.weightPct - a.weightPct);
}

export default function EtfDiversityPage() {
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
    return Array.from(new Set(parsed)).slice(0, MAX_ETFS);
  }, [searchParams]);

  const [symbols, setSymbols] = useState<string[]>(initialSymbols);
  const [rawWeights, setRawWeights] = useState<Record<string, number>>({});
  const [etfs, setEtfs] = useState<EtfDiversityProfile[]>([]);
  const [loading, setLoading] = useState(false);

  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<ScreenerSearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    setSymbols(initialSymbols);
  }, [initialSymbols]);

  // Ensure every symbol has a default weight
  useEffect(() => {
    setRawWeights((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const s of symbols) {
        if (next[s] === undefined) {
          next[s] = 100;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [symbols]);

  const updateSymbols = (next: string[]) => {
    const unique = Array.from(
      new Set(next.map((s) => s.trim().toUpperCase()).filter(Boolean)),
    ).slice(0, MAX_ETFS);
    setSymbols(unique);
    const qs = unique.length > 0 ? `?symbols=${encodeURIComponent(unique.join(","))}` : "";
    router.replace(finappHref(`/etf-screener/diversity${qs}`), { scroll: false });
  };

  useEffect(() => {
    if (symbols.length === 0) {
      setEtfs([]);
      return;
    }
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const res = await finappFetch(
          `/api/etf-screener/diversity?symbols=${encodeURIComponent(symbols.join(","))}`,
        );
        if (!res.ok) return;
        const data = (await res.json()) as EtfDiversityResponse;
        if (!cancelled) setEtfs(data.etfs ?? []);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [symbols]);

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

  const normalizedWeights = useMemo(() => {
    const sum = symbols.reduce((acc, s) => acc + Math.max(0, rawWeights[s] ?? 0), 0);
    const map: Record<string, number> = {};
    if (sum <= 0) {
      const eq = symbols.length > 0 ? 1 / symbols.length : 0;
      for (const s of symbols) map[s] = eq;
      return map;
    }
    for (const s of symbols) {
      map[s] = Math.max(0, rawWeights[s] ?? 0) / sum;
    }
    return map;
  }, [symbols, rawWeights]);

  const equalizeWeights = () => {
    const next: Record<string, number> = {};
    for (const s of symbols) next[s] = 100;
    setRawWeights(next);
  };

  const countries = useMemo(
    () => aggregateWeights(etfs, normalizedWeights, (e) => e.countries),
    [etfs, normalizedWeights],
  );
  const sectors = useMemo(
    () => aggregateWeights(etfs, normalizedWeights, (e) => e.sectors),
    [etfs, normalizedWeights],
  );
  const currencies = useMemo(
    () => aggregateWeights(etfs, normalizedWeights, (e) => e.currencies),
    [etfs, normalizedWeights],
  );
  const regions = useMemo(
    () => aggregateWeights(etfs, normalizedWeights, (e) => e.regions),
    [etfs, normalizedWeights],
  );

  // Combined top holdings & overlap detection
  const combinedHoldings = useMemo(() => {
    const map = new Map<
      string,
      { key: string; symbol: string; name: string; weightPct: number; etfCount: number; sources: string[] }
    >();
    for (const etf of etfs) {
      const alloc = normalizedWeights[etf.symbol] ?? 0;
      if (alloc <= 0) continue;
      for (const h of etf.topHoldings) {
        const key = (h.symbol || h.name).toUpperCase();
        const existing = map.get(key);
        const contrib = h.weightPct * alloc;
        if (existing) {
          existing.weightPct += contrib;
          if (!existing.sources.includes(etf.symbol)) {
            existing.sources.push(etf.symbol);
            existing.etfCount += 1;
          }
        } else {
          map.set(key, {
            key,
            symbol: h.symbol,
            name: h.name,
            weightPct: contrib,
            etfCount: 1,
            sources: [etf.symbol],
          });
        }
      }
    }
    return Array.from(map.values())
      .map((h) => ({ ...h, weightPct: Math.round(h.weightPct * 100) / 100 }))
      .sort((a, b) => b.weightPct - a.weightPct)
      .slice(0, 15);
  }, [etfs, normalizedWeights]);

  const weightedTer = useMemo(() => {
    let totalWeight = 0;
    let sumTer = 0;
    for (const etf of etfs) {
      if (etf.expenseRatioPct === null) continue;
      const w = normalizedWeights[etf.symbol] ?? 0;
      totalWeight += w;
      sumTer += etf.expenseRatioPct * w;
    }
    return totalWeight > 0 ? Math.round((sumTer / totalWeight) * 100) / 100 : null;
  }, [etfs, normalizedWeights]);

  const addSymbol = (sym: string) => {
    const clean = sym.trim().toUpperCase();
    if (!clean || symbols.includes(clean) || symbols.length >= MAX_ETFS) return;
    updateSymbols([...symbols, clean]);
    setQuery("");
    setSearchResults([]);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <Link
          href={finappHref("/etf-screener")}
          className="inline-flex items-center gap-1.5 text-sm font-medium transition hover:opacity-80"
          style={{ color: "var(--app-text-muted)" }}
        >
          <ArrowLeft className="h-4 w-4" />
          {isNl ? "Terug naar ETF screener" : "Back to ETF screener"}
        </Link>
        <h1
          className="mt-2 text-2xl font-semibold tracking-tight"
          style={{ color: "var(--app-text)" }}
        >
          {isNl ? "ETF Diversificatie & Spreiding" : "ETF Diversity & Exposure"}
        </h1>
        <p className="mt-0.5 text-sm" style={{ color: "var(--app-text-muted)" }}>
          {isNl
            ? "Bekijk hoe gespreid je geselecteerde ETF's zijn over landen, sectoren, valuta's en onderliggende posities."
            : "Visualize how diversified your selected ETFs are across countries, industries, currencies, and underlying holdings."}
        </p>
      </div>

      {/* Selected ETFs + Allocation Weights */}
      <div
        className="rounded-xl border p-4 space-y-4"
        style={{
          backgroundColor: "var(--app-surface)",
          borderColor: "var(--app-border)",
        }}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold" style={{ color: "var(--app-text)" }}>
              {isNl ? "Geselecteerde ETF's & Weging" : "Selected ETFs & Allocation"}
            </h2>
            {symbols.length > 1 && (
              <button
                type="button"
                onClick={equalizeWeights}
                className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium hover:opacity-80"
                style={{
                  borderColor: "var(--app-border)",
                  backgroundColor: "var(--app-bg)",
                  color: "var(--app-text-muted)",
                }}
              >
                <Scale className="h-3 w-3" />
                {isNl ? "Gelijk verdelen" : "Equalize"}
              </button>
            )}
          </div>

          {symbols.length < MAX_ETFS && (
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
                    placeholder={isNl ? "ETF toevoegen..." : "Add ETF ticker..."}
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
                      <span style={{ color: "var(--app-text-muted)" }}>{res.exchange}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {symbols.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--app-text-muted)" }}>
            {isNl
              ? "Selecteer een of meer ETF's om hun diversificatie te bekijken."
              : "Select one or more ETFs above to analyze their diversification."}
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {symbols.map((sym, idx) => {
              const etf = etfs.find((e) => e.symbol === sym);
              const pctShare = Math.round((normalizedWeights[sym] ?? 0) * 1000) / 10;
              return (
                <div
                  key={sym}
                  className="rounded-lg border p-3 space-y-2"
                  style={{
                    borderColor: "var(--app-border)",
                    backgroundColor: "var(--app-bg)",
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: PALETTE[idx % PALETTE.length] }}
                        />
                        <span className="font-mono text-xs font-bold" style={{ color: "var(--app-text)" }}>
                          {sym}
                        </span>
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                          {pctShare.toFixed(0)}%
                        </span>
                      </div>
                      <div className="truncate text-xs mt-0.5" style={{ color: "var(--app-text-muted)" }}>
                        {etf?.name ?? sym}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateSymbols(symbols.filter((s) => s !== sym))}
                      className="rounded p-0.5 text-slate-400 hover:text-rose-500"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {symbols.length > 1 && (
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={rawWeights[sym] ?? 100}
                      onChange={(e) =>
                        setRawWeights((prev) => ({
                          ...prev,
                          [sym]: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-emerald-600"
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {loading ? (
        <div
          className="flex items-center justify-center gap-2 rounded-xl border py-20 text-sm"
          style={{
            backgroundColor: "var(--app-surface)",
            borderColor: "var(--app-border)",
            color: "var(--app-text-muted)",
          }}
        >
          <Loader2 className="h-5 w-5 animate-spin text-emerald-500" />
          {isNl ? "ETF-spreiding berekenen..." : "Analyzing ETF diversification..."}
        </div>
      ) : etfs.length > 0 && (
        <>
          {/* Summary KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div
              className="rounded-xl border p-4"
              style={{
                backgroundColor: "var(--app-surface)",
                borderColor: "var(--app-border)",
              }}
            >
              <div className="text-xs" style={{ color: "var(--app-text-muted)" }}>
                {isNl ? "Grootste land" : "Top Country"}
              </div>
              <div className="mt-1 text-lg font-bold" style={{ color: "var(--app-text)" }}>
                {countries[0] ? `${countries[0].name} (${countries[0].weightPct.toFixed(1)}%)` : "—"}
              </div>
              <div className="text-[11px]" style={{ color: "var(--app-text-muted)" }}>
                {countries.length} {isNl ? "landen / groepen" : "countries / markets"}
              </div>
            </div>

            <div
              className="rounded-xl border p-4"
              style={{
                backgroundColor: "var(--app-surface)",
                borderColor: "var(--app-border)",
              }}
            >
              <div className="text-xs" style={{ color: "var(--app-text-muted)" }}>
                {isNl ? "Grootste sector" : "Top Industry"}
              </div>
              <div className="mt-1 text-lg font-bold" style={{ color: "var(--app-text)" }}>
                {sectors[0] ? `${sectors[0].name} (${sectors[0].weightPct.toFixed(1)}%)` : "—"}
              </div>
              <div className="text-[11px]" style={{ color: "var(--app-text-muted)" }}>
                {sectors.length} {isNl ? "sectoren" : "sectors"}
              </div>
            </div>

            <div
              className="rounded-xl border p-4"
              style={{
                backgroundColor: "var(--app-surface)",
                borderColor: "var(--app-border)",
              }}
            >
              <div className="text-xs" style={{ color: "var(--app-text-muted)" }}>
                {isNl ? "Grootste valuta" : "Top Currency"}
              </div>
              <div className="mt-1 text-lg font-bold" style={{ color: "var(--app-text)" }}>
                {currencies[0] ? `${currencies[0].name} (${currencies[0].weightPct.toFixed(1)}%)` : "—"}
              </div>
              <div className="text-[11px]" style={{ color: "var(--app-text-muted)" }}>
                {currencies.length} {isNl ? "valuta's" : "currencies"}
              </div>
            </div>

            <div
              className="rounded-xl border p-4"
              style={{
                backgroundColor: "var(--app-surface)",
                borderColor: "var(--app-border)",
              }}
            >
              <div className="text-xs" style={{ color: "var(--app-text-muted)" }}>
                {isNl ? "Gewogen gem. TER" : "Weighted Avg TER"}
              </div>
              <div className="mt-1 text-lg font-bold tabular-nums" style={{ color: "var(--app-text)" }}>
                {weightedTer !== null ? `${weightedTer.toFixed(2)}%` : "—"}
              </div>
              <div className="text-[11px]" style={{ color: "var(--app-text-muted)" }}>
                {isNl ? "Jaarlijkse fondskosten" : "Annual fund expense ratio"}
              </div>
            </div>
          </div>

          {/* 4 Charts Grid: Countries, Industries, Currencies, Regions */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Countries Bar Chart */}
            <div
              className="rounded-xl border p-5 space-y-3"
              style={{
                backgroundColor: "var(--app-surface)",
                borderColor: "var(--app-border)",
              }}
            >
              <h2 className="text-sm font-semibold" style={{ color: "var(--app-text)" }}>
                {isNl ? "Landenspreiding (%)" : "Country Exposure (%)"}
              </h2>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={countries.slice(0, 10)}
                    layout="vertical"
                    margin={{ top: 4, right: 24, left: 12, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.12} horizontal={false} />
                    <XAxis
                      type="number"
                      domain={[0, "dataMax"]}
                      tickFormatter={(v: number) => `${v}%`}
                      tick={{ fontSize: 11, fill: "currentColor", opacity: 0.65 }}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={110}
                      tick={{ fontSize: 11, fill: "currentColor", opacity: 0.8 }}
                    />
                    <Tooltip
                      formatter={(v) => [`${Number(v).toFixed(1)}%`, isNl ? "Gewicht" : "Weight"]}
                      contentStyle={{
                        backgroundColor: "var(--app-surface)",
                        borderColor: "var(--app-border)",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="weightPct" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                      {countries.slice(0, 10).map((entry, i) => (
                        <Cell key={entry.name} fill={PALETTE[i % PALETTE.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Sectors / Industries Donut Chart */}
            <div
              className="rounded-xl border p-5 space-y-3"
              style={{
                backgroundColor: "var(--app-surface)",
                borderColor: "var(--app-border)",
              }}
            >
              <h2 className="text-sm font-semibold" style={{ color: "var(--app-text)" }}>
                {isNl ? "Sectoren & Industrieën (%)" : "Industries & Sectors (%)"}
              </h2>
              {sectors.length === 0 ? (
                <div className="flex h-72 items-center justify-center text-xs" style={{ color: "var(--app-text-muted)" }}>
                  {isNl ? "Geen sectordata beschikbaar voor deze ETF-selectie." : "No sector data available for this selection."}
                </div>
              ) : (
                <div className="grid items-center gap-4 sm:grid-cols-2">
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={sectors}
                          dataKey="weightPct"
                          nameKey="name"
                          innerRadius={52}
                          outerRadius={88}
                          paddingAngle={2}
                          isAnimationActive={false}
                        >
                          {sectors.map((entry, i) => (
                            <Cell key={entry.name} fill={PALETTE[i % PALETTE.length]} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(v) => [`${Number(v).toFixed(1)}%`, isNl ? "Gewicht" : "Weight"]}
                          contentStyle={{
                            backgroundColor: "var(--app-surface)",
                            borderColor: "var(--app-border)",
                            fontSize: "12px",
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {sectors.slice(0, 9).map((s, i) => (
                      <div key={s.name} className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 truncate" style={{ color: "var(--app-text)" }}>
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-sm"
                            style={{ backgroundColor: PALETTE[i % PALETTE.length] }}
                          />
                          <span className="truncate">{s.name}</span>
                        </span>
                        <span className="font-mono font-semibold tabular-nums" style={{ color: "var(--app-text)" }}>
                          {s.weightPct.toFixed(1)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Currencies Donut Chart */}
            <div
              className="rounded-xl border p-5 space-y-3"
              style={{
                backgroundColor: "var(--app-surface)",
                borderColor: "var(--app-border)",
              }}
            >
              <h2 className="text-sm font-semibold" style={{ color: "var(--app-text)" }}>
                {isNl ? "Valutaspreiding (%)" : "Currency Exposure (%)"}
              </h2>
              <div className="grid items-center gap-4 sm:grid-cols-2">
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={currencies}
                        dataKey="weightPct"
                        nameKey="name"
                        innerRadius={52}
                        outerRadius={88}
                        paddingAngle={2}
                        isAnimationActive={false}
                      >
                        {currencies.map((entry, i) => (
                          <Cell key={entry.name} fill={PALETTE[i % PALETTE.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(v) => [`${Number(v).toFixed(1)}%`, isNl ? "Gewicht" : "Weight"]}
                        contentStyle={{
                          backgroundColor: "var(--app-surface)",
                          borderColor: "var(--app-border)",
                          fontSize: "12px",
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-1.5 text-xs">
                  {currencies.map((c, i) => (
                    <div key={c.name} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2" style={{ color: "var(--app-text)" }}>
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-sm"
                          style={{ backgroundColor: PALETTE[i % PALETTE.length] }}
                        />
                        {c.name}
                      </span>
                      <span className="font-mono font-semibold tabular-nums" style={{ color: "var(--app-text)" }}>
                        {c.weightPct.toFixed(1)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Regions Horizontal Bar Chart */}
            <div
              className="rounded-xl border p-5 space-y-3"
              style={{
                backgroundColor: "var(--app-surface)",
                borderColor: "var(--app-border)",
              }}
            >
              <h2 className="text-sm font-semibold" style={{ color: "var(--app-text)" }}>
                {isNl ? "Regiospreiding (%)" : "Regional Exposure (%)"}
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={regions}
                    layout="vertical"
                    margin={{ top: 4, right: 24, left: 12, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.12} horizontal={false} />
                    <XAxis
                      type="number"
                      domain={[0, 100]}
                      tickFormatter={(v: number) => `${v}%`}
                      tick={{ fontSize: 11, fill: "currentColor", opacity: 0.65 }}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={130}
                      tick={{ fontSize: 11, fill: "currentColor", opacity: 0.8 }}
                    />
                    <Tooltip
                      formatter={(v) => [`${Number(v).toFixed(1)}%`, isNl ? "Gewicht" : "Weight"]}
                      contentStyle={{
                        backgroundColor: "var(--app-surface)",
                        borderColor: "var(--app-border)",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="weightPct" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                      {regions.map((entry, i) => (
                        <Cell key={entry.name} fill={PALETTE[i % PALETTE.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Combined Top Holdings & Overlap */}
          {combinedHoldings.length > 0 && (
            <div
              className="overflow-hidden rounded-xl border"
              style={{
                backgroundColor: "var(--app-surface)",
                borderColor: "var(--app-border)",
              }}
            >
              <div
                className="border-b px-5 py-3.5"
                style={{ borderColor: "var(--app-border)" }}
              >
                <h2 className="text-sm font-semibold" style={{ color: "var(--app-text)" }}>
                  {isNl
                    ? "Gecombineerde Topposities & Overlap"
                    : "Combined Top Holdings & Overlap"}
                </h2>
                <p className="text-xs" style={{ color: "var(--app-text-muted)" }}>
                  {isNl
                    ? "Gewogen onderliggende aandelen op basis van je ETF-verdeling."
                    : "Weighted underlying stocks across your selected ETFs."}
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr
                      className="border-b text-left text-xs font-semibold uppercase tracking-wider"
                      style={{
                        borderColor: "var(--app-border)",
                        backgroundColor: "var(--app-bg)",
                        color: "var(--app-text-muted)",
                      }}
                    >
                      <th className="px-4 py-2.5">{isNl ? "Bedrijf" : "Holding"}</th>
                      <th className="px-4 py-2.5">{isNl ? "Aanwezig in" : "Held via"}</th>
                      <th className="px-4 py-2.5 text-right">{isNl ? "Gewicht" : "Combined Weight"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: "var(--app-border)" }}>
                    {combinedHoldings.map((h) => (
                      <tr key={h.key}>
                        <td className="px-4 py-2.5">
                          <span className="font-medium" style={{ color: "var(--app-text)" }}>
                            {h.name}
                          </span>
                          {h.symbol && (
                            <span className="ml-2 font-mono text-xs" style={{ color: "var(--app-text-muted)" }}>
                              {h.symbol}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {h.sources.map((src) => (
                              <span
                                key={src}
                                className="rounded border px-1.5 py-0.5 font-mono text-[10px]"
                                style={{
                                  borderColor: "var(--app-border)",
                                  color: "var(--app-text-muted)",
                                }}
                              >
                                {src}
                              </span>
                            ))}
                            {h.etfCount > 1 && (
                              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                {isNl ? "Overlap" : "Overlap"}
                              </span>
                            )}
                          </div>
                        </td>
                        <td
                          className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums"
                          style={{ color: "var(--app-text)" }}
                        >
                          {h.weightPct.toFixed(2)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
