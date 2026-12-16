"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Calculator,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import { BrokerBadge } from "@/features/finapp/components/dashboard/BrokerBadge";
import {
  evaluatePre2026BlockGain,
  type TaxEngineResult,
} from "@product/core";
import type { BrokerType } from "@product/contracts";
import { formatEur } from "@product/contracts";
import type { InstrumentRecord } from "@/features/finapp/lib/serviceTypes";
import type { PortfolioSimulationResponse } from "@/features/finapp/lib/serviceTypes";

interface SaleSimulatorModalProps {
  open: boolean;
  onClose: () => void;
}

interface SimulatorHoldingOption {
  key: string; // `${accountId}::${isin}`
  accountId: string;
  accountName: string;
  broker: BrokerType;
  ownershipShare: number;
  isin: string;
  instrumentName: string;
  ticker: string | null;
  availableQuantity: number;
  currentPriceEur: number | null;
}

interface SimulatorRow {
  id: string;
  holdingKey: string;
  quantity: string;
  unitPriceEur: string;
  date: string;
}

function getDefaultSaleDate(): string {
  const now = new Date();
  const iso = now.toISOString().slice(0, 10);
  return iso < "2026-01-01" ? "2026-06-15" : iso;
}

function formatQty(qty: number): string {
  return Number.isInteger(qty) ? String(qty) : qty.toFixed(4).replace(/\.?0+$/, "");
}

let rowSeq = 1;

export interface SimulatorSeedItem {
  accountId: string;
  isin: string;
  quantity: number;
  unitPriceEur: number;
}

export interface ManualSimulationState {
  taxYear: number;
  includeRebuy: boolean;
  simulating: boolean;
  hasResults: boolean;
  grossSaleAmountEur: number;
  purchaseBasisEur: number;
  singleLegFrictionEur: number;
  frictionCostEur: number;
  realizedGainEur: number;
  taxDueEur: number;
  taxSavedEur: number;
  netBenefitEur: number;
  realizedBeforeEur: number;
  remainingExemptionBeforeEur: number;
  remainingExemptionAfterEur: number;
  positions: Array<{
    instrumentName: string;
    quantity: number;
    unitPriceEur: number;
    proceedsEur: number;
  }>;
}

