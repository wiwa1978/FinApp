"use client";

import React, { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatEur } from "@product/contracts";
import { CARD_CLS, INPUT_CLS, NumberField } from "./fire/FireSharedControls";
import {
  CalculatorExplainLayout,
  type CalculatorExplanation,
} from "./CalculatorExplainPane";
import {
  ASSET_BENCHMARKS,
  COMPARISON_BENCHMARKS,
  simulateMultiAsset,
  type AssetBucketConfig,
  type AssetClass,
  type ComparisonBenchmarkId,
} from "./allocation/allocationSimulation";

const DEFAULT_BUCKETS: AssetBucketConfig[] = [
  {
    id: "b-cash",
    label: "Cash / Spaarrekening",
    assetClass: "cash",
    benchmarkId: "regulated_savings",
    weightPct: 10,
    annualReturnPct: 2.5,
    terPct: 0,
    tobPct: 0,
  },
  {
    id: "b-bond",
    label: "Obligaties (OLO / Staatsbon)",
    assetClass: "bond",
    benchmarkId: "be_olo",
    weightPct: 20,
    annualReturnPct: 3.1,
    terPct: 0,
    tobPct: 0.12,
  },
  {
    id: "b-etf",
    label: "World ETF (MSCI World)",
    assetClass: "etf",
    benchmarkId: "msci_world",
    weightPct: 60,
    annualReturnPct: 8.0,
    terPct: 0.19,
    tobPct: 0.12,
  },
  {
    id: "b-crypto",
    label: "Crypto (Bitcoin)",
    assetClass: "crypto",
    benchmarkId: "btc",
    weightPct: 10,
    annualReturnPct: 15.0,
    terPct: 0,
    tobPct: 0,
    cryptoTaxRatePct: 10,
  },
];

function formatCompactEur(v: number): string {
  if (Math.abs(v) >= 1_000_000) return `€${(v / 1_000_000).toFixed(1)}M`;
  if (Math.abs(v) >= 1_000) return `€${Math.round(v / 1_000)}k`;
  return `€${Math.round(v)}`;
}

