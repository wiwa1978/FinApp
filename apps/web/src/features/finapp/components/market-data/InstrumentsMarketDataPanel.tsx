"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, RefreshCw, Sparkles, TrendingUp } from "lucide-react";
import type {
  InstrumentMarketView,
  MarketDataSyncResult,
  PriceRefreshResult,
} from "@/features/finapp/lib/serviceTypes";
import { formatEur } from "@product/contracts";
import { MissingMarketDataBanner } from "./MissingMarketDataBanner";

interface DraftRow {
  ticker: string;
  snapshotPrice2025Eur: string;
  currentPriceEur: string;
}

function toDraft(inst: InstrumentMarketView): DraftRow {
  return {
    ticker: inst.ticker ?? "",
    snapshotPrice2025Eur:
      inst.snapshotPrice2025Eur !== null ? String(inst.snapshotPrice2025Eur) : "",
    currentPriceEur:
      inst.currentPriceEur !== null ? String(inst.currentPriceEur) : "",
  };
}

function parseOptionalPrice(raw: string): number | null {
  const trimmed = raw.trim().replace(",", ".");
  if (trimmed === "") return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error("Price must be a valid non-negative number");
  }
  return num;
}

interface InstrumentsMarketDataPanelProps {
  refreshTrigger?: number;
  onMarketDataUpdated?: () => void;
}

