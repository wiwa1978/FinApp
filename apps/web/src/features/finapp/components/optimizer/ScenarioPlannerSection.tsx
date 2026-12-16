"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Check,
  Edit3,
  LineChart,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApp } from "@/features/finapp/components/AppProvider";
import type {
  ScenarioComparisonResult,
  ScenarioDefinition,
  ScenarioPlannedTrade,
  ScenarioResult,
  ScenarioTradeAction,
} from "@product/core";
import type { SavedScenarioRecord } from "@/features/finapp/lib/serviceTypes";
import { formatEur } from "@product/contracts";

interface InstrumentOption {
  isin: string;
  name: string;
  ticker: string | null;
  currentPriceEur: number | null;
}

interface ScenariosListResponse {
  taxpayerId: string;
  scenarios: SavedScenarioRecord[];
  presets: ScenarioDefinition[];
  error?: string;
}

interface CompareResponse {
  comparison: ScenarioComparisonResult;
  error?: string;
}

interface EditableTradeRow {
  id: string;
  year: number;
  accountId: string;
  isin: string;
  action: ScenarioTradeAction;
  quantity: string;
  overrideUnitPriceEur: string;
}

const SCENARIO_COLORS = ["#10b981", "#38bdf8", "#a78bfa"] as const;

const HORIZON_OPTIONS = [3, 5, 7, 10] as const;

type YearlyChartMetric = "EXEMPTION_AND_CF" | "COSTS";

function shortLabel(name: string): string {
  if (name.length <= 24) return name;
  return `${name.slice(0, 22)}…`;
}

function formatCompactEur(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    return `€${(value / 1_000_000).toFixed(1)}M`;
  }
  if (abs >= 1_000) {
    return `€${(value / 1_000).toFixed(0)}k`;
  }
  return `€${Math.round(value)}`;
}

export interface ScenarioPlannerState {
  horizonYears: number;
  growthRatePercent: string;
  loading: boolean;
  comparison: ScenarioComparisonResult | null;
}