function AllocationTooltip({
  active,
  payload,
  label,
  isNl,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string | number;
  isNl: boolean;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white/95 p-2.5 text-xs shadow-lg backdrop-blur dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
      <div className="mb-1 font-semibold text-slate-700 dark:text-slate-200">
        {isNl ? "Jaar" : "Year"} {label}
      </div>
      <div className="space-y-1 tabular-nums">
        {payload.map((entry) => (
          <div key={entry.name} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color ?? "#10b981" }}
              />
              {entry.name}
            </span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {formatEur(Number(entry.value ?? 0))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MultiAssetSimulator({ isNl }: { isNl: boolean }) {
  const [totalCashEur, setTotalCashEur] = useState(50_000);
  const [monthlyContributionEur, setMonthlyContributionEur] = useState(500);
  const [horizonYears, setHorizonYears] = useState(15);
  const [inflationPct, setInflationPct] = useState(2.2);
  const [useRealTerms, setUseRealTerms] = useState(false);
  const [rebalanceAnnually, setRebalanceAnnually] = useState(false);
  const [comparisonBenchmarkId, setComparisonBenchmarkId] =
    useState<ComparisonBenchmarkId>("msci_world");
  const [buckets, setBuckets] = useState<AssetBucketConfig[]>(DEFAULT_BUCKETS);

  const totalWeight = buckets.reduce((acc, b) => acc + Math.max(0, b.weightPct), 0);

  const result = useMemo(
    () =>
      simulateMultiAsset({
        totalCashEur,
        monthlyContributionEur,
        horizonYears,
        inflationPct,
        useRealTerms,
        rebalanceAnnually,
        comparisonBenchmarkId,
        buckets,
      }),
    [
      totalCashEur,
      monthlyContributionEur,
      horizonYears,
      inflationPct,
      useRealTerms,
      rebalanceAnnually,
      comparisonBenchmarkId,
      buckets,
    ]
  );

  const updateBucket = (id: string, patch: Partial<AssetBucketConfig>) => {
    setBuckets((prev) =>
      prev.map((b) => (b.id === id ? { ...b, ...patch } : b))
    );
  };

  const handleAssetClassChange = (id: string, nextClass: AssetClass) => {
    const defaultBench = ASSET_BENCHMARKS.find((bm) => bm.assetClass === nextClass);
    updateBucket(id, {
      assetClass: nextClass,
      benchmarkId: defaultBench?.id ?? "",
      annualReturnPct: defaultBench?.defaultReturnPct ?? 5,
      terPct: defaultBench?.defaultTerPct ?? 0,
      tobPct: defaultBench?.defaultTobPct ?? 0,
      cryptoTaxRatePct: nextClass === "crypto" ? 10 : undefined,
      commodityTaxRatePct: nextClass === "commodity" ? 10 : undefined,
    });
  };

  const handleBenchmarkChange = (id: string, benchmarkId: string) => {
    const bm = ASSET_BENCHMARKS.find((item) => item.id === benchmarkId);
    if (!bm) return;
    updateBucket(id, {
      benchmarkId: bm.id,
      label: isNl ? bm.labelNl : bm.labelEn,
      annualReturnPct: bm.defaultReturnPct,
      terPct: bm.defaultTerPct,
      tobPct: bm.defaultTobPct,
    });
  };

  const addBucket = () => {
    const nextId = `b-${Date.now()}`;
    setBuckets((prev) => [
      ...prev,
      {
        id: nextId,
        label: "S&P 500 ETF",
        assetClass: "etf",
        benchmarkId: "sp500",
        weightPct: 0,
        annualReturnPct: 9.5,
        terPct: 0.07,
        tobPct: 0.12,
      },
    ]);
  };

  const removeBucket = (id: string) => {
    setBuckets((prev) => (prev.length > 1 ? prev.filter((b) => b.id !== id) : prev));
  };

  const normalizeWeights = () => {
    if (totalWeight <= 0) return;
    setBuckets((prev) =>
      prev.map((b) => ({
        ...b,
        weightPct: Math.round((Math.max(0, b.weightPct) / totalWeight) * 1000) / 10,
      }))
    );
  };

  const applyPreset = (preset: "balanced" | "classic6040" | "barbell" | "conservative") => {
    if (preset === "balanced") {
      setBuckets(DEFAULT_BUCKETS);
    } else if (preset === "classic6040") {
      setBuckets([
        {
          id: "p-etf",
          label: "MSCI World ETF",
          assetClass: "etf",
          benchmarkId: "msci_world",
          weightPct: 60,
          annualReturnPct: 8.0,
          terPct: 0.19,
          tobPct: 0.12,
        },
        {
          id: "p-bond",
          label: "EU Gov Bonds",
          assetClass: "bond",
          benchmarkId: "eu_gov_bond",
          weightPct: 40,
          annualReturnPct: 3.4,
          terPct: 0.15,
          tobPct: 0.12,
        },
      ]);
    } else if (preset === "barbell") {
      setBuckets([
        {
          id: "p-cash",
          label: "Cash Reserve",
          assetClass: "cash",
          benchmarkId: "regulated_savings",
          weightPct: 15,
          annualReturnPct: 2.5,
          terPct: 0,
          tobPct: 0,
        },
        {
          id: "p-etf",
          label: "S&P 500 + World ETF",
          assetClass: "etf",
          benchmarkId: "sp500",
          weightPct: 65,
          annualReturnPct: 9.5,
          terPct: 0.07,
          tobPct: 0.12,
        },
        {
          id: "p-crypto",
          label: "Bitcoin (BTC)",
          assetClass: "crypto",
          benchmarkId: "btc",
          weightPct: 20,
          annualReturnPct: 15.0,
          terPct: 0,
          tobPct: 0,
          cryptoTaxRatePct: 10,
        },
      ]);
    } else {
      setBuckets([
        {
          id: "p-cash",
          label: "Spaarrekening",
          assetClass: "cash",
          benchmarkId: "regulated_savings",
          weightPct: 15,
          annualReturnPct: 2.5,
          terPct: 0,
          tobPct: 0,
        },
        {
          id: "p-bond",
          label: "Nulcoupon obligatie (0% RV)",
          assetClass: "bond",
          benchmarkId: "zero_coupon_bond",
          weightPct: 30,
          annualReturnPct: 3.0,
          terPct: 0,
          tobPct: 0.12,
        },
        {
          id: "p-etf",
          label: "MSCI World ETF",
          assetClass: "etf",
          benchmarkId: "msci_world",
          weightPct: 40,
          annualReturnPct: 8.0,
          terPct: 0.19,
          tobPct: 0.12,
        },
        {
          id: "p-gold",
          label: "Goud-ETC (Grondstoffen)",
          assetClass: "commodity",
          benchmarkId: "gold_etc",
          weightPct: 15,
          annualReturnPct: 6.5,
          terPct: 0.12,
          tobPct: 0.12,
          commodityTaxRatePct: 10,
        },
      ]);
    }
  };

  const selectedBench =
    COMPARISON_BENCHMARKS.find((b) => b.id === comparisonBenchmarkId) ??
    COMPARISON_BENCHMARKS[0]!;

  const totalBelgianTaxes =
    result.totalTobPaid + result.totalIncomeTaxPaid + result.totalExitCgtPaid;

  const explanation: CalculatorExplanation = {
    summary: isNl
      ? `Na ${horizonYears} jaar groeit je totale inleg van ${formatEur(result.totalContributed)} naar ${formatEur(result.totalNetEnd)} netto (${result.vsBenchmarkEur >= 0 ? "+" : ""}${formatEur(result.vsBenchmarkEur)} t.o.v. de benchmark).`
      : `After ${horizonYears} years, your ${formatEur(result.totalContributed)} total contribution grows to ${formatEur(result.totalNetEnd)} net (${result.vsBenchmarkEur >= 0 ? "+" : ""}${formatEur(result.vsBenchmarkEur)} vs benchmark).`,
    inputs: [
      {
        label: isNl ? "Startkapitaal & maandelijkse inleg" : "Initial & monthly",
        value: `${formatEur(totalCashEur)} + ${formatEur(monthlyContributionEur)}/m`,
        detail: isNl
          ? `Horizon: ${horizonYears} jaar · Allocatie: ${totalWeight.toFixed(0)}%`
          : `Horizon: ${horizonYears} years · Allocation: ${totalWeight.toFixed(0)}%`,
      },
      {
        label: isNl ? "Aantal buckets" : "Asset buckets",
        value: `${buckets.length}`,
        detail: rebalanceAnnually
          ? isNl ? "Jaarlijkse herbalancering actief" : "Annual rebalancing enabled"
          : isNl ? "Buy & hold (geen herbalancering)" : "Buy & hold (no rebalancing)",
      },
    ],
    calculations: [
      {
        label: isNl ? "Netto eindvermogen" : "After-tax net wealth",
        value: formatEur(result.totalNetEnd),
        detail: isNl
          ? `Na aftrek van ${formatEur(totalBelgianTaxes)} Belgische taksen`
          : `After ${formatEur(totalBelgianTaxes)} total Belgian taxes`,
      },
      {
        label: isNl ? "TOB + RV + CGT" : "TOB + RV + CGT",
        value: `−${formatEur(totalBelgianTaxes)}`,
        detail: `TOB ${formatEur(result.totalTobPaid)} · RV ${formatEur(result.totalIncomeTaxPaid)} · CGT ${formatEur(result.totalExitCgtPaid)}`,
      },
      {
        label: isNl ? "Benchmarkverschil" : "Vs benchmark",
        value: `${result.vsBenchmarkEur >= 0 ? "+" : ""}${formatEur(result.vsBenchmarkEur)}`,
        detail: `${isNl ? selectedBench.labelNl : selectedBench.labelEn}: ${formatEur(result.benchmarkNetEnd)}`,
      },
    ],
    note: isNl
      ? "Elke activaklasse heeft zijn eigen Belgische fiscaliteit: spaarrekening (RV boven vrijstelling), obligaties (30% RV), ETF's (TOB + 10% CGT) en crypto."
      : "Each asset class applies its own Belgian tax rules: savings (RV above cap), bonds (30% RV), ETFs (TOB + 10% CGT), and crypto.",
  };

  return (
    <CalculatorExplainLayout isNl={isNl} explanation={explanation}>
      <div className="space-y-6">
      {/* Top Global Controls */}
      <div className={CARD_CLS}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold">
              {isNl
                ? "Multi-Asset & Benchmark Simulator"
                : "Multi-Asset & Benchmark Simulator"}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isNl
                ? "Verdeel cash over spaarrekening, obligaties, ETF's en crypto met Belgische fiscaliteit."
                : "Split cash across savings, bonds, ETFs, and crypto under Belgian tax rules."}
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["balanced", isNl ? "Belgisch Gebalanceerd" : "Belgian Balanced"],
                ["classic6040", "60/40 Classic"],
                ["barbell", "ETF + Crypto Barbell"],
                ["conservative", isNl ? "All-Weather (+ Goud)" : "All-Weather (+ Gold)"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => applyPreset(key)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:text-slate-300"
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <NumberField
            label={isNl ? "Startbedrag cash (€)" : "Initial cash (€)"}
            value={totalCashEur}
            min={0}
            step={1000}
            onChange={setTotalCashEur}
          />
          <NumberField
            label={isNl ? "Maandelijkse DCA (€)" : "Monthly DCA (€)"}
            value={monthlyContributionEur}
            min={0}
            step={50}
            onChange={setMonthlyContributionEur}
          />
          <NumberField
            label={isNl ? "Looptijd (jaar)" : "Horizon (years)"}
            value={horizonYears}
            min={1}
            max={50}
            onChange={setHorizonYears}
          />
          <div>
            <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
              {isNl ? "Vergelijk met benchmark" : "Compare vs. benchmark"}
            </label>
            <select
              value={comparisonBenchmarkId}
              onChange={(e) =>
                setComparisonBenchmarkId(e.target.value as ComparisonBenchmarkId)
              }
              className={INPUT_CLS}
            >
              {COMPARISON_BENCHMARKS.map((bm) => (
                <option key={bm.id} value={bm.id}>
                  {isNl ? bm.labelNl : bm.labelEn}
                </option>
              ))}
            </select>
          </div>
          <NumberField
            label={isNl ? "Inflatie (% / jaar)" : "Inflation (% / yr)"}
            value={inflationPct}
            min={0}
            max={15}
            step={0.2}
            onChange={setInflationPct}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setRebalanceAnnually((v) => !v)}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              rebalanceAnnually
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "border-slate-200 bg-white text-slate-600 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:text-slate-300"
            }`}
          >
            {isNl
              ? `Jaarlijks herbalanceren (incl. TOB): ${rebalanceAnnually ? "AAN" : "UIT"}`
              : `Annual rebalance (incl. TOB): ${rebalanceAnnually ? "ON" : "OFF"}`}
          </button>

          <button
            type="button"
            onClick={() => setUseRealTerms((v) => !v)}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              useRealTerms
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "border-slate-200 bg-white text-slate-600 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:text-slate-300"
            }`}
          >
            {useRealTerms
              ? isNl
                ? "Reële € (koopkracht vandaag)"
                : "Real € (today's purchasing power)"
              : isNl
                ? "Nominale €"
                : "Nominal €"}
          </button>
        </div>
      </div>

      {/* Dynamic Asset Buckets */}
      <div className={CARD_CLS}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h4 className="text-sm font-semibold">
              {isNl ? "Vermogensverdeling" : "Asset Buckets"}
            </h4>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                Math.abs(totalWeight - 100) < 0.2
                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                  : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
              }`}
            >
              {totalWeight.toFixed(0)}%
            </span>
            {Math.abs(totalWeight - 100) >= 0.2 && (
              <button
                type="button"
                onClick={normalizeWeights}
                className="text-xs font-medium text-emerald-600 hover:underline dark:text-emerald-400"
              >
                {isNl ? "Normaliseer naar 100%" : "Normalize to 100%"}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={addBucket}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:text-slate-200"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{isNl ? "Bucket toevoegen" : "Add bucket"}</span>
          </button>
        </div>

        <div className="space-y-3">
          {buckets.map((bucket) => {
            const classBenchmarks = ASSET_BENCHMARKS.filter(
              (bm) => bm.assetClass === bucket.assetClass
            );
            const allocatedEur =
              totalWeight > 0
                ? (totalCashEur * Math.max(0, bucket.weightPct)) / totalWeight
                : 0;

            return (
              <div
                key={bucket.id}
                className="grid items-end gap-2.5 rounded-lg border border-slate-200 bg-slate-50/60 p-3 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] sm:grid-cols-2 lg:grid-cols-12"
              >
                <div className="lg:col-span-2">
                  <label className="mb-1 block text-[11px] text-slate-500">
                    {isNl ? "Type" : "Asset class"}
                  </label>
                  <select
                    value={bucket.assetClass}
                    onChange={(e) =>
                      handleAssetClassChange(bucket.id, e.target.value as AssetClass)
                    }
                    className={INPUT_CLS}
                  >
                    <option value="cash">{isNl ? "Cash / Spaar" : "Cash / Savings"}</option>
                    <option value="bond">{isNl ? "Obligaties" : "Bonds"}</option>
                    <option value="etf">ETF</option>
                    <option value="commodity">{isNl ? "Grondstoffen" : "Commodities"}</option>
                    <option value="crypto">Crypto</option>
                  </select>
                </div>

                <div className="lg:col-span-3">
                  <label className="mb-1 block text-[11px] text-slate-500">
                    {isNl ? "Benchmark" : "Benchmark"}
                  </label>
                  <select
                    value={bucket.benchmarkId}
                    onChange={(e) => handleBenchmarkChange(bucket.id, e.target.value)}
                    className={INPUT_CLS}
                  >
                    {classBenchmarks.map((bm) => (
                      <option key={bm.id} value={bm.id}>
                        {isNl ? bm.labelNl : bm.labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lg:col-span-2">
                  <label className="mb-1 block text-[11px] text-slate-500">
                    {isNl ? "Weeg %" : "Weight %"} ({formatEur(allocatedEur)})
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={5}
                    value={bucket.weightPct}
                    onChange={(e) =>
                      updateBucket(bucket.id, {
                        weightPct: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className={INPUT_CLS}
                  />
                </div>

                <div className="lg:col-span-2">
                  <label className="mb-1 block text-[11px] text-slate-500">
                    {isNl ? "Rendement %" : "Return %"}
                  </label>
                  <input
                    type="number"
                    step={0.5}
                    value={bucket.annualReturnPct}
                    onChange={(e) =>
                      updateBucket(bucket.id, {
                        annualReturnPct: Number(e.target.value) || 0,
                      })
                    }
                    className={INPUT_CLS}
                  />
                </div>

                <div className="lg:col-span-2">
                  {bucket.assetClass === "crypto" ? (
                    <>
                      <label className="mb-1 block text-[11px] text-slate-500">
                        {isNl ? "Crypto-belasting" : "Crypto tax"}
                      </label>
                      <select
                        value={bucket.cryptoTaxRatePct ?? 10}
                        onChange={(e) =>
                          updateBucket(bucket.id, {
                            cryptoTaxRatePct: Number(e.target.value) === 33 ? 33 : 10,
                          })
                        }
                        className={INPUT_CLS}
                      >
                        <option value={10}>10% CGT</option>
                        <option value={33}>33% Speculatief</option>
                      </select>
                    </>
                  ) : bucket.assetClass === "commodity" ? (
                    <>
                      <label className="mb-1 block text-[11px] text-slate-500">
                        {isNl ? "CGT / TOB %" : "CGT / TOB %"}
                      </label>
                      <div className="flex gap-1.5">
                        <select
                          value={bucket.commodityTaxRatePct ?? 10}
                          onChange={(e) =>
                            updateBucket(bucket.id, {
                              commodityTaxRatePct: Number(e.target.value) === 0 ? 0 : 10,
                            })
                          }
                          className={INPUT_CLS}
                        >
                          <option value={10}>10% CGT</option>
                          <option value={0}>0% Vrijgesteld</option>
                        </select>
                        <input
                          type="number"
                          min={0}
                          step={0.01}
                          value={bucket.tobPct}
                          onChange={(e) =>
                            updateBucket(bucket.id, {
                              tobPct: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className={INPUT_CLS}
                          title="TOB %"
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <label className="mb-1 block text-[11px] text-slate-500">
                        TOB % / TER %
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="number"
                          min={0}
                          step={0.01}
                          value={bucket.tobPct}
                          onChange={(e) =>
                            updateBucket(bucket.id, {
                              tobPct: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className={INPUT_CLS}
                          title="TOB %"
                        />
                        <input
                          type="number"
                          min={0}
                          step={0.05}
                          value={bucket.terPct}
                          onChange={(e) =>
                            updateBucket(bucket.id, {
                              terPct: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className={INPUT_CLS}
                          title="TER %"
                        />
                      </div>
                    </>
                  )}
                </div>

                <div className="flex justify-end lg:col-span-1">
                  <button
                    type="button"
                    onClick={() => removeBucket(bucket.id)}
                    disabled={buckets.length <= 1}
                    className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-500 disabled:opacity-30"
                    title={isNl ? "Verwijderen" : "Remove"}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className={CARD_CLS}>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {isNl ? "Netto eindvermogen" : "After-tax net wealth"}
          </div>
          <div className="mt-1 text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatEur(result.totalNetEnd)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            {isNl ? "Inleg:" : "Contributed:"} {formatEur(result.totalContributed)}
          </div>
        </div>

        <div className={CARD_CLS}>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {isNl ? "Vs. Benchmark" : "Vs. Benchmark"}
          </div>
          <div
            className={`mt-1 text-lg font-bold tabular-nums ${
              result.vsBenchmarkEur >= 0
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {result.vsBenchmarkEur >= 0 ? "+" : ""}
            {formatEur(result.vsBenchmarkEur)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            {isNl ? selectedBench.labelNl : selectedBench.labelEn}:{" "}
            {formatEur(result.benchmarkNetEnd)}
          </div>
        </div>

        <div className={CARD_CLS}>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {isNl ? "Totale Belgische taksen" : "Total Belgian taxes"}
          </div>
          <div className="mt-1 text-lg font-bold tabular-nums text-rose-600 dark:text-rose-400">
            − {formatEur(result.totalTobPaid + result.totalIncomeTaxPaid + result.totalExitCgtPaid)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            TOB {formatEur(result.totalTobPaid)} · RV {formatEur(result.totalIncomeTaxPaid)} · CGT{" "}
            {formatEur(result.totalExitCgtPaid)}
          </div>
        </div>

        <div className={CARD_CLS}>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {isNl ? "Bruto eindwaarde" : "Gross end value"}
          </div>
          <div className="mt-1 text-lg font-bold tabular-nums">
            {formatEur(result.totalGrossEnd)}
          </div>
        </div>
      </div>

      {/* Stacked Area Chart */}
      <div className={CARD_CLS}>
        <h4 className="mb-3 text-sm font-semibold">
          {isNl
            ? "Groei per activaklasse vs. Benchmark"
            : "Growth by Asset Class vs. Benchmark"}
        </h4>
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={result.rows}
              margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
              <XAxis dataKey="year" tick={{ fontSize: 11 }} />
              <YAxis tickFormatter={formatCompactEur} tick={{ fontSize: 11 }} width={64} />
              <Tooltip content={<AllocationTooltip isNl={isNl} />} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Area
                type="monotone"
                dataKey="cashNet"
                stackId="1"
                name="Cash"
                stroke="#64748b"
                fill="#64748b"
                fillOpacity={0.35}
              />
              <Area
                type="monotone"
                dataKey="bondNet"
                stackId="1"
                name={isNl ? "Obligaties" : "Bonds"}
                stroke="#0ea5e9"
                fill="#0ea5e9"
                fillOpacity={0.35}
              />
              <Area
                type="monotone"
                dataKey="etfNet"
                stackId="1"
                name="ETF"
                stroke="#10b981"
                fill="#10b981"
                fillOpacity={0.35}
              />
              <Area
                type="monotone"
                dataKey="commodityNet"
                stackId="1"
                name={isNl ? "Grondstoffen" : "Commodities"}
                stroke="#eab308"
                fill="#eab308"
                fillOpacity={0.35}
              />
              <Area
                type="monotone"
                dataKey="cryptoNet"
                stackId="1"
                name="Crypto"
                stroke="#f59e0b"
                fill="#f59e0b"
                fillOpacity={0.4}
              />
              <Line
                type="monotone"
                dataKey="benchmarkNet"
                name={isNl ? selectedBench.labelNl : selectedBench.labelEn}
                stroke="#f43f5e"
                strokeDasharray="5 5"
                strokeWidth={2}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Per-Bucket Drift & Tax Breakdown */}
      <div className={CARD_CLS}>
        <h4 className="mb-3 text-sm font-semibold">
          {isNl
            ? `Detail per bucket (Jaar ${horizonYears})`
            : `Per-Bucket Breakdown (Year ${horizonYears})`}
        </h4>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-[var(--app-border)] dark:text-slate-400">
                <th className="py-2 pr-4 font-medium">{isNl ? "Bucket" : "Bucket"}</th>
                <th className="py-2 pr-4 font-medium">{isNl ? "Start %" : "Start %"}</th>
                <th className="py-2 pr-4 font-medium">{isNl ? "Eind %" : "End %"}</th>
                <th className="py-2 pr-4 font-medium">{isNl ? "Bruto eind" : "Gross end"}</th>
                <th className="py-2 pr-4 font-medium">TOB</th>
                <th className="py-2 pr-4 font-medium">RV</th>
                <th className="py-2 pr-4 font-medium">CGT</th>
                <th className="py-2 font-medium">{isNl ? "Netto eind" : "Net end"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[var(--app-border)]">
              {result.bucketOutcomes.map((row) => (
                <tr key={row.id}>
                  <td className="py-2.5 pr-4 font-medium">{row.label}</td>
                  <td className="py-2.5 pr-4">{row.initialPct.toFixed(1)}%</td>
                  <td className="py-2.5 pr-4 font-semibold">{row.endPct.toFixed(1)}%</td>
                  <td className="py-2.5 pr-4">{formatEur(row.endGrossEur)}</td>
                  <td className="py-2.5 pr-4 text-amber-500">− {formatEur(row.tobPaidEur)}</td>
                  <td className="py-2.5 pr-4 text-rose-500">
                    − {formatEur(row.incomeTaxPaidEur)}
                  </td>
                  <td className="py-2.5 pr-4 text-rose-500">− {formatEur(row.exitCgtEur)}</td>
                  <td className="py-2.5 font-bold text-emerald-500">
                    {formatEur(row.endNetEur)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      </div>
    </CalculatorExplainLayout>
  );
}