export function InstrumentsMarketDataPanel({
  refreshTrigger = 0,
  onMarketDataUpdated,
}: InstrumentsMarketDataPanelProps = {}) {
  const [instruments, setInstruments] = useState<InstrumentMarketView[]>([]);
  const [drafts, setDrafts] = useState<Record<string, DraftRow>>({});
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [savingIsin, setSavingIsin] = useState<string | null>(null);
  const [savedIsin, setSavedIsin] = useState<string | null>(null);
  const [highlightedIsin, setHighlightedIsin] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [syncWarnings, setSyncWarnings] = useState<string[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const autoSyncedIsinsRef = useRef<Set<string>>(new Set());
  const autoSyncInFlightRef = useRef(false);
  const onMarketDataUpdatedRef = useRef(onMarketDataUpdated);
  useEffect(() => {
    onMarketDataUpdatedRef.current = onMarketDataUpdated;
  }, [onMarketDataUpdated]);

  const applyInstruments = useCallback((rows: InstrumentMarketView[]) => {
    setInstruments(rows);
    setDrafts(() => {
      const next: Record<string, DraftRow> = {};
      for (const row of rows) {
        next[row.isin] = toDraft(row);
      }
      return next;
    });
  }, []);

  const runSync = useCallback(async () => {
    setSyncing(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setSyncWarnings([]);
    try {
      const res = await finappFetch("/api/market-data/sync", { method: "POST" });
      const data = (await res.json()) as {
        summary?: MarketDataSyncResult;
        instruments?: InstrumentMarketView[];
        error?: string;
      };
      if (!res.ok || !data.instruments || !data.summary) {
        throw new Error(data.error ?? "Market data sync failed");
      }
      applyInstruments(data.instruments);
      const s = data.summary;
      setStatusMessage(
        `Synced: ${s.tickersResolved} ticker(s), ${s.snapshotsFetched} 2025-12-31 snapshot(s), ${s.currentPricesUpdated} price(s), ${s.fxRatesBackfilled} ECB FX rate(s).`
      );
      setSyncWarnings(s.warnings.map((w) => w.message));
      onMarketDataUpdatedRef.current?.();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Market data sync failed"
      );
    } finally {
      setSyncing(false);
    }
  }, [applyInstruments]);

  const loadInstruments = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await finappFetch("/api/instruments", { cache: "no-store" });
      if (!res.ok) {
        throw new Error("Failed to load Instruments");
      }
      const data = (await res.json()) as { instruments: InstrumentMarketView[] };
      applyInstruments(data.instruments);

      const unresolved = data.instruments.filter(
        (inst) =>
          (inst.missingTicker || inst.missingSnapshot) &&
          !autoSyncedIsinsRef.current.has(inst.isin)
      );
      if (unresolved.length > 0 && !autoSyncInFlightRef.current) {
        for (const inst of unresolved) {
          autoSyncedIsinsRef.current.add(inst.isin);
        }
        autoSyncInFlightRef.current = true;
        setLoading(false);
        try {
          await runSync();
        } finally {
          autoSyncInFlightRef.current = false;
        }
        return;
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load Instruments"
      );
    } finally {
      setLoading(false);
    }
  }, [applyInstruments, runSync]);

  useEffect(() => {
    void loadInstruments();
  }, [loadInstruments, refreshTrigger]);

  const handleFocusInstrument = useCallback(
    (isin: string, field: "ticker" | "snapshot") => {
      setHighlightedIsin(isin);
      const refKey = `${isin}:${field}`;
      const el = inputRefs.current[refKey];
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.focus();
        el.select();
      }
      window.setTimeout(() => {
        setHighlightedIsin((curr) => (curr === isin ? null : curr));
      }, 2500);
    },
    []
  );

  const handleSyncAll = async () => {
    await runSync();
  };

  const handleRefreshPrices = async () => {
    setRefreshing(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await finappFetch("/api/market-data/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = (await res.json()) as {
        result?: PriceRefreshResult;
        instruments?: InstrumentMarketView[];
        error?: string;
      };
      if (!res.ok || !data.instruments || !data.result) {
        throw new Error(data.error ?? "Failed to refresh market prices");
      }
      applyInstruments(data.instruments);
      setStatusMessage(
        `Refreshed ${data.result.updated} market price(s)` +
          (data.result.skippedManual > 0
            ? ` (${data.result.skippedManual} manual override preserved)`
            : "") +
          "."
      );
      onMarketDataUpdated?.();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to refresh market prices"
      );
    } finally {
      setRefreshing(false);
    }
  };

  const handleSaveRow = async (inst: InstrumentMarketView) => {
    const draft = drafts[inst.isin];
    if (!draft) return;

    setSavingIsin(inst.isin);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const payload: {
        ticker?: string | null;
        snapshotPrice2025Eur?: number | null;
        currentPriceEur?: number | null;
      } = {};

      const nextTicker = draft.ticker.trim().toUpperCase() || null;
      if (nextTicker !== (inst.ticker ?? null)) {
        payload.ticker = nextTicker;
      }

      const nextSnapshot = parseOptionalPrice(draft.snapshotPrice2025Eur);
      if (nextSnapshot !== inst.snapshotPrice2025Eur) {
        payload.snapshotPrice2025Eur = nextSnapshot;
      }

      const nextCurrent = parseOptionalPrice(draft.currentPriceEur);
      if (nextCurrent !== inst.currentPriceEur) {
        payload.currentPriceEur = nextCurrent;
      }

      if (Object.keys(payload).length === 0) {
        setSavingIsin(null);
        return;
      }

      const res = await finappFetch(`/api/instruments/${encodeURIComponent(inst.isin)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = (await res.json()) as {
        instrument?: InstrumentMarketView;
        error?: string;
      };
      if (!res.ok || !data.instrument) {
        throw new Error(data.error ?? "Failed to save Instrument override");
      }

      const updatedInst = data.instrument;
      setInstruments((prev) =>
        prev.map((row) => (row.isin === updatedInst.isin ? updatedInst : row))
      );
      setDrafts((prev) => ({
        ...prev,
        [updatedInst.isin]: toDraft(updatedInst),
      }));
      setSavedIsin(updatedInst.isin);
      onMarketDataUpdated?.();
      window.setTimeout(() => {
        setSavedIsin((curr) => (curr === updatedInst.isin ? null : curr));
      }, 2000);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to save Instrument override"
      );
    } finally {
      setSavingIsin(null);
    }
  };

  const isRowDirty = (inst: InstrumentMarketView): boolean => {
    const draft = drafts[inst.isin];
    if (!draft) return false;
    const base = toDraft(inst);
    return (
      draft.ticker.trim().toUpperCase() !== base.ticker.trim().toUpperCase() ||
      draft.snapshotPrice2025Eur.trim() !== base.snapshotPrice2025Eur.trim() ||
      draft.currentPriceEur.trim() !== base.currentPriceEur.trim()
    );
  };

  return (
    <section className="space-y-4">
      <MissingMarketDataBanner
        instruments={instruments}
        onFocusInstrument={handleFocusInstrument}
      />

      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <TrendingUp className="h-4 w-4 text-emerald-400" />
              <span>Instruments, 2025-12-31 Snapshot Prices &amp; Market Data</span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Auto-resolve ISINs via Yahoo Finance (EUR/European exchanges first),
              fetch 2025-12-31 Snapshot Prices with ECB FX conversion, or override
              values inline.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSyncAll}
              disabled={syncing || refreshing || instruments.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{syncing ? "Syncing..." : "Sync Market Data & FX"}</span>
            </button>

            <button
              type="button"
              onClick={handleRefreshPrices}
              disabled={refreshing || syncing || instruments.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              <span>{refreshing ? "Refreshing..." : "Refresh Prices"}</span>
            </button>
          </div>
        </div>

        {statusMessage && (
          <div className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-200">
            {statusMessage}
          </div>
        )}

        {syncWarnings.length > 0 && (
          <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
            <ul className="list-disc space-y-0.5 pl-4">
              {syncWarnings.map((warning, idx) => (
                <li key={idx}>{warning}</li>
              ))}
            </ul>
          </div>
        )}

        {errorMessage && (
          <div className="mt-3 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
            {errorMessage}
          </div>
        )}

        {loading ? (
          <p className="mt-4 text-sm text-slate-400">Loading Instruments...</p>
        ) : instruments.length === 0 ? (
          <p className="mt-4 text-sm text-slate-400">
            No Instruments yet. Import broker statements or add transactions to
            populate Instruments and fetch 2025-12-31 Snapshot Prices.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Instrument / ISIN</th>
                  <th className="py-2.5 pr-4 font-medium">Yahoo Ticker</th>
                  <th className="py-2.5 pr-4 font-medium">
                    2025-12-31 Snapshot (€)
                  </th>
                  <th className="py-2.5 pr-4 font-medium">
                    Current Price (€)
                  </th>
                  <th className="py-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {instruments.map((inst) => {
                  const draft = drafts[inst.isin] ?? toDraft(inst);
                  const dirty = isRowDirty(inst);
                  const isHighlighted = highlightedIsin === inst.isin;

                  return (
                    <tr
                      key={inst.isin}
                      id={`instrument-${inst.isin}`}
                      className={`transition ${
                        isHighlighted
                          ? "bg-amber-500/10 ring-1 ring-inset ring-amber-400/50"
                          : "hover:bg-slate-950/40"
                      }`}
                    >
                      <td className="py-3 pr-4 align-top">
                        <div className="font-medium text-slate-100">
                          {inst.name}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                          <span className="font-mono text-slate-300">
                            {inst.isin}
                          </span>
                          <span>·</span>
                          <span>{inst.currency}</span>
                          {inst.hasPre2026Holding && (
                            <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-medium text-indigo-300">
                              Pre-2026
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 pr-4 align-top">
                        <input
                          ref={(el) => {
                            inputRefs.current[`${inst.isin}:ticker`] = el;
                          }}
                          type="text"
                          value={draft.ticker}
                          placeholder="e.g. IWDA.AS"
                          aria-label={`Ticker for ${inst.isin}`}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [inst.isin]: {
                                ...draft,
                                ticker: e.target.value,
                              },
                            }))
                          }
                          className={`w-32 rounded-md border px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:outline-none focus:ring-2 ${
                            inst.missingTicker
                              ? "border-amber-500/60 bg-amber-950/30 focus:ring-amber-400/50"
                              : "border-slate-700 bg-slate-950 focus:ring-emerald-500/40"
                          }`}
                        />
                        {inst.missingTicker && (
                          <div className="mt-1 text-[11px] text-amber-300">
                            Unresolved ticker
                          </div>
                        )}
                      </td>

                      <td className="py-3 pr-4 align-top">
                        <div className="flex items-center gap-1.5">
                          <input
                            ref={(el) => {
                              inputRefs.current[`${inst.isin}:snapshot`] = el;
                            }}
                            type="number"
                            step="any"
                            min="0"
                            value={draft.snapshotPrice2025Eur}
                            placeholder={
                              inst.hasPre2026Holding ? "Required" : "Optional"
                            }
                            aria-label={`2025-12-31 Snapshot Price EUR for ${inst.isin}`}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [inst.isin]: {
                                  ...draft,
                                  snapshotPrice2025Eur: e.target.value,
                                },
                              }))
                            }
                            className={`w-32 rounded-md border px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:outline-none focus:ring-2 ${
                              inst.missingSnapshot
                                ? "border-amber-500/60 bg-amber-950/30 focus:ring-amber-400/50"
                                : "border-slate-700 bg-slate-950 focus:ring-emerald-500/40"
                            }`}
                          />
                          {inst.snapshotPriceManual && (
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                              Manual
                            </span>
                          )}
                        </div>
                        {inst.missingSnapshot ? (
                          <div className="mt-1 text-[11px] text-amber-300">
                            Missing 2025-12-31 Snapshot Price
                          </div>
                        ) : inst.snapshotPrice2025Eur !== null ? (
                          <div className="mt-1 text-[11px] text-slate-500">
                            {formatEur(inst.snapshotPrice2025Eur)}
                          </div>
                        ) : null}
                      </td>

                      <td className="py-3 pr-4 align-top">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={draft.currentPriceEur}
                            placeholder="—"
                            aria-label={`Current Market Price EUR for ${inst.isin}`}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [inst.isin]: {
                                  ...draft,
                                  currentPriceEur: e.target.value,
                                },
                              }))
                            }
                            className="w-32 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                          />
                          {inst.currentPriceManual && (
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                              Manual
                            </span>
                          )}
                        </div>
                        {inst.currentPriceEur !== null && (
                          <div className="mt-1 text-[11px] text-slate-500">
                            {formatEur(inst.currentPriceEur)}
                            {inst.currentPriceUpdatedAt
                              ? ` · ${inst.currentPriceUpdatedAt.slice(0, 10)}`
                              : ""}
                          </div>
                        )}
                      </td>

                      <td className="py-3 text-right align-top">
                        <button
                          type="button"
                          onClick={() => handleSaveRow(inst)}
                          disabled={!dirty || savingIsin === inst.isin}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-100 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {savedIsin === inst.isin ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                              <span className="text-emerald-300">Saved</span>
                            </>
                          ) : savingIsin === inst.isin ? (
                            <span>Saving...</span>
                          ) : (
                            <span>Save</span>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