export function SaleSimulatorBody({
  active = true,
  externalSeed = null,
  onStateChange,
}: {
  active?: boolean;
  externalSeed?: { nonce: number; items: SimulatorSeedItem[] } | null;
  onStateChange?: (state: ManualSimulationState) => void;
}) {
  const open = active;
  const { messages, accounts, activeTaxpayerId, locale } = useApp();
  const isNl = locale === "nl";

  const [loadingData, setLoadingData] = useState(false);
  const [summary, setSummary] = useState<TaxEngineResult | null>(null);
  const [instruments, setInstruments] = useState<InstrumentRecord[]>([]);
  const [rows, setRows] = useState<SimulatorRow[]>([]);

  const [simulating, setSimulating] = useState(false);
  const [includeRebuy, setIncludeRebuy] = useState(true);
  const [simError, setSimError] = useState<string | null>(null);
  const [simResult, setSimResult] =
    useState<PortfolioSimulationResponse | null>(null);

  // Load current open holdings & instruments when modal opens
  const loadModalData = useCallback(async () => {
    setLoadingData(true);
    setSimError(null);
    try {
      const [summaryRes, instRes] = await Promise.all([
        finappFetch("/api/tax-summary", { cache: "no-store" }),
        finappFetch("/api/instruments", { cache: "no-store" }),
      ]);
      if (!summaryRes.ok || !instRes.ok) {
        throw new Error("Failed to load open holdings for simulation");
      }
      const summaryJson = (await summaryRes.json()) as {
        summary: TaxEngineResult;
      };
      const instJson = (await instRes.json()) as {
        instruments: InstrumentRecord[];
      };
      setSummary(summaryJson.summary);
      setInstruments(instJson.instruments);
    } catch (err) {
      setSimError(err instanceof Error ? err.message : "Failed to load data");
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void loadModalData();
    } else {
      setSimResult(null);
      setSimError(null);
    }
  }, [open, loadModalData]);

  // Close on Escape is handled by the parent modal wrapper.
  useEffect(() => {
    // no-op placeholder to keep hook count stable
  }, []);

  const holdingOptions = useMemo<SimulatorHoldingOption[]>(() => {
    if (!summary || !activeTaxpayerId) return [];
    const accountById = new Map(accounts.map((a) => [a.id, a]));
    const instByIsin = new Map(instruments.map((i) => [i.isin, i]));
    const options: SimulatorHoldingOption[] = [];

    for (const pos of summary.openHoldings) {
      const account = accountById.get(pos.accountId);
      const ownership = account?.ownerships.find(
        (o) => o.taxpayerId === activeTaxpayerId
      );
      if (!account || !ownership || ownership.ownershipShare <= 0) {
        continue;
      }
      const inst = instByIsin.get(pos.isin);
      options.push({
        key: `${pos.accountId}::${pos.isin}`,
        accountId: pos.accountId,
        accountName: account.name,
        broker: account.broker,
        ownershipShare: ownership.ownershipShare,
        isin: pos.isin,
        instrumentName: inst?.name ?? pos.isin,
        ticker: inst?.ticker ?? null,
        availableQuantity: pos.totalQuantity,
        currentPriceEur: pos.currentPriceEur,
      });
    }

    return options.sort((a, b) =>
      a.instrumentName.localeCompare(b.instrumentName)
    );
  }, [summary, accounts, instruments, activeTaxpayerId]);

  const optionByKey = useMemo(
    () => new Map(holdingOptions.map((o) => [o.key, o])),
    [holdingOptions]
  );

  // Initialize first row when holdingOptions become available or activeTaxpayer changes
  useEffect(() => {
    if (!open) return;
    if (holdingOptions.length === 0) {
      setRows([]);
      setSimResult(null);
      return;
    }

    setRows((prev) => {
      const validPrev = prev.filter((r) => optionByKey.has(r.holdingKey));
      if (validPrev.length > 0) {
        return validPrev;
      }
      const first = holdingOptions[0]!;
      return [
        {
          id: `sim-row-${rowSeq++}`,
          holdingKey: first.key,
          quantity: formatQty(first.availableQuantity),
          unitPriceEur:
            first.currentPriceEur !== null
              ? String(first.currentPriceEur)
              : "",
          date: getDefaultSaleDate(),
        },
      ];
    });
  }, [open, holdingOptions, optionByKey]);

  // Apply external seed from Automatic Optimization when triggered
  useEffect(() => {
    if (!externalSeed || externalSeed.items.length === 0) return;
    setRows(
      externalSeed.items.map((item) => ({
        id: `sim-row-${rowSeq++}`,
        holdingKey: `${item.accountId}::${item.isin}`,
        quantity: formatQty(item.quantity),
        unitPriceEur: String(item.unitPriceEur),
        date: getDefaultSaleDate(),
      }))
    );
  }, [externalSeed]);

  const handleAddRow = () => {
    if (holdingOptions.length === 0) return;
    const usedKeys = new Set(rows.map((r) => r.holdingKey));
    const nextOption =
      holdingOptions.find((o) => !usedKeys.has(o.key)) ?? holdingOptions[0]!;
    setRows((prev) => [
      ...prev,
      {
        id: `sim-row-${rowSeq++}`,
        holdingKey: nextOption.key,
        quantity: formatQty(nextOption.availableQuantity),
        unitPriceEur:
          nextOption.currentPriceEur !== null
            ? String(nextOption.currentPriceEur)
            : "",
        date: getDefaultSaleDate(),
      },
    ]);
  };

  const handleRemoveRow = (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleHoldingChange = (id: string, nextKey: string) => {
    const opt = optionByKey.get(nextKey);
    setRows((prev) =>
      prev.map((r) =>
        r.id === id
          ? {
              ...r,
              holdingKey: nextKey,
              quantity: opt ? formatQty(opt.availableQuantity) : r.quantity,
              unitPriceEur:
                opt && opt.currentPriceEur !== null
                  ? String(opt.currentPriceEur)
                  : "",
            }
          : r
      )
    );
  };

  const handleFieldChange = (
    id: string,
    field: "quantity" | "unitPriceEur" | "date",
    value: string
  ) => {
    setRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, [field]: value } : r))
    );
  };

  const handleSellAll = (id: string) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const opt = optionByKey.get(r.holdingKey);
        return opt ? { ...r, quantity: formatQty(opt.availableQuantity) } : r;
      })
    );
  };

  // Run live simulation whenever valid rows change
  useEffect(() => {
    if (!open || rows.length === 0) {
      setSimResult(null);
      return;
    }

    const parsedSales = rows
      .map((r) => {
        const opt = optionByKey.get(r.holdingKey);
        const qty = Number(r.quantity);
        const price = Number(r.unitPriceEur);
        if (
          !opt ||
          !Number.isFinite(qty) ||
          qty <= 0 ||
          !Number.isFinite(price) ||
          price < 0 ||
          !/^\d{4}-\d{2}-\d{2}$/.test(r.date)
        ) {
          return null;
        }
        return {
          accountId: opt.accountId,
          isin: opt.isin,
          date: r.date,
          quantity: qty,
          unitPriceEur: price,
        };
      })
      .filter((s): s is NonNullable<typeof s> => s !== null);

    if (parsedSales.length === 0) {
      setSimResult(null);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSimulating(true);
      setSimError(null);
      try {
        const maxYear = parsedSales.reduce(
          (max, s) => Math.max(max, Number(s.date.slice(0, 4))),
          2026
        );
        const res = await finappFetch("/api/simulate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            targetYear: maxYear,
            sales: parsedSales,
          }),
          signal: controller.signal,
        });
        const data = (await res.json()) as
          | PortfolioSimulationResponse
          | { error?: string };
        if (!res.ok) {
          throw new Error(
            "error" in data && data.error
              ? data.error
              : `Simulation failed (${res.status})`
          );
        }
        setSimResult(data as PortfolioSimulationResponse);
      } catch (err) {
        if (controller.signal.aborted) return;
        setSimError(
          err instanceof Error ? err.message : "Failed to run simulation"
        );
      } finally {
        if (!controller.signal.aborted) {
          setSimulating(false);
        }
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, rows, optionByKey]);

  const activeDelta =
    simResult && activeTaxpayerId ? simResult.deltas[activeTaxpayerId] : null;

  const grossSaleAmountEur = useMemo(() => {
    return rows.reduce((sum, r) => {
      const opt = optionByKey.get(r.holdingKey);
      const qty = Number(r.quantity);
      const price = Number(r.unitPriceEur);
      if (!opt || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price < 0) {
        return sum;
      }
      return sum + qty * price * opt.ownershipShare;
    }, 0);
  }, [rows, optionByKey]);

  const totalTobEur = useMemo(() => {
    if (!simResult) return 0;
    return simResult.frictionCosts.reduce((sum, f) => {
      const opt = optionByKey.get(`${f.accountId}::${f.isin}`);
      const share = opt?.ownershipShare ?? 1;
      return sum + f.tobEur * share;
    }, 0);
  }, [simResult, optionByKey]);

  const realizedBeforeEur =
    simResult && activeTaxpayerId
      ? simResult.before.taxpayerSummaries[activeTaxpayerId]?.years[
          simResult.targetYear
        ]?.netRealizedGainEur ?? 0
      : 0;

  const purchaseBasisEur = activeDelta
    ? Math.max(0, grossSaleAmountEur - activeDelta.additionalRealizedGainEur)
    : 0;

  useEffect(() => {
    if (!onStateChange) return;
    const taxSavedEur =
      activeDelta &&
      activeDelta.additionalTaxDueEur === 0 &&
      activeDelta.additionalRealizedGainEur > 0
        ? activeDelta.additionalRealizedGainEur * 0.1
        : 0;
    const singleLegFrictionEur = simResult?.totalFrictionCostEur ?? 0;
    const frictionCostEur = includeRebuy
      ? singleLegFrictionEur * 2
      : singleLegFrictionEur;
    const netBenefitEur = taxSavedEur - frictionCostEur;

    const positions = rows
      .map((r) => {
        const opt = optionByKey.get(r.holdingKey);
        const qty = Number(r.quantity);
        const price = Number(r.unitPriceEur);
        if (!opt || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price < 0) {
          return null;
        }
        return {
          instrumentName: opt.instrumentName,
          quantity: qty,
          unitPriceEur: price,
          proceedsEur: qty * price * opt.ownershipShare,
        };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);

    onStateChange({
      taxYear: simResult?.targetYear ?? 2026,
      includeRebuy,
      simulating,
      hasResults: Boolean(activeDelta),
      grossSaleAmountEur,
      purchaseBasisEur,
      singleLegFrictionEur,
      frictionCostEur,
      realizedGainEur: activeDelta?.additionalRealizedGainEur ?? 0,
      taxDueEur: activeDelta?.additionalTaxDueEur ?? 0,
      taxSavedEur,
      netBenefitEur,
      realizedBeforeEur,
      remainingExemptionBeforeEur:
        activeDelta?.remainingExemptionBeforeEur ?? 0,
      remainingExemptionAfterEur:
        activeDelta?.remainingExemptionAfterEur ?? 0,
      positions,
    });
  }, [
    onStateChange,
    simResult,
    activeDelta,
    includeRebuy,
    simulating,
    grossSaleAmountEur,
    purchaseBasisEur,
    realizedBeforeEur,
    rows,
    optionByKey,
  ]);

  const harvestSuggestions = useMemo(() => {
    if (
      !simResult ||
      !activeDelta ||
      activeDelta.additionalTaxDueEur > 0 ||
      activeDelta.remainingExemptionAfterEur <= 1
    ) {
      return [];
    }

    const candidates: Array<{
      holdingKey: string;
      instrumentName: string;
      remainingQty: number;
      currentPriceEur: number;
      unrealizedGainEur: number;
    }> = [];

    for (const h of simResult.after.openHoldings) {
      if (h.totalQuantity <= 0.0001 || h.currentPriceEur === null) continue;
      const opt = optionByKey.get(`${h.accountId}::${h.isin}`);
      const share = opt?.ownershipShare ?? 1;
      let gain = 0;

      if (h.pre2026Block && h.pre2026Block.quantity > 0.0001) {
        const res = evaluatePre2026BlockGain({
          quantity: h.pre2026Block.quantity,
          saleUnitPriceEur: h.currentPriceEur,
          weightedAvgOrigPriceEur: h.pre2026Block.weightedAvgOrigPriceEur,
          snapshotPrice2025Eur: h.pre2026Block.snapshotPrice2025Eur,
          saleYear: simResult.targetYear,
        });
        gain += res.realizedGainEur;
      }

      for (const lot of h.lots) {
        if (lot.quantity <= 0.0001) continue;
        gain += lot.quantity * (h.currentPriceEur - lot.unitPriceEur);
      }

      const attributedGain = gain * share;
      if (attributedGain > 1) {
        candidates.push({
          holdingKey: `${h.accountId}::${h.isin}`,
          instrumentName: opt?.instrumentName ?? h.isin,
          remainingQty: h.totalQuantity,
          currentPriceEur: h.currentPriceEur,
          unrealizedGainEur: attributedGain,
        });
      }
    }

    return candidates
      .sort((a, b) => b.unrealizedGainEur - a.unrealizedGainEur)
      .slice(0, 3);
  }, [simResult, activeDelta, optionByKey]);

  const handleAddSuggestedHolding = (suggestion: {
    holdingKey: string;
    remainingQty: number;
    currentPriceEur: number;
  }) => {
    setRows((prev) => {
      const existing = prev.find((r) => r.holdingKey === suggestion.holdingKey);
      const opt = optionByKey.get(suggestion.holdingKey);
      if (existing && opt) {
        return prev.map((r) =>
          r.id === existing.id
            ? {
                ...r,
                quantity: formatQty(opt.availableQuantity),
                unitPriceEur: String(suggestion.currentPriceEur),
              }
            : r
        );
      }
      return [
        ...prev,
        {
          id: `sim-row-${rowSeq++}`,
          holdingKey: suggestion.holdingKey,
          quantity: formatQty(suggestion.remainingQty),
          unitPriceEur: String(suggestion.currentPriceEur),
          date: getDefaultSaleDate(),
        },
      ];
    });
  };

  if (!open) {
    return null;
  }

  return (
    <div className="space-y-5">
          {loadingData ? (
            <div className="space-y-3">
              <div className="h-20 animate-pulse rounded-xl bg-slate-800/60" />
              <div className="h-24 animate-pulse rounded-xl bg-slate-800/60" />
            </div>
          ) : holdingOptions.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-6 text-center text-sm text-slate-400">
              {messages.simulator.noHoldings}
            </div>
          ) : (
            <>
              <div className="grid items-start gap-6 lg:grid-cols-12">
                {/* Left Section: Positions */}
                <div className="space-y-3 lg:col-span-7">
                  {rows.map((row, idx) => {
                    const opt = optionByKey.get(row.holdingKey);
                    return (
                      <div
                        key={row.id}
                        className="rounded-xl border border-slate-800 bg-slate-950/60 p-4"
                      >
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-slate-400">
                              Position #{idx + 1}
                            </span>
                            {opt && <BrokerBadge broker={opt.broker} />}
                            {opt && opt.ownershipShare < 0.9999 && (
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                                {Math.round(opt.ownershipShare * 100)}% Ownership
                                Share
                              </span>
                            )}
                          </div>
                          {rows.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveRow(row.id)}
                              className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-400 transition hover:bg-slate-800 hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Remove
                            </button>
                          )}
                        </div>

                        <div className="space-y-3">
                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-slate-400">
                              Holding (Account · Instrument)
                            </label>
                            <select
                              value={row.holdingKey}
                              onChange={(e) =>
                                handleHoldingChange(row.id, e.target.value)
                              }
                              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                            >
                              {holdingOptions.map((o) => (
                                <option
                                  key={o.key}
                                  value={o.key}
                                  className="bg-slate-900 text-slate-100"
                                >
                                  {o.instrumentName} ({o.accountName}) — Avail:{" "}
                                  {formatQty(o.availableQuantity)}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="grid gap-3 sm:grid-cols-3">
                            <div>
                              <div className="mb-1 flex items-center justify-between">
                                <label className="text-[11px] font-medium text-slate-400">
                                  Quantity
                                </label>
                                <button
                                  type="button"
                                  onClick={() => handleSellAll(row.id)}
                                  className="text-[11px] font-medium text-emerald-400 hover:text-emerald-300"
                                >
                                  {messages.simulator.sellAll}
                                </button>
                              </div>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={row.quantity}
                                onChange={(e) =>
                                  handleFieldChange(
                                    row.id,
                                    "quantity",
                                    e.target.value
                                  )
                                }
                                placeholder="0"
                                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 font-mono text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                              />
                            </div>

                            <div>
                              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                                Sale Price (€)
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={row.unitPriceEur}
                                onChange={(e) =>
                                  handleFieldChange(
                                    row.id,
                                    "unitPriceEur",
                                    e.target.value
                                  )
                                }
                                placeholder="0.00"
                                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 font-mono text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                              />
                            </div>

                            <div>
                              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                                Sale Date
                              </label>
                              <input
                                type="date"
                                min="2026-01-01"
                                value={row.date}
                                onChange={(e) =>
                                  handleFieldChange(row.id, "date", e.target.value)
                                }
                                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 font-mono text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={handleAddRow}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-emerald-500/60 hover:bg-slate-800/50 hover:text-emerald-300"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{messages.simulator.addPosition}</span>
                  </button>

                  {simError && (
                    <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-200">
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                      <span>{simError}</span>
                    </div>
                  )}
                </div>

                {/* Right Section: Live Tax Calculation */}
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-5 lg:col-span-5">
                {activeDelta ? (() => {
                  const taxSavedEur =
                    activeDelta.additionalTaxDueEur === 0 &&
                    activeDelta.additionalRealizedGainEur > 0
                      ? activeDelta.additionalRealizedGainEur * 0.1
                      : 0;
                  const singleLegFrictionEur =
                    simResult?.totalFrictionCostEur ?? 0;
                  const frictionCostEur = includeRebuy
                    ? singleLegFrictionEur * 2
                    : singleLegFrictionEur;
                  const netBenefitEur = taxSavedEur - frictionCostEur;
                  const isTaxFreeGain =
                    activeDelta.additionalTaxDueEur === 0 &&
                    activeDelta.additionalRealizedGainEur > 0;

                  return (
                  <div className="space-y-4">
                    <div className="inline-flex w-full rounded-lg border border-slate-800 bg-slate-900 p-1 text-[11px] font-medium">
                      <button
                        type="button"
                        onClick={() => setIncludeRebuy(true)}
                        className={`flex-1 rounded-md px-2.5 py-1 transition ${
                          includeRebuy
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {isNl
                          ? "Verkoop + terugkoop (2×)"
                          : "Sell & rebuy (2×)"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setIncludeRebuy(false)}
                        className={`flex-1 rounded-md px-2.5 py-1 transition ${
                          !includeRebuy
                            ? "bg-slate-800 text-slate-100"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {isNl ? "Enkel verkoop (1×)" : "Sell only (1×)"}
                      </button>
                    </div>
                    <div className="flex items-baseline justify-between gap-4">
                      <span className="text-sm font-medium text-slate-200">
                        {isTaxFreeGain
                          ? isNl
                            ? "Belastingbesparing (10%)"
                            : "Tax saved (10%)"
                          : isNl
                            ? "Extra meerwaardebelasting"
                            : "Additional capital gains tax"}
                      </span>
                      <div className="flex items-center gap-2">
                        {simulating && (
                          <span className="text-[11px] text-emerald-400">
                            {isNl ? "Herberekenen..." : "Recalculating..."}
                          </span>
                        )}
                        <span
                          className={`text-2xl font-bold tracking-tight ${
                            isTaxFreeGain
                              ? "text-emerald-400"
                              : activeDelta.additionalTaxDueEur > 0
                                ? "text-amber-300"
                                : "text-slate-50"
                          }`}
                        >
                          {isTaxFreeGain
                            ? formatEur(taxSavedEur)
                            : formatEur(activeDelta.additionalTaxDueEur)}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">
                          {isNl ? "Verkoopbedrag" : "Sale proceeds"}
                        </span>
                        <span className="font-mono text-slate-200">
                          {formatEur(grossSaleAmountEur)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">
                          {isNl ? "Beurstaks & kosten" : "TOB & friction"}
                        </span>
                        <span className="font-mono text-slate-300">
                          − {formatEur(frictionCostEur)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="font-semibold text-slate-100">
                          {isNl
                            ? "Meerwaarde van dit plan"
                            : "Gain from this plan"}
                        </span>
                        <span
                          className={`font-mono font-semibold ${
                            activeDelta.additionalRealizedGainEur > 0
                              ? "text-emerald-400"
                              : activeDelta.additionalRealizedGainEur < 0
                                ? "text-rose-400"
                                : "text-slate-200"
                          }`}
                        >
                          {formatEur(activeDelta.additionalRealizedGainEur, {
                            signed: true,
                          })}
                        </span>
                      </div>
                      {isTaxFreeGain ? (
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">
                            {isNl ? "Netto voordeel" : "Net benefit"}
                          </span>
                          <span
                            className={`font-mono font-semibold ${
                              netBenefitEur >= 0
                                ? "text-emerald-400"
                                : "text-rose-400"
                            }`}
                          >
                            {formatEur(netBenefitEur, { signed: true })}
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">
                            {isNl
                              ? "Al gerealiseerd dit jaar"
                              : "Already realized this year"}
                          </span>
                          <span className="font-mono text-slate-200">
                            {formatEur(realizedBeforeEur)}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-slate-400">
                          {isNl ? "Vrijstelling over" : "Remaining exemption"}
                        </span>
                        <span className="flex items-center gap-1.5 font-mono text-slate-200">
                          <span>
                            {formatEur(activeDelta.remainingExemptionBeforeEur)}
                          </span>
                          <ArrowRight className="h-3 w-3 text-slate-500" />
                          <span className="font-semibold text-slate-50">
                            {formatEur(activeDelta.remainingExemptionAfterEur)}
                          </span>
                        </span>
                      </div>
                    </div>

                    {activeDelta.additionalTaxWithheldEur > 0 && (
                      <div className="text-xs text-slate-400">
                        {isNl
                          ? `Ingehouden door bank (opt-in): ${formatEur(activeDelta.additionalTaxWithheldEur)}`
                          : `Bank withheld (opt-in): ${formatEur(activeDelta.additionalTaxWithheldEur)}`}
                      </div>
                    )}

                    <p className="text-xs font-medium text-slate-200">
                      {activeDelta.additionalTaxDueEur === 0
                        ? isNl
                          ? "Deze verkoop valt volledig binnen je vrijstelling: je betaalt geen meerwaardebelasting."
                          : "This sale falls completely within your exemption: you pay no capital gains tax."
                        : isNl
                          ? "Op het gedeelte boven je vrijstelling betaal je 10% meerwaardebelasting."
                          : "You pay 10% capital gains tax on the portion above your remaining exemption."}
                    </p>
                  </div>
                  );
                })() : (
                  <p className="text-xs text-slate-500">
                    {isNl
                      ? "Vul links een geldig aantal en verkoopkoers in om de impact te berekenen."
                      : "Enter a valid quantity and sale price on the left to preview the immediate tax impact."}
                  </p>
                )}
                </div>
              </div>

              {/* Full-width Recommendation & Footnote below both sections */}
              {activeDelta && (
                <div className="space-y-3">
                  <div className="rounded-lg border border-emerald-500/25 bg-emerald-950/30 px-4 py-3 text-xs leading-relaxed text-emerald-200">
                      {activeDelta.additionalTaxDueEur === 0 ? (
                        activeDelta.additionalRealizedGainEur > 0 &&
                        activeDelta.remainingExemptionAfterEur > 1 ? (
                          harvestSuggestions.length > 0 ? (
                            isNl ? (
                              <>
                                <strong className="font-semibold text-emerald-300">
                                  Aanbeveling:
                                </strong>{" "}
                                Je hebt daarna nog{" "}
                                <span className="font-mono font-semibold text-white">
                                  {formatEur(
                                    activeDelta.remainingExemptionAfterEur
                                  )}
                                </span>{" "}
                                vrijstelling over in {simResult?.targetYear}. Je
                                kan nog extra winst verzilveren (verkopen en
                                meteen terugkopen) om tot{" "}
                                <span className="font-mono font-semibold text-white">
                                  {formatEur(
                                    activeDelta.remainingExemptionAfterEur * 0.1
                                  )}
                                </span>{" "}
                                toekomstige belasting te besparen (let wel op de
                                beurstaks).
                                <div className="mt-2.5 flex flex-col items-start gap-1.5">
                                  <span className="text-[11px] text-emerald-300/90">
                                    Kandidaten uit je portefeuille:
                                  </span>
                                  {harvestSuggestions.map((s) => (
                                    <button
                                      key={s.holdingKey}
                                      type="button"
                                      onClick={() =>
                                        handleAddSuggestedHolding(s)
                                      }
                                      className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-100 transition hover:bg-emerald-500/25"
                                    >
                                      <span>+ {s.instrumentName}</span>
                                      <span className="font-mono text-emerald-300">
                                        (
                                        {formatEur(s.unrealizedGainEur, {
                                          signed: true,
                                        })}
                                        )
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              </>
                            ) : (
                              <>
                                <strong className="font-semibold text-emerald-300">
                                  Recommendation:
                                </strong>{" "}
                                You still have{" "}
                                <span className="font-mono font-semibold text-white">
                                  {formatEur(
                                    activeDelta.remainingExemptionAfterEur
                                  )}
                                </span>{" "}
                                of exemption left in {simResult?.targetYear}.
                                You can harvest additional gains (sell &amp;
                                rebuy) to save up to{" "}
                                <span className="font-mono font-semibold text-white">
                                  {formatEur(
                                    activeDelta.remainingExemptionAfterEur * 0.1
                                  )}
                                </span>{" "}
                                in future tax (check TOB friction).
                                <div className="mt-2.5 flex flex-col items-start gap-1.5">
                                  <span className="text-[11px] text-emerald-300/90">
                                    Candidates from your portfolio:
                                  </span>
                                  {harvestSuggestions.map((s) => (
                                    <button
                                      key={s.holdingKey}
                                      type="button"
                                      onClick={() =>
                                        handleAddSuggestedHolding(s)
                                      }
                                      className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-100 transition hover:bg-emerald-500/25"
                                    >
                                      <span>+ {s.instrumentName}</span>
                                      <span className="font-mono text-emerald-300">
                                        (
                                        {formatEur(s.unrealizedGainEur, {
                                          signed: true,
                                        })}
                                        )
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              </>
                            )
                          ) : isNl ? (
                            <>
                              <strong className="font-semibold text-emerald-300">
                                Aanbeveling:
                              </strong>{" "}
                              Alle posities met winst uit je portefeuille zitten
                              al in deze simulatie. Je resterende{" "}
                              <span className="font-mono font-semibold text-white">
                                {formatEur(
                                  activeDelta.remainingExemptionAfterEur
                                )}
                              </span>{" "}
                              vrijstelling blijft onbenut als je dit jaar geen
                              andere meerwaarden meer realiseert.
                            </>
                          ) : (
                            <>
                              <strong className="font-semibold text-emerald-300">
                                Recommendation:
                              </strong>{" "}
                              All positions with unrealized gains in your
                              portfolio are already included in this simulation.
                              Your remaining{" "}
                              <span className="font-mono font-semibold text-white">
                                {formatEur(
                                  activeDelta.remainingExemptionAfterEur
                                )}
                              </span>{" "}
                              exemption remains unused if you realize no other
                              gains this year.
                            </>
                          )
                        ) : activeDelta.additionalRealizedGainEur < 0 ? (
                          isNl ? (
                            <>
                              <strong className="font-semibold text-emerald-300">
                                Aanbeveling:
                              </strong>{" "}
                              Deze minderwaarde verlaagt enkel je belastbare
                              meerwaarde in {simResult?.targetYear} en is niet
                              overdraagbaar naar volgende jaren.
                            </>
                          ) : (
                            <>
                              <strong className="font-semibold text-emerald-300">
                                Recommendation:
                              </strong>{" "}
                              This capital loss only offsets gains realized in{" "}
                              {simResult?.targetYear} and cannot be carried
                              forward to future years.
                            </>
                          )
                        ) : isNl ? (
                          <>
                            <strong className="font-semibold text-emerald-300">
                              Aanbeveling:
                            </strong>{" "}
                            Je benut je vrijstelling voor {simResult?.targetYear}{" "}
                            nagenoeg volledig zonder meerwaardebelasting te
                            betalen.
                          </>
                        ) : (
                          <>
                            <strong className="font-semibold text-emerald-300">
                              Recommendation:
                            </strong>{" "}
                            You are using almost your entire{" "}
                            {simResult?.targetYear} exemption with €0 capital
                            gains tax.
                          </>
                        )
                      ) : isNl ? (
                        <>
                          <strong className="font-semibold text-amber-300">
                            Aanbeveling:
                          </strong>{" "}
                          Overweeg om het gedeelte boven je vrijstelling (
                          <span className="font-mono font-semibold text-white">
                            {formatEur(activeDelta.additionalTaxDueEur * 10)}
                          </span>{" "}
                          meerwaarde) uit te stellen naar{" "}
                          {(simResult?.targetYear ?? 2026) + 1} om opnieuw de
                          jaarlijkse vrijstelling te benutten, of verreken dit
                          jaar met eventuele minderwaarden.
                        </>
                      ) : (
                        <>
                          <strong className="font-semibold text-amber-300">
                            Recommendation:
                          </strong>{" "}
                          Consider deferring the portion above your exemption (
                          <span className="font-mono font-semibold text-white">
                            {formatEur(activeDelta.additionalTaxDueEur * 10)}
                          </span>{" "}
                          gain) to {(simResult?.targetYear ?? 2026) + 1} to use
                          next year&apos;s exemption, or offset with realized
                          losses this year.
                        </>
                      )}
                    </div>

                  <p className="text-[11px] leading-relaxed text-slate-500">
                    {isNl
                      ? "Oudste aankopen eerst. Voor wat je vóór 2026 kocht, telt de slotkoers van 31/12/2025 als die hoger is. Bij een rekening op twee namen telt jouw helft. Bij opt-in houdt je bank 10% in op elke winst; het verschil krijg je terug via je aangifte. Indicatief, geen fiscaal advies."
                      : "First-in, first-out (FIFO). For pre-2026 holdings, the 31/12/2025 closing price applies as floor. Joint accounts use your ownership share. Under opt-in, your bank withholds 10% per gain and any excess is reclaimed via your tax return. Indicative, not tax advice."}
                  </p>
                </div>
              )}
            </>
          )}
    </div>
  );
}

export function SaleSimulatorModal({ open, onClose }: SaleSimulatorModalProps) {
  const { messages, activeTaxpayer } = useApp();

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sale-simulator-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
              <Calculator className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="sale-simulator-title"
                className="text-base font-semibold text-slate-50"
              >
                {messages.simulator.title}
                {activeTaxpayer ? (
                  <span className="ml-2 text-xs font-normal text-slate-400">
                    · {activeTaxpayer.name}
                  </span>
                ) : null}
              </h2>
              <p className="text-xs text-slate-400">
                {messages.simulator.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close simulator"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          <SaleSimulatorBody active={open} />
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-slate-950/60 px-6 py-3.5">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>{messages.simulator.nonDestructiveNote}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-1.5 text-xs font-medium text-slate-100 transition hover:bg-slate-700"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
