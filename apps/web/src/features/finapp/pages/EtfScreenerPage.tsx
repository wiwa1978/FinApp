"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  GitCompareArrows,
  Loader2,
  PieChart as PieChartIcon,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import { finappFetch, finappHref } from "@/features/finapp/lib/api";
import { useApp } from "@/features/finapp/components/AppProvider";
import { useWatchlistToggle } from "@/features/finapp/hooks/useWatchlistToggle";
import type {
  EtfScreenerCategory,
  EtfScreenerItem,
  EtfScreenerResponse,
  ScreenerSearchResult,
} from "@product/contracts";

type CategoryFilter = "ALL" | EtfScreenerCategory;
type SortField =
  | "symbol"
  | "name"
  | "oneYearHigh"
  | "allTimeHigh"
  | "closePrice"
  | "belowOneYearHighPct"
  | "belowAllTimeHighPct";
type SortDir = "asc" | "desc";

function formatPrice(value: number | null, currency: string, isNl: boolean): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const formatted = new Intl.NumberFormat(isNl ? "nl-BE" : "en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
  const symbol =
    currency === "EUR"
      ? "€"
      : currency === "USD"
        ? "$"
        : currency === "GBP"
          ? "£"
          : `${currency} `;
  return `${symbol}${formatted}`;
}

function formatPct(value: number | null, isNl: boolean): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const formatted = new Intl.NumberFormat(isNl ? "nl-BE" : "en-US", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value);
  return `${formatted}%`;
}

function formatShortDate(isoDate: string | null, isNl: boolean): string {
  if (!isoDate) return "";
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString(isNl ? "nl-BE" : "en-GB", {
    day: "numeric",
    month: "short",
  });
}

function getBelowHighCellClass(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) {
    return "text-slate-400 dark:text-slate-500";
  }
  if (pct >= 45) {
    return "bg-emerald-500/25 text-emerald-950 dark:bg-emerald-500/30 dark:text-emerald-100 font-semibold";
  }
  if (pct >= 25) {
    return "bg-emerald-500/12 text-emerald-900 dark:bg-emerald-500/18 dark:text-emerald-200 font-medium";
  }
  if (pct >= 10) {
    return "bg-amber-500/15 text-amber-950 dark:bg-amber-500/20 dark:text-amber-200";
  }
  return "bg-slate-100/80 text-slate-600 dark:bg-slate-800/50 dark:text-slate-400";
}

function getCategoryBadge(cat: EtfScreenerCategory, isNl: boolean): {
  label: string;
  cls: string;
} {
  switch (cat) {
    case "WORLD":
      return {
        label: isNl ? "Wereld" : "World",
        cls: "bg-blue-500/12 text-blue-700 dark:text-blue-300 border-blue-500/20",
      };
    case "US":
      return {
        label: "US",
        cls: "bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 border-cyan-500/20",
      };
    case "EUROPE":
      return {
        label: isNl ? "Europa" : "Europe",
        cls: "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-500/20",
      };
    case "EM":
      return {
        label: "EM",
        cls: "bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/20",
      };
    case "THEMATIC":
      return {
        label: isNl ? "Thema" : "Thematic",
        cls: "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/20",
      };
    case "BONDS":
      return {
        label: isNl ? "Obligaties" : "Bonds",
        cls: "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/20",
      };
    case "COMMODITIES":
      return {
        label: isNl ? "Grondstoffen" : "Commodities",
        cls: "bg-yellow-500/12 text-yellow-700 dark:text-yellow-300 border-yellow-500/20",
      };
    case "CUSTOM":
      return {
        label: isNl ? "Eigen" : "Custom",
        cls: "bg-purple-500/12 text-purple-700 dark:text-purple-300 border-purple-500/20",
      };
  }
}