export function ScenarioPlannerSection({
  onStateChange,
}: {
  onStateChange?: (state: ScenarioPlannerState) => void;
}) {
  const { messages, activeTaxpayerId, activeTaxProfile, accounts } = useApp();

  const startYear = activeTaxProfile?.startYear ?? 2026;

  const [horizonYears, setHorizonYears] = useState<number>(5);
  const [growthRatePercent, setGrowthRatePercent] = useState<string>("7");

  const [presets, setPresets] = useState<ScenarioDefinition[]>([]);
  const [savedScenarios, setSavedScenarios] = useState<SavedScenarioRecord[]>(
    []
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([
    "preset-hold-baseline",
    "preset-annual-harvest",
    "preset-do-nothing-2026-sell-2027",
  ]);
  const [instruments, setInstruments] = useState<InstrumentOption[]>([]);

  const [comparison, setComparison] = useState<ScenarioComparisonResult | null>(
    null
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [yearlyMetric, setYearlyMetric] =
    useState<YearlyChartMetric>("EXEMPTION_AND_CF");

  useEffect(() => {
    onStateChange?.({
      horizonYears,
      growthRatePercent,
      loading,
      comparison,
    });
  }, [horizonYears, growthRatePercent, loading, comparison, onStateChange]);

  // Custom Plan Editor state
  const [editorOpen, setEditorOpen] = useState<boolean>(false);
  const [editingScenarioId, setEditingScenarioId] = useState<string | null>(
    null
  );
  const [planName, setPlanName] = useState<string>("");
  const [tradeRows, setTradeRows] = useState<EditableTradeRow[]>([]);
  const [savingPlan, setSavingPlan] = useState<boolean>(false);
  const [editorError, setEditorError] = useState<string | null>(null);

  const taxpayerAccounts = useMemo(() => {
    if (!activeTaxpayerId) return accounts;
    return accounts.filter((acc) =>
      acc.ownerships.some(
        (o) => o.taxpayerId === activeTaxpayerId && o.ownershipShare > 0
      )
    );
  }, [accounts, activeTaxpayerId]);

  const horizonYearChoices = useMemo(() => {
    const years: number[] = [];
    for (let i = 0; i < horizonYears; i++) {
      years.push(startYear + i);
    }
    return years;
  }, [startYear, horizonYears]);

  const loadMetadata = useCallback(async () => {
    if (!activeTaxpayerId) return;
    try {
      const [scenRes, instRes] = await Promise.all([
        finappFetch(`/api/scenarios?taxpayerId=${encodeURIComponent(activeTaxpayerId)}`,
          { cache: "no-store" }
        ),
        finappFetch("/api/instruments", { cache: "no-store" }),
      ]);

      if (scenRes.ok) {
        const data = (await scenRes.json()) as ScenariosListResponse;
        setPresets(data.presets);
        setSavedScenarios(data.scenarios);
        setSelectedIds((prev) => {
          const validIds = new Set([
            ...data.presets.map((p) => p.id),
            ...data.scenarios.map((s) => s.id),
          ]);
          const filtered = prev.filter((id) => validIds.has(id));
          if (filtered.length >= 2) return filtered.slice(0, 3);
          return data.presets.slice(0, 3).map((p) => p.id);
        });
      }

      if (instRes.ok) {
        const instData = (await instRes.json()) as {
          instruments?: InstrumentOption[];
        };
        setInstruments(instData.instruments ?? []);
      }
    } catch {
      // Non-fatal metadata load error handled on compare
    }
  }, [activeTaxpayerId]);

  useEffect(() => {
    void loadMetadata();
  }, [loadMetadata]);

  const runComparison = useCallback(
    async (
      idsToCompare: string[],
      nextHorizon: number,
      nextGrowthPctText: string
    ) => {
      if (!activeTaxpayerId || idsToCompare.length === 0) return;

      const parsedGrowth = Number(nextGrowthPctText);
      if (
        !Number.isFinite(parsedGrowth) ||
        parsedGrowth < -50 ||
        parsedGrowth > 100
      ) {
        setError("Expected annual return must be between -50% and 100%.");
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const res = await finappFetch("/api/scenarios/compare", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            taxpayerId: activeTaxpayerId,
            horizonYears: nextHorizon,
            annualGrowthRate: parsedGrowth / 100,
            scenarioIds: idsToCompare.slice(0, 3),
          }),
        });
        const data = (await res.json()) as CompareResponse;
        if (!res.ok) {
          throw new Error(data.error ?? `Comparison failed (${res.status})`);
        }
        setComparison(data.comparison);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to compare scenarios"
        );
      } finally {
        setLoading(false);
      }
    },
    [activeTaxpayerId]
  );

  useEffect(() => {
    if (activeTaxpayerId && selectedIds.length > 0) {
      void runComparison(selectedIds, horizonYears, growthRatePercent);
    }
  }, [activeTaxpayerId, selectedIds, horizonYears]);

  const toggleScenarioSelection = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 1) return prev; // Keep at least 1 selected
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 3) {
        // Replace oldest non-first item to keep max 3
        return [...prev.slice(0, 2), id];
      }
      return [...prev, id];
    });
  };

  const openNewCustomPlan = () => {
    setEditingScenarioId(null);
    setPlanName("Custom Tax Plan");
    const defaultAccountId = taxpayerAccounts[0]?.id ?? "";
    const defaultIsin = instruments[0]?.isin ?? "";
    setTradeRows([
      {
        id: crypto.randomUUID(),
        year: startYear,
        accountId: defaultAccountId,
        isin: defaultIsin,
        action: "SELL_AND_REBUY",
        quantity: "100",
        overrideUnitPriceEur: "",
      },
    ]);
    setEditorError(null);
    setEditorOpen(true);
  };

  const openEditCustomPlan = (saved: SavedScenarioRecord) => {
    setEditingScenarioId(saved.id);
    setPlanName(saved.name);
    setTradeRows(
      saved.plannedTrades.map((t) => ({
        id: t.id,
        year: t.year,
        accountId: t.accountId,
        isin: t.isin,
        action: t.action,
        quantity: String(t.quantity),
        overrideUnitPriceEur:
          t.overrideUnitPriceEur !== null &&
          t.overrideUnitPriceEur !== undefined
            ? String(t.overrideUnitPriceEur)
            : "",
      }))
    );
    setEditorError(null);
    setEditorOpen(true);
  };

  const addTradeRow = () => {
    setTradeRows((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        year: startYear,
        accountId: taxpayerAccounts[0]?.id ?? "",
        isin: instruments[0]?.isin ?? "",
        action: "SELL_AND_REBUY",
        quantity: "50",
        overrideUnitPriceEur: "",
      },
    ]);
  };

  const updateTradeRow = (
    rowId: string,
    patch: Partial<EditableTradeRow>
  ) => {
    setTradeRows((prev) =>
      prev.map((row) => (row.id === rowId ? { ...row, ...patch } : row))
    );
  };

  const removeTradeRow = (rowId: string) => {
    setTradeRows((prev) => prev.filter((row) => row.id !== rowId));
  };

  const handleSaveCustomPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTaxpayerId) return;

    const trimmedName = planName.trim();
    if (!trimmedName) {
      setEditorError("Enter a name for the custom scenario.");
      return;
    }

    const plannedTrades: ScenarioPlannedTrade[] = [];
    for (const row of tradeRows) {
      const qty = Number(row.quantity);
      if (!row.accountId || !row.isin) {
        setEditorError("Every planned trade must select an Account and Instrument.");
        return;
      }
      if (!Number.isFinite(qty) || qty <= 0) {
        setEditorError("Planned trade quantity must be a positive number.");
        return;
      }
      const overrideText = row.overrideUnitPriceEur.trim();
      let overrideUnitPriceEur: number | null = null;
      if (overrideText !== "") {
        const parsedPrice = Number(overrideText);
        if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
          setEditorError("Price override must be a positive EUR number.");
          return;
        }
        overrideUnitPriceEur = parsedPrice;
      }

      plannedTrades.push({
        id: row.id,
        year: row.year,
        accountId: row.accountId,
        isin: row.isin,
        action: row.action,
        quantity: qty,
        overrideUnitPriceEur,
      });
    }

    const parsedGrowth = Number(growthRatePercent);
    const annualGrowthRate = Number.isFinite(parsedGrowth)
      ? parsedGrowth / 100
      : 0.07;

    setSavingPlan(true);
    setEditorError(null);
    try {
      const url = editingScenarioId
        ? `/api/scenarios/${encodeURIComponent(editingScenarioId)}`
        : "/api/scenarios";
      const method = editingScenarioId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taxpayerId: activeTaxpayerId,
          name: trimmedName,
          horizonYears,
          annualGrowthRate,
          preset: "CUSTOM",
          plannedTrades,
        }),
      });
      const json = (await res.json()) as {
        scenario?: SavedScenarioRecord;
        error?: string;
      };
      if (!res.ok || !json.scenario) {
        throw new Error(json.error ?? `Save failed (${res.status})`);
      }

      const savedId = json.scenario.id;
      await loadMetadata();
      setSelectedIds((prev) => {
        if (prev.includes(savedId)) return prev;
        if (prev.length >= 3) return [...prev.slice(0, 2), savedId];
        return [...prev, savedId];
      });
      setEditorOpen(false);
    } catch (err) {
      setEditorError(
        err instanceof Error ? err.message : "Failed to save custom scenario"
      );
    } finally {
      setSavingPlan(false);
    }
  };

  const handleDeleteCustomPlan = async (id: string) => {
    try {
      const res = await finappFetch(`/api/scenarios/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) return;
      await loadMetadata();
      setSelectedIds((prev) => {
        const next = prev.filter((item) => item !== id);
        return next.length > 0 ? next : ["preset-hold-baseline", "preset-annual-harvest"];
      });
    } catch {
      // Ignore transient error
    }
  };

  // --- Recharts datasets ---
  const lifetimeCostChartData = useMemo(() => {
    if (!comparison) return [];
    return comparison.scenarios.map((s) => ({
      name: shortLabel(s.scenario.name),
      fullName: s.scenario.name,
      annualTaxEur: Number(s.totals.totalAnnualTaxPaidEur.toFixed(2)),
      terminalTaxEur: Number(s.totals.terminalLiquidationTaxEur.toFixed(2)),
      frictionCostEur: Number(s.totals.totalLifetimeFrictionEur.toFixed(2)),
      netWealthEur: Number(s.totals.totalNetWealthEur.toFixed(2)),
    }));
  }, [comparison]);

  const yearlyComparisonChartData = useMemo(() => {
    if (!comparison || comparison.scenarios.length === 0) return [];
    const first = comparison.scenarios[0]!;
    return first.years.map((y, idx) => {
      const row: Record<string, string | number> = {
        year: String(y.year),
      };
      comparison.scenarios.forEach((sc, sIdx) => {
        const ym = sc.years[idx];
        row[`exemption_${sIdx}`] = Number((ym?.exemptionUsedEur ?? 0).toFixed(2));
        row[`cf_${sIdx}`] = Number((ym?.carryForwardEndEur ?? 0).toFixed(2));
        row[`tax_${sIdx}`] = Number((ym?.taxDueEur ?? 0).toFixed(2));
        row[`friction_${sIdx}`] = Number((ym?.frictionCostEur ?? 0).toFixed(2));
      });
      return row;
    });
  }, [comparison]);

  const baselineNetWealth = useMemo(() => {
    if (!comparison || comparison.scenarios.length === 0) return null;
    const hold = comparison.scenarios.find(
      (s) => s.scenario.preset === "HOLD_BASELINE"
    );
    return (hold ?? comparison.scenarios[0]!).totals.totalNetWealthEur;
  }, [comparison]);

  const allAvailableScenarios = useMemo(() => {
    return [
      ...presets.map((p) => ({
        id: p.id,
        name: p.name,
        isCustom: false,
        saved: null as SavedScenarioRecord | null,
      })),
      ...savedScenarios.map((s) => ({
        id: s.id,
        name: s.name,
        isCustom: true,
        saved: s,
      })),
    ];
  }, [presets, savedScenarios]);

  return (
    <section className="space-y-6 rounded-xl border border-slate-800 bg-slate-900/70 p-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <LineChart className="h-5 w-5 text-sky-400" />
            <h2 className="text-lg font-semibold text-slate-100">
              {messages.optimizer.sectionBTitle}
            </h2>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            {messages.optimizer.sectionBSubtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={openNewCustomPlan}
          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-2 text-xs font-medium text-sky-200 transition hover:bg-sky-500/25"
        >
          <Plus className="h-3.5 w-3.5" />
          New Custom Plan
        </button>
      </div>

      {/* Controls Bar */}
      <div className="grid gap-4 rounded-lg border border-slate-800 bg-slate-950/60 p-4 lg:grid-cols-12">
        <div className="lg:col-span-3">
          <label className="block text-xs font-medium text-slate-400">
            Horizon ({startYear}–{startYear + horizonYears - 1})
          </label>
          <div className="mt-1.5 flex gap-1.5">
            {HORIZON_OPTIONS.map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHorizonYears(h)}
                className={`flex-1 rounded-md border px-2 py-1.5 text-xs font-medium transition ${
                  horizonYears === h
                    ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-200"
                    : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600"
                }`}
              >
                {h}Y
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-3">
          <label
            htmlFor="scenario-growth-rate"
            className="block text-xs font-medium text-slate-400"
          >
            Expected Annual Return (%)
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id="scenario-growth-rate"
              type="number"
              step="0.5"
              min="-50"
              max="100"
              value={growthRatePercent}
              onChange={(e) => setGrowthRatePercent(e.target.value)}
              className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-100 tabular-nums focus:border-sky-500 focus:outline-none"
            />
            <button
              type="button"
              disabled={loading}
              onClick={() =>
                void runComparison(selectedIds, horizonYears, growthRatePercent)
              }
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-emerald-500 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Compare
            </button>
          </div>
        </div>

        {/* Scenario Selector (pick 2-3 scenarios) */}
        <div className="lg:col-span-6">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">
              Select 2–3 Scenarios to Compare ({selectedIds.length}/3 selected)
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {allAvailableScenarios.map((item) => {
              const isSelected = selectedIds.includes(item.id);
              return (
                <div
                  key={item.id}
                  className={`inline-flex items-center gap-1 rounded-md border text-xs transition ${
                    isSelected
                      ? "border-sky-500/50 bg-sky-500/15 text-sky-100"
                      : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleScenarioSelection(item.id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 font-medium"
                  >
                    <span
                      className={`flex h-3.5 w-3.5 items-center justify-center rounded border ${
                        isSelected
                          ? "border-sky-400 bg-sky-500 text-slate-950"
                          : "border-slate-600"
                      }`}
                    >
                      {isSelected && <Check className="h-2.5 w-2.5" />}
                    </span>
                    <span>{item.name}</span>
                  </button>
                  {item.isCustom && item.saved && (
                    <div className="flex items-center border-l border-slate-700/80 pr-1">
                      <button
                        type="button"
                        title="Edit Custom Plan"
                        onClick={() => openEditCustomPlan(item.saved!)}
                        className="p-1 text-slate-400 hover:text-sky-300"
                      >
                        <Edit3 className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        title="Delete Custom Plan"
                        onClick={() => void handleDeleteCustomPlan(item.id)}
                        className="p-1 text-slate-400 hover:text-rose-400"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Custom Plan Editor */}
      {editorOpen && (
        <form
          onSubmit={handleSaveCustomPlan}
          className="space-y-4 rounded-lg border border-sky-500/30 bg-slate-950/90 p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-sky-200">
              {editingScenarioId
                ? "Edit Custom Plan Scenario"
                : "Create Custom Plan Scenario"}
            </h3>
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-400">
                Scenario Name
              </label>
              <input
                type="text"
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="e.g. Partial Harvest 2026 + 2028"
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div className="flex items-end justify-end">
              <button
                type="button"
                onClick={addTradeRow}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-600"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Planned Trade
              </button>
            </div>
          </div>

          {tradeRows.length === 0 ? (
            <p className="rounded-md border border-dashed border-slate-800 p-3 text-center text-xs text-slate-400">
              No planned trades yet. Click &ldquo;Add Planned Trade&rdquo; to
              schedule sells, buys, or sell-and-rebuy step-ups per year.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="pb-2 pr-2 font-medium">Year</th>
                    <th className="pb-2 pr-2 font-medium">Account</th>
                    <th className="pb-2 pr-2 font-medium">Instrument</th>
                    <th className="pb-2 pr-2 font-medium">Action</th>
                    <th className="pb-2 pr-2 font-medium">Quantity</th>
                    <th className="pb-2 pr-2 font-medium">
                      Price Override (€, optional)
                    </th>
                    <th className="pb-2 font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {tradeRows.map((row) => (
                    <tr key={row.id}>
                      <td className="py-2 pr-2">
                        <select
                          value={row.year}
                          onChange={(e) =>
                            updateTradeRow(row.id, {
                              year: Number(e.target.value),
                            })
                          }
                          className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
                        >
                          {horizonYearChoices.map((yr) => (
                            <option key={yr} value={yr}>
                              {yr}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 pr-2">
                        <select
                          value={row.accountId}
                          onChange={(e) =>
                            updateTradeRow(row.id, {
                              accountId: e.target.value,
                            })
                          }
                          className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
                        >
                          <option value="">Select Account</option>
                          {taxpayerAccounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 pr-2">
                        <select
                          value={row.isin}
                          onChange={(e) =>
                            updateTradeRow(row.id, { isin: e.target.value })
                          }
                          className="max-w-[200px] rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
                        >
                          <option value="">Select Instrument</option>
                          {instruments.map((inst) => (
                            <option key={inst.isin} value={inst.isin}>
                              {inst.ticker ? `${inst.ticker} · ` : ""}
                              {inst.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 pr-2">
                        <select
                          value={row.action}
                          onChange={(e) =>
                            updateTradeRow(row.id, {
                              action: e.target.value as ScenarioTradeAction,
                            })
                          }
                          className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
                        >
                          <option value="SELL_AND_REBUY">
                            Sell &amp; Rebuy (Step-Up)
                          </option>
                          <option value="SELL">Sell (Cash Out)</option>
                          <option value="BUY">Buy</option>
                        </select>
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={row.quantity}
                          onChange={(e) =>
                            updateTradeRow(row.id, { quantity: e.target.value })
                          }
                          className="w-24 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100 tabular-nums"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder="Projected"
                          value={row.overrideUnitPriceEur}
                          onChange={(e) =>
                            updateTradeRow(row.id, {
                              overrideUnitPriceEur: e.target.value,
                            })
                          }
                          className="w-28 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100 tabular-nums"
                        />
                      </td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={() => removeTradeRow(row.id)}
                          className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {editorError && (
            <p className="text-xs text-rose-400">{editorError}</p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingPlan}
              className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {savingPlan ? "Saving..." : "Save Custom Plan"}
            </button>
          </div>
        </form>
      )}

      {/* Error */}
      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Side-by-Side Comparison Cards */}
      {comparison && comparison.scenarios.length > 0 && (
        <div className="space-y-6">
          <div
            className={`grid gap-4 ${
              comparison.scenarios.length === 1
                ? "grid-cols-1"
                : comparison.scenarios.length === 2
                  ? "md:grid-cols-2"
                  : "md:grid-cols-3"
            }`}
          >
            {comparison.scenarios.map((res: ScenarioResult, idx: number) => {
              const isBest = res.scenario.id === comparison.bestScenarioId;
              const deltaVsBaseline =
                baselineNetWealth !== null
                  ? res.totals.totalNetWealthEur - baselineNetWealth
                  : 0;

              return (
                <div
                  key={res.scenario.id}
                  className={`flex flex-col justify-between rounded-xl border p-4 ${
                    isBest
                      ? "border-emerald-500/40 bg-emerald-950/20"
                      : "border-slate-800 bg-slate-950/60"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{
                            backgroundColor:
                              SCENARIO_COLORS[idx % SCENARIO_COLORS.length],
                          }}
                        />
                        <h3 className="text-sm font-semibold text-slate-100">
                          {res.scenario.name}
                        </h3>
                      </div>
                      {isBest && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                          <Trophy className="h-3 w-3" />
                          Best Net Wealth
                        </span>
                      )}
                    </div>

                    <div className="mt-4">
                      <p className="text-xs text-slate-400">
                        Total Net Wealth ({res.endYear} end)
                      </p>
                      <p className="mt-0.5 text-2xl font-bold text-slate-50 tabular-nums">
                        {formatEur(res.totals.totalNetWealthEur)}
                      </p>
                      {Math.abs(deltaVsBaseline) > 0.01 && (
                        <p
                          className={`mt-0.5 text-xs font-medium tabular-nums ${
                            deltaVsBaseline > 0
                              ? "text-emerald-400"
                              : "text-rose-400"
                          }`}
                        >
                          {deltaVsBaseline > 0 ? "+" : ""}
                          {formatEur(deltaVsBaseline)} vs. Baseline
                        </p>
                      )}
                    </div>

                    <dl className="mt-4 space-y-2 border-t border-slate-800/80 pt-3 text-xs">
                      <div className="flex justify-between">
                        <dt className="text-slate-400">
                          Total Annual Exemption Used
                        </dt>
                        <dd className="font-medium text-emerald-300 tabular-nums">
                          {formatEur(res.totals.totalExemptionUsedEur)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-400">
                          Ending Carry-Forward Balance
                        </dt>
                        <dd className="font-medium text-sky-300 tabular-nums">
                          {formatEur(res.totals.endingCarryForwardEur)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-400">Annual Tax Paid</dt>
                        <dd className="font-medium text-amber-300 tabular-nums">
                          {formatEur(res.totals.totalAnnualTaxPaidEur)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-400">
                          Terminal Liquidation Tax
                        </dt>
                        <dd className="font-medium text-rose-300 tabular-nums">
                          {formatEur(res.totals.terminalLiquidationTaxEur)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-400">
                          Total Friction Cost Paid
                        </dt>
                        <dd className="font-medium text-slate-200 tabular-nums">
                          {formatEur(res.totals.totalLifetimeFrictionEur)}
                        </dd>
                      </div>
                      <div className="flex justify-between border-t border-slate-800/60 pt-2">
                        <dt className="font-medium text-slate-300">
                          Total Lifetime Tax + Friction
                        </dt>
                        <dd className="font-semibold text-rose-200 tabular-nums">
                          {formatEur(res.totals.totalLifetimeCostEur)}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Recharts Stacked Bar Charts */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Chart 1: Lifetime Tax & Friction Stacked Bar Chart */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="mb-3 flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-amber-400" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">
                    Lifetime Tax &amp; Friction Cost Comparison
                  </h3>
                  <p className="text-xs text-slate-400">
                    Annual tax + Terminal Liquidation Tax + total Friction Cost
                    (lower is better)
                  </p>
                </div>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={lifetimeCostChartData}
                    margin={{ top: 10, right: 16, left: 4, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                      axisLine={{ stroke: "#334155" }}
                    />
                    <YAxis
                      tickFormatter={formatCompactEur}
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                      axisLine={{ stroke: "#334155" }}
                    />
                    <Tooltip
                      formatter={(value) => formatEur(Number(value ?? 0))}
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        borderColor: "#334155",
                        borderRadius: "0.5rem",
                        fontSize: "12px",
                        color: "#f1f5f9",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Bar
                      dataKey="annualTaxEur"
                      name="Annual Tax Paid"
                      stackId="cost"
                      fill="#f59e0b"
                      radius={[0, 0, 0, 0]}
                    />
                    <Bar
                      dataKey="terminalTaxEur"
                      name="Terminal Liquidation Tax"
                      stackId="cost"
                      fill="#f43f5e"
                      radius={[0, 0, 0, 0]}
                    />
                    <Bar
                      dataKey="frictionCostEur"
                      name="Friction Cost Paid"
                      stackId="cost"
                      fill="#38bdf8"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: Year-by-Year Exemption Used & Carry-Forward / Annual Costs */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">
                    Year-by-Year Trajectory ({comparison.startYear}–
                    {comparison.scenarios[0]?.endYear})
                  </h3>
                  <p className="text-xs text-slate-400">
                    {yearlyMetric === "EXEMPTION_AND_CF"
                      ? "Annual Exemption used + Carry-Forward balance stacked per scenario"
                      : "Annual tax paid + Friction Cost paid per scenario"}
                  </p>
                </div>
                <div className="flex rounded-md border border-slate-800 bg-slate-900 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setYearlyMetric("EXEMPTION_AND_CF")}
                    className={`rounded px-2 py-1 font-medium transition ${
                      yearlyMetric === "EXEMPTION_AND_CF"
                        ? "bg-slate-800 text-slate-100"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Exemption &amp; CF
                  </button>
                  <button
                    type="button"
                    onClick={() => setYearlyMetric("COSTS")}
                    className={`rounded px-2 py-1 font-medium transition ${
                      yearlyMetric === "COSTS"
                        ? "bg-slate-800 text-slate-100"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Tax &amp; Friction
                  </button>
                </div>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={yearlyComparisonChartData}
                    margin={{ top: 10, right: 16, left: 4, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis
                      dataKey="year"
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                      axisLine={{ stroke: "#334155" }}
                    />
                    <YAxis
                      tickFormatter={formatCompactEur}
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                      axisLine={{ stroke: "#334155" }}
                    />
                    <Tooltip
                      formatter={(value) => formatEur(Number(value ?? 0))}
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        borderColor: "#334155",
                        borderRadius: "0.5rem",
                        fontSize: "12px",
                        color: "#f1f5f9",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    {yearlyMetric === "EXEMPTION_AND_CF"
                      ? comparison.scenarios.flatMap((sc, idx) => [
                          <Bar
                            key={`ex-${sc.scenario.id}`}
                            dataKey={`exemption_${idx}`}
                            name={`${shortLabel(sc.scenario.name)} · Exemption`}
                            stackId={`sc_${idx}`}
                            fill={SCENARIO_COLORS[idx % SCENARIO_COLORS.length]}
                          />,
                          <Bar
                            key={`cf-${sc.scenario.id}`}
                            dataKey={`cf_${idx}`}
                            name={`${shortLabel(sc.scenario.name)} · Carry-Fwd`}
                            stackId={`sc_${idx}`}
                            fill={SCENARIO_COLORS[idx % SCENARIO_COLORS.length]}
                            fillOpacity={0.35}
                            radius={[3, 3, 0, 0]}
                          />,
                        ])
                      : comparison.scenarios.flatMap((sc, idx) => [
                          <Bar
                            key={`tx-${sc.scenario.id}`}
                            dataKey={`tax_${idx}`}
                            name={`${shortLabel(sc.scenario.name)} · Tax`}
                            stackId={`cost_${idx}`}
                            fill={SCENARIO_COLORS[idx % SCENARIO_COLORS.length]}
                          />,
                          <Bar
                            key={`fr-${sc.scenario.id}`}
                            dataKey={`friction_${idx}`}
                            name={`${shortLabel(sc.scenario.name)} · Friction`}
                            stackId={`cost_${idx}`}
                            fill={SCENARIO_COLORS[idx % SCENARIO_COLORS.length]}
                            fillOpacity={0.4}
                            radius={[3, 3, 0, 0]}
                          />,
                        ])}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Audit Table — Year-by-Year Summary */}
          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-slate-900/80 text-slate-400">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Scenario</th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    Exemption Used
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    Ending Carry-Fwd
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    Annual Tax
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    Friction Paid
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    Terminal Tax
                  </th>
                  <th className="px-4 py-2.5 text-right font-medium">
                    Total Net Wealth
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 tabular-nums">
                {comparison.scenarios.map((res) => (
                  <tr
                    key={res.scenario.id}
                    className="hover:bg-slate-900/40"
                  >
                    <td className="px-4 py-2.5 font-medium text-slate-200">
                      {res.scenario.name}
                    </td>
                    <td className="px-3 py-2.5 text-right text-emerald-300">
                      {formatEur(res.totals.totalExemptionUsedEur)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-sky-300">
                      {formatEur(res.totals.endingCarryForwardEur)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-amber-300">
                      {formatEur(res.totals.totalAnnualTaxPaidEur)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-300">
                      {formatEur(res.totals.totalLifetimeFrictionEur)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-rose-300">
                      {formatEur(res.totals.terminalLiquidationTaxEur)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-slate-50">
                      {formatEur(res.totals.totalNetWealthEur)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