export default function EtfScreenerPage() {
  const router = useRouter();
  const { locale } = useApp();
  const isNl = locale === "nl";
  const { isStarred, togglingSymbol, toggleWatchlist } = useWatchlistToggle();

  const [items, setItems] = useState<EtfScreenerItem[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("ALL");
  const [tableSearch, setTableSearch] = useState("");
  const [sortField, setSortField] = useState<SortField>("belowOneYearHighPct");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const [addQuery, setAddQuery] = useState("");
  const [searchResults, setSearchResults] = useState<ScreenerSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [addingSymbol, setAddingSymbol] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);
  const [removingSymbol, setRemovingSymbol] = useState<string | null>(null);
  const [selectedForCompare, setSelectedForCompare] = useState<string[]>([]);

  const toggleCompareSymbol = (symbol: string) => {
    setSelectedForCompare((prev) => {
      if (prev.includes(symbol)) return prev.filter((s) => s !== symbol);
      if (prev.length >= 5) return prev;
      return [...prev, symbol];
    });
  };

  const openCompare = () => {
    const qs =
      selectedForCompare.length > 0
        ? `?symbols=${encodeURIComponent(selectedForCompare.join(","))}`
        : "";
    router.push(finappHref(`/screener/compare${qs}`));
  };

  const openDiversity = () => {
    const qs =
      selectedForCompare.length > 0
        ? `?symbols=${encodeURIComponent(selectedForCompare.join(","))}`
        : "";
    router.push(finappHref(`/etf-screener/diversity${qs}`));
  };

  const loadScreener = useCallback(
    async (forceRefresh = false) => {
      try {
        if (forceRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }
        setError(null);
        const res = await finappFetch(
          forceRefresh ? "/api/etf-screener?refresh=true" : "/api/etf-screener",
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as EtfScreenerResponse;
        setItems(data.items ?? []);
        setUpdatedAt(data.updatedAt ?? null);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : isNl
              ? "Kon ETF screener niet laden"
              : "Failed to load ETF screener",
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isNl],
  );

  useEffect(() => {
    void loadScreener(false);
  }, [loadScreener]);

  useEffect(() => {
    const q = addQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        setSearching(true);
        const res = await finappFetch(
          `/api/screener/search?q=${encodeURIComponent(q)}`,
        );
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
  }, [addQuery]);

  const handleAddEtf = async (symbol: string, name?: string) => {
    const clean = symbol.trim().toUpperCase();
    if (!clean) return;
    try {
      setAddingSymbol(clean);
      setAddError(null);
      const res = await finappFetch("/api/etf-screener/etfs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol: clean, company: name }),
      });
      const payload = (await res.json()) as { item?: EtfScreenerItem; error?: string };
      if (!res.ok || !payload.item) {
        throw new Error(payload.error ?? "Could not add ETF");
      }
      setItems((prev) => {
        const exists = prev.some(
          (p) => p.symbol.toUpperCase() === payload.item!.symbol.toUpperCase(),
        );
        if (exists) {
          return prev.map((p) =>
            p.symbol.toUpperCase() === payload.item!.symbol.toUpperCase()
              ? payload.item!
              : p,
          );
        }
        return [payload.item!, ...prev];
      });
      setAddQuery("");
      setSearchResults([]);
    } catch (err) {
      setAddError(err instanceof Error ? err.message : "Failed to add ETF");
    } finally {
      setAddingSymbol(null);
    }
  };

  const handleRemoveEtf = async (symbol: string) => {
    try {
      setRemovingSymbol(symbol);
      const res = await finappFetch(
        `/api/etf-screener/etfs/${encodeURIComponent(symbol)}`,
        { method: "DELETE" },
      );
      if (res.ok) {
        setItems((prev) =>
          prev.filter((p) => p.symbol.toUpperCase() !== symbol.toUpperCase()),
        );
      }
    } finally {
      setRemovingSymbol(null);
    }
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir(field === "symbol" || field === "name" ? "asc" : "desc");
    }
  };

  const latestCloseDateLabel = useMemo(() => {
    const dates = items
      .map((i) => i.closeDate)
      .filter((d): d is string => Boolean(d))
      .sort();
    const latest = dates[dates.length - 1] ?? null;
    return latest ? formatShortDate(latest, isNl) : null;
  }, [items, isNl]);

  const filteredAndSorted = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    const filtered = items.filter((item) => {
      if (categoryFilter !== "ALL" && item.category !== categoryFilter) return false;
      if (
        q &&
        !item.symbol.toLowerCase().includes(q) &&
        !item.name.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      const av = a[sortField];
      const bv = b[sortField];
      if (av === null && bv === null) return 0;
      if (av === null) return 1;
      if (bv === null) return -1;
      if (typeof av === "string" && typeof bv === "string") {
        return sortDir === "asc" ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      const diff = Number(av) - Number(bv);
      return sortDir === "asc" ? diff : -diff;
    });
  }, [items, categoryFilter, tableSearch, sortField, sortDir]);

  const counts = useMemo(
    () => ({
      ALL: items.length,
      WORLD: items.filter((i) => i.category === "WORLD").length,
      US: items.filter((i) => i.category === "US").length,
      EUROPE: items.filter((i) => i.category === "EUROPE").length,
      EM: items.filter((i) => i.category === "EM").length,
      THEMATIC: items.filter((i) => i.category === "THEMATIC").length,
      BONDS: items.filter((i) => i.category === "BONDS").length,
      COMMODITIES: items.filter((i) => i.category === "COMMODITIES").length,
      CUSTOM: items.filter((i) => i.category === "CUSTOM").length,
    }),
    [items],
  );

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return <ArrowUpDown className="h-3.5 w-3.5 opacity-40" />;
    return sortDir === "asc" ? (
      <ArrowUp className="h-3.5 w-3.5 text-emerald-500" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-emerald-500" />
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1
            className="text-2xl font-semibold tracking-tight"
            style={{ color: "var(--app-text)" }}
          >
            ETF screener
          </h1>
          <p className="mt-1 text-sm" style={{ color: "var(--app-text-muted)" }}>
            {isNl
              ? "Vergelijk populaire Europese UCITS- en wereldwijde ETF's ten opzichte van hun 1-jaars hoogste koers en All-Time High."
              : "Compare popular European UCITS and global ETFs against their 1-year high and All-Time High."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {updatedAt && (
            <span className="text-xs" style={{ color: "var(--app-text-muted)" }}>
              {isNl ? "Bijgewerkt" : "Updated"}{" "}
              {new Date(updatedAt).toLocaleTimeString(isNl ? "nl-BE" : "en-GB", {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          )}
          <button
            type="button"
            onClick={openDiversity}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition hover:opacity-85"
            style={{
              backgroundColor:
                selectedForCompare.length >= 1
                  ? "rgba(59, 130, 246, 0.14)"
                  : "var(--app-surface)",
              borderColor:
                selectedForCompare.length >= 1
                  ? "rgba(59, 130, 246, 0.45)"
                  : "var(--app-border)",
              color: "var(--app-text)",
            }}
          >
            <PieChartIcon className="h-3.5 w-3.5 text-blue-500" />
            {isNl ? "Spreiding" : "Diversity"}
            {selectedForCompare.length > 0 && (
              <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {selectedForCompare.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={openCompare}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition hover:opacity-85"
            style={{
              backgroundColor:
                selectedForCompare.length >= 2
                  ? "rgba(16, 185, 129, 0.14)"
                  : "var(--app-surface)",
              borderColor:
                selectedForCompare.length >= 2
                  ? "rgba(16, 185, 129, 0.45)"
                  : "var(--app-border)",
              color: "var(--app-text)",
            }}
          >
            <GitCompareArrows className="h-3.5 w-3.5 text-emerald-500" />
            {isNl ? "Vergelijk ETF's" : "Compare ETFs"}
            {selectedForCompare.length > 0 && (
              <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {selectedForCompare.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => void loadScreener(true)}
            disabled={refreshing || loading}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition hover:opacity-85 disabled:opacity-50"
            style={{
              backgroundColor: "var(--app-surface)",
              borderColor: "var(--app-border)",
              color: "var(--app-text)",
            }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            {isNl ? "Vernieuwen" : "Refresh"}
          </button>
        </div>
      </div>

      {/* Add ETF & Controls */}
      <div
        className="rounded-xl border p-4 space-y-4"
        style={{
          backgroundColor: "var(--app-surface)",
          borderColor: "var(--app-border)",
        }}
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (addQuery.trim()) void handleAddEtf(addQuery.trim());
              }}
              className="flex items-center gap-2"
            >
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                  style={{ color: "var(--app-text-muted)" }}
                />
                <input
                  type="text"
                  value={addQuery}
                  onChange={(e) => {
                    setAddQuery(e.target.value);
                    setAddError(null);
                  }}
                  placeholder={
                    isNl
                      ? "ETF toevoegen (bv. IWDA.AS, VWCE.DE, QQQ)..."
                      : "Add ETF by ticker or name (e.g. IWDA.AS, VWCE.DE)..."
                  }
                  className="w-full rounded-lg border py-2 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-emerald-500/40"
                  style={{
                    backgroundColor: "var(--app-bg)",
                    borderColor: "var(--app-border)",
                    color: "var(--app-text)",
                  }}
                />
              </div>
              <button
                type="submit"
                disabled={!addQuery.trim() || addingSymbol !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-emerald-500 disabled:opacity-50"
              >
                {addingSymbol ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                {isNl ? "Toevoegen" : "Add"}
              </button>
            </form>

            {(searchResults.length > 0 || searching) && addQuery.trim().length >= 2 && (
              <div
                className="absolute left-0 right-0 top-full z-20 mt-1.5 max-h-64 overflow-y-auto rounded-lg border shadow-lg"
                style={{
                  backgroundColor: "var(--app-surface)",
                  borderColor: "var(--app-border)",
                }}
              >
                {searching && (
                  <div
                    className="flex items-center gap-2 px-3 py-2.5 text-xs"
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
                    onClick={() => void handleAddEtf(res.symbol, res.company)}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-sm transition hover:bg-emerald-500/10"
                  >
                    <div>
                      <span className="font-semibold" style={{ color: "var(--app-text)" }}>
                        {res.symbol}
                      </span>
                      <span className="ml-2 text-xs" style={{ color: "var(--app-text-muted)" }}>
                        {res.company}
                      </span>
                    </div>
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-medium uppercase"
                      style={{ color: "var(--app-text-muted)" }}
                    >
                      {res.exchange || res.quoteType}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {addError && <p className="mt-1.5 text-xs text-rose-500">{addError}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "ALL", label: isNl ? "Alles" : "All" },
                { id: "WORLD", label: isNl ? "Wereld" : "World" },
                { id: "US", label: "US" },
                { id: "EUROPE", label: isNl ? "Europa" : "Europe" },
                { id: "EM", label: "EM" },
                { id: "THEMATIC", label: isNl ? "Thema" : "Thematic" },
                { id: "BONDS", label: isNl ? "Obligaties" : "Bonds" },
                { id: "COMMODITIES", label: isNl ? "Grondstoffen" : "Commodities" },
                { id: "CUSTOM", label: isNl ? "Eigen" : "My ETFs" },
              ] as const
            ).map((tab) => {
              const active = categoryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "hover:opacity-80"
                  }`}
                  style={
                    active
                      ? undefined
                      : {
                          backgroundColor: "var(--app-bg)",
                          borderColor: "var(--app-border)",
                          color: "var(--app-text-muted)",
                        }
                  }
                >
                  <span>{tab.label}</span>
                  <span className="opacity-70">{counts[tab.id]}</span>
                </button>
              );
            })}

            <input
              type="text"
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
              placeholder={isNl ? "Filter tabel..." : "Filter table..."}
              className="w-32 rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:ring-2 focus:ring-emerald-500/40"
              style={{
                backgroundColor: "var(--app-bg)",
                borderColor: "var(--app-border)",
                color: "var(--app-text)",
              }}
            />
          </div>
        </div>

        {/* Color grading legend */}
        <div
          className="flex flex-wrap items-center gap-3 border-t pt-3 text-xs"
          style={{ borderColor: "var(--app-border)", color: "var(--app-text-muted)" }}
        >
          <span className="font-medium" style={{ color: "var(--app-text)" }}>
            {isNl ? "Kleurcode (% onder piek):" : "Color grading (% below high):"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-slate-200 dark:bg-slate-700" />
            &lt; 10% ({isNl ? "Nabij piek" : "Near high"})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-amber-500/30" />
            10% – 25% ({isNl ? "Lichte terugval" : "Mild pullback"})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-emerald-500/25" />
            25% – 45% ({isNl ? "Interessant" : "Pullback"})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-emerald-500/45" />
            ≥ 45% ({isNl ? "Sterke korting" : "Deep discount"})
          </span>
        </div>
      </div>

      {/* Table */}
      <div
        className="overflow-hidden rounded-xl border"
        style={{
          backgroundColor: "var(--app-surface)",
          borderColor: "var(--app-border)",
        }}
      >
        {loading ? (
          <div
            className="flex items-center justify-center gap-2 py-16 text-sm"
            style={{ color: "var(--app-text-muted)" }}
          >
            <Loader2 className="h-5 w-5 animate-spin text-emerald-500" />
            {isNl ? "ETF-koersen en All-Time Highs laden..." : "Loading ETF quotes & All-Time Highs..."}
          </div>
        ) : error ? (
          <div className="py-12 text-center text-sm text-rose-500">{error}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr
                  className="border-b text-left text-xs font-semibold uppercase tracking-wider"
                  style={{
                    borderColor: "var(--app-border)",
                    color: "var(--app-text-muted)",
                    backgroundColor: "var(--app-bg)",
                  }}
                >
                  <th className="w-9 px-3 py-3" aria-label="Select" />
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("symbol")}
                      className="inline-flex items-center gap-1 hover:opacity-80"
                    >
                      Ticker {renderSortIcon("symbol")}
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("name")}
                      className="inline-flex items-center gap-1 hover:opacity-80"
                    >
                      ETF {renderSortIcon("name")}
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("oneYearHigh")}
                      className="inline-flex items-center justify-end gap-1 hover:opacity-80"
                    >
                      {isNl ? "1-jaars hoog" : "1-year high"} {renderSortIcon("oneYearHigh")}
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("allTimeHigh")}
                      className="inline-flex items-center justify-end gap-1 hover:opacity-80"
                    >
                      All Time High {renderSortIcon("allTimeHigh")}
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("closePrice")}
                      className="inline-flex items-center justify-end gap-1 hover:opacity-80"
                    >
                      {latestCloseDateLabel
                        ? `${isNl ? "Slot" : "Close"} ${latestCloseDateLabel}`
                        : isNl
                          ? "Slotkoers"
                          : "Close"}{" "}
                      {renderSortIcon("closePrice")}
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("belowOneYearHighPct")}
                      className="inline-flex items-center justify-end gap-1 hover:opacity-80"
                    >
                      {isNl ? "Onder 1J hoog" : "Below high"}{" "}
                      {renderSortIcon("belowOneYearHighPct")}
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("belowAllTimeHighPct")}
                      className="inline-flex items-center justify-end gap-1 hover:opacity-80"
                    >
                      {isNl ? "Onder ATH" : "Below ATH"}{" "}
                      {renderSortIcon("belowAllTimeHighPct")}
                    </button>
                  </th>
                  <th className="w-10 px-2 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--app-border)" }}>
                {filteredAndSorted.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-4 py-10 text-center text-sm"
                      style={{ color: "var(--app-text-muted)" }}
                    >
                      {isNl
                        ? "Geen ETF's gevonden voor dit filter."
                        : "No ETFs match this filter."}
                    </td>
                  </tr>
                ) : (
                  filteredAndSorted.map((row) => {
                    const badge = getCategoryBadge(row.category, isNl);
                    return (
                      <tr
                        key={row.symbol}
                        onClick={() =>
                          router.push(
                            finappHref(`/screener/stock?symbol=${encodeURIComponent(row.symbol)}`),
                          )
                        }
                        className="cursor-pointer transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                        style={{ borderColor: "var(--app-border)" }}
                      >
                        <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedForCompare.includes(row.symbol)}
                            disabled={
                              !selectedForCompare.includes(row.symbol) &&
                              selectedForCompare.length >= 5
                            }
                            onChange={() => toggleCompareSymbol(row.symbol)}
                            aria-label={`Select ${row.symbol} for comparison`}
                            className="h-4 w-4 cursor-pointer rounded accent-emerald-600"
                          />
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs font-semibold">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void toggleWatchlist(row.symbol, row.name);
                              }}
                              disabled={togglingSymbol === row.symbol.toUpperCase()}
                              title={
                                isStarred(row.symbol)
                                  ? isNl
                                    ? "Verwijderen uit volglijst"
                                    : "Remove from watchlist"
                                  : isNl
                                    ? "Toevoegen aan volglijst"
                                    : "Add to watchlist"
                              }
                              aria-label={`Toggle ${row.symbol} in watchlist`}
                              className="rounded p-0.5 transition hover:scale-110 disabled:opacity-50"
                            >
                              {togglingSymbol === row.symbol.toUpperCase() ? (
                                <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
                              ) : (
                                <Star
                                  className={`h-4 w-4 ${
                                    isStarred(row.symbol)
                                      ? "fill-amber-400 text-amber-400"
                                      : "text-slate-400 hover:text-amber-400"
                                  }`}
                                />
                              )}
                            </button>
                            <span style={{ color: "var(--app-text)" }}>{row.symbol}</span>
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-sans font-medium ${badge.cls}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 font-medium" style={{ color: "var(--app-text)" }}>
                          {row.name}
                        </td>
                        <td
                          className="px-4 py-2.5 text-right tabular-nums"
                          style={{ color: "var(--app-text)" }}
                        >
                          {formatPrice(row.oneYearHigh, row.currency, isNl)}
                        </td>
                        <td
                          className="px-4 py-2.5 text-right tabular-nums"
                          style={{ color: "var(--app-text)" }}
                        >
                          {formatPrice(row.allTimeHigh, row.currency, isNl)}
                        </td>
                        <td
                          className="px-4 py-2.5 text-right tabular-nums font-medium"
                          style={{ color: "var(--app-text)" }}
                        >
                          {formatPrice(row.closePrice, row.currency, isNl)}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right tabular-nums ${getBelowHighCellClass(row.belowOneYearHighPct)}`}
                        >
                          {formatPct(row.belowOneYearHighPct, isNl)}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right tabular-nums ${getBelowHighCellClass(row.belowAllTimeHighPct)}`}
                        >
                          {formatPct(row.belowAllTimeHighPct, isNl)}
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          {row.isCustom && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleRemoveEtf(row.symbol);
                              }}
                              disabled={removingSymbol === row.symbol}
                              title={isNl ? "Verwijderen" : "Remove"}
                              className="rounded p-1 text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-500 disabled:opacity-40"
                            >
                              {removingSymbol === row.symbol ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
