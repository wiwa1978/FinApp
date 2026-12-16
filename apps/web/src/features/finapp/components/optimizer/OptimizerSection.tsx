"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  Coins,
  Info,
  RefreshCw,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import type {
  OptimizerAction,
  OptimizerRequestMode,
  OptimizerResult,
  StrategicAlert,
} from "@product/core";
import type { SimulatorSeedItem } from "@/features/finapp/components/simulator/SaleSimulatorModal";
import { BrokerBadge } from "@/features/finapp/components/dashboard/BrokerBadge";
import { formatEur, formatPercent } from "@product/contracts";

interface OptimizerApiResponse {
  result: OptimizerResult;
  yearsAvailable: number[];
  error?: string;
}

function formatQuantity(qty: number): string {
  if (Math.abs(qty - Math.round(qty)) < 1e-6) {
    return new Intl.NumberFormat("en-IE", { maximumFractionDigits: 0 }).format(
      Math.round(qty)
    );
  }
  return new Intl.NumberFormat("en-IE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(qty);
}

function ActionBadge({ action }: { action: OptimizerAction["action"] }) {
  if (action === "SELL_AND_REBUY") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-300">
        <RefreshCw className="h-3 w-3" />
        Sell &amp; Rebuy
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-xs font-medium text-sky-300">
      <Coins className="h-3 w-3" />
      Sell
    </span>
  );
}

function StrategicAlertCard({ alert }: { alert: StrategicAlert }) {
  if (alert.type === "HISTORICAL_BASIS_CLIFF_2030") {
    return (
      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-medium text-amber-200">
                {alert.title}
              </h4>
              <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-xs font-medium text-amber-300 tabular-nums">
                Up to {formatEur(alert.maxExtraTaxExposureEur)} future tax risk
              </span>
            </div>
            <p className="text-xs leading-relaxed text-amber-100/80">
              {alert.message}
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-amber-200/80 tabular-nums">
              <span>Account: {alert.accountName}</span>
              <span>ISIN: {alert.isin}</span>
              <span>
                V_orig_avg: {formatEur(alert.weightedAvgOrigPriceEur)}
              </span>
              <span>V_snap: {formatEur(alert.snapshotPrice2025Eur)}</span>
              <span>Current: {formatEur(alert.currentPriceEur)}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-medium text-amber-200">
              {alert.title}
            </h4>
            <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-xs font-medium text-amber-300 tabular-nums">
              {formatEur(alert.carryForwardForfeitedEur)} Carry-Forward at stake
            </span>
          </div>
          <p className="text-xs leading-relaxed text-amber-100/80">
            {alert.message}
          </p>
        </div>
      </div>
    </div>
  );
}

export interface OptimizerSectionState {
  mode: OptimizerRequestMode;
  taxYear: number;
  targetCashInput: string;
  loading: boolean;
  result: OptimizerResult | null;
}

export function OptimizerSection({
  onStateChange,
  onSimulateActions,
  variant = "full",
  fixedMode,
}: {
  onStateChange?: (state: OptimizerSectionState) => void;
  onSimulateActions?: (items: SimulatorSeedItem[]) => void;
  variant?: "full" | "compact";
  fixedMode?: OptimizerRequestMode;
}) {
  const { messages, locale, activeTaxpayerId, activeTaxProfile } = useApp();
  const isNl = locale === "nl";
  const [mode, setMode] = useState<OptimizerRequestMode>(
    fixedMode ?? "TAX_OPTIMIZATION"
  );
  const [taxYear, setTaxYear] = useState<number>(
    activeTaxProfile?.startYear ?? 2026
  );
  const [targetCashInput, setTargetCashInput] = useState<string>("10000");
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OptimizerResult | null>(null);

  useEffect(() => {
    onStateChange?.({
      mode,
      taxYear,
      targetCashInput,
      loading,
      result,
    });
  }, [mode, taxYear, targetCashInput, loading, result, onStateChange]);

  const yearOptions = useMemo(() => {
    const start = activeTaxProfile?.startYear ?? 2026;
    const years: number[] = [];
    for (let y = start; y <= Math.max(2031, start + 5); y++) {
      years.push(y);
    }
    return years;
  }, [activeTaxProfile]);

  const runOptimization = useCallback(
    async (
      nextMode: OptimizerRequestMode,
      nextYear: number,
      cashText: string
    ) => {
      if (!activeTaxpayerId) return;

      const parsedCash = Number(cashText);
      if (
        nextMode === "CASH_NEED" &&
        (!Number.isFinite(parsedCash) || parsedCash <= 0)
      ) {
        setError("Enter a positive target cash amount in EUR.");
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const res = await finappFetch("/api/optimizer", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            taxpayerId: activeTaxpayerId,
            taxYear: nextYear,
            mode: nextMode,
            targetCashEur: nextMode === "CASH_NEED" ? parsedCash : undefined,
          }),
        });
        const data = (await res.json()) as OptimizerApiResponse;
        if (!res.ok) {
          throw new Error(data.error ?? `Optimizer request failed (${res.status})`);
        }
        setResult(data.result);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to run optimizer");
      } finally {
        setLoading(false);
      }
    },
    [activeTaxpayerId]
  );

  useEffect(() => {
    if (!activeTaxpayerId) return;
    void runOptimization(mode, taxYear, targetCashInput);
    // Re-run automatically when taxpayer, mode, or taxYear changes.
    // For CASH_NEED amount edits, user submits via button/Enter.
  }, [activeTaxpayerId, mode, taxYear]);

  const handleCashSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runOptimization("CASH_NEED", taxYear, targetCashInput);
  };

  const isCashMode = result?.activeMode === "CASH_NEED_LIQUIDATION";

  const isCompact = variant === "compact";

  return (
    <section
      className={
        isCompact
          ? "space-y-5"
          : "space-y-6 rounded-xl border border-slate-800 bg-slate-900/70 p-6"
      }
    >
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        {!isCompact && (
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-emerald-400" />
              <h2 className="text-lg font-semibold text-slate-50">
                {messages.optimizer.sectionATitle}
              </h2>
            </div>
            <p className="mt-1 text-sm text-slate-400">
              {messages.optimizer.sectionASubtitle}
            </p>
          </div>
        )}

        {/* Mode Toggle & Year Selector */}
        <div className="flex flex-wrap items-center gap-3">
          {!fixedMode && (
            <div
              className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-1"
              role="tablist"
              aria-label="Optimizer Mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "TAX_OPTIMIZATION"}
                onClick={() => setMode("TAX_OPTIMIZATION")}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  mode === "TAX_OPTIMIZATION"
                    ? "bg-emerald-500/20 text-emerald-300 shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {messages.optimizer.modeTaxOptimization}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "CASH_NEED"}
                onClick={() => setMode("CASH_NEED")}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  mode === "CASH_NEED"
                    ? "bg-sky-500/20 text-sky-300 shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {messages.optimizer.modeCashNeed}
              </button>
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-slate-400">
            <span>Tax Year</span>
            <select
              value={taxYear}
              onChange={(e) => setTaxYear(Number(e.target.value))}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-100 focus:border-emerald-500 focus:outline-none"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Cash-Need Target Input Bar */}
      {mode === "CASH_NEED" && (
        <form
          onSubmit={handleCashSubmit}
          className="flex flex-wrap items-end gap-3 rounded-lg border border-sky-500/25 bg-sky-950/20 p-4"
        >
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-sky-200">
              {messages.optimizer.targetCashLabel}
            </span>
            <input
              type="number"
              min="1"
              step="100"
              value={targetCashInput}
              onChange={(e) => setTargetCashInput(e.target.value)}
              className="w-48 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 tabular-nums focus:border-sky-400 focus:outline-none"
              placeholder="e.g. 10000"
            />
          </label>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
          >
            <Calculator className="h-4 w-4" />
            {messages.optimizer.runButton}
          </button>
          <p className="text-xs text-slate-400">
            Minimizes immediate capital gains tax + single-leg sell Friction
            Cost across all Accounts (losses first, then Historical Cost
            Exception buffers, then lowest-gain lots).
          </p>
        </form>
      )}

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Compact 2-Column Layout (Matches Manual Optimization) */}
      {!loading && result && isCompact && (
        <div className="space-y-5">
          <div className="grid items-start gap-6 lg:grid-cols-12">
            {/* Left Section: Recommended Positions */}
            <div className="space-y-3 lg:col-span-7">
              {result.actions.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-6 text-center text-sm text-slate-400">
                  {messages.optimizer.noActionsMessage}
                </div>
              ) : (
                result.actions.map((row) => (
                  <div
                    key={`${row.rank}-${row.accountId}-${row.isin}-${row.lotId ?? "pre"}`}
                    className="rounded-xl border border-slate-800 bg-slate-950/60 p-4"
                  >
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-medium text-slate-400">
                          {isNl ? `Positie #${row.rank}` : `Position #${row.rank}`}
                        </span>
                        <BrokerBadge broker={row.broker} />
                        <ActionBadge action={row.action} />
                      </div>
                      {onSimulateActions && (
                        <button
                          type="button"
                          onClick={() =>
                            onSimulateActions([
                              {
                                accountId: row.accountId,
                                isin: row.isin,
                                quantity: row.quantity,
                                unitPriceEur: row.unitPriceEur,
                              },
                            ])
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:border-blue-500/50 hover:text-blue-300"
                        >
                          {isNl ? "Aanpassen in handmatig →" : "Tweak manually →"}
                        </button>
                      )}
                    </div>

                    <div className="text-sm font-semibold text-slate-100">
                      {row.instrumentName}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      {row.accountName} · {row.ticker ?? row.isin}
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-3 border-t border-slate-800/70 pt-3 text-xs">
                      <div>
                        <div className="text-[11px] text-slate-400">
                          {isNl ? "Aantal" : "Quantity"}
                        </div>
                        <div className="mt-0.5 font-mono font-medium text-slate-100">
                          {formatQuantity(row.quantity)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">
                          {isNl ? "Koers" : "Price"}
                        </div>
                        <div className="mt-0.5 font-mono font-medium text-slate-100">
                          {formatEur(row.unitPriceEur)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] text-slate-400">
                          {isNl ? "Meerwaarde" : "Gain"}
                        </div>
                        <div
                          className={`mt-0.5 font-mono font-semibold ${
                            row.harvestedGainEur >= 0
                              ? "text-emerald-400"
                              : "text-rose-400"
                          }`}
                        >
                          {formatEur(row.harvestedGainEur, { signed: true })}
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Right Section: Live Tax Calculation Ledger */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-5 lg:col-span-5">
              <div className="space-y-4">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-sm font-medium text-slate-200">
                    {isCashMode
                      ? isNl
                        ? "Extra meerwaardebelasting"
                        : "Additional capital gains tax"
                      : isNl
                        ? "Belastingbesparing (10%)"
                        : "Tax saved (10%)"}
                  </span>
                  <span
                    className={`text-2xl font-bold tracking-tight ${
                      isCashMode
                        ? result.summary.totalImmediateTaxDueEur > 0
                          ? "text-amber-300"
                          : "text-slate-50"
                        : "text-emerald-400"
                    }`}
                  >
                    {isCashMode
                      ? formatEur(result.summary.totalImmediateTaxDueEur)
                      : formatEur(result.summary.totalTaxSavedEur)}
                  </span>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">
                      {isNl ? "Verkoopbedrag" : "Sale proceeds"}
                    </span>
                    <span className="font-mono text-slate-200">
                      {formatEur(result.summary.totalProceedsEur)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">
                      {isNl ? "Beurstaks & kosten" : "TOB & friction"}
                    </span>
                    <span className="font-mono text-slate-300">
                      − {formatEur(result.summary.totalFrictionCostEur)}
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
                        result.summary.totalHarvestedGainEur > 0
                          ? "text-emerald-400"
                          : result.summary.totalHarvestedGainEur < 0
                            ? "text-rose-400"
                            : "text-slate-200"
                      }`}
                    >
                      {formatEur(result.summary.totalHarvestedGainEur, {
                        signed: true,
                      })}
                    </span>
                  </div>
                  {!isCashMode && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">
                        {isNl ? "Netto voordeel" : "Net benefit"}
                      </span>
                      <span
                        className={`font-mono font-semibold ${
                          result.summary.totalNetProfitEur >= 0
                            ? "text-emerald-400"
                            : "text-rose-400"
                        }`}
                      >
                        {formatEur(result.summary.totalNetProfitEur, {
                          signed: true,
                        })}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-slate-400">
                      {isNl ? "Vrijstelling over" : "Remaining exemption"}
                    </span>
                    <span className="flex items-center gap-1.5 font-mono text-slate-200">
                      <span>
                        {formatEur(result.summary.remainingExemptionBeforeEur)}
                      </span>
                      <ArrowRight className="h-3 w-3 text-slate-500" />
                      <span className="font-semibold text-slate-50">
                        {formatEur(result.summary.remainingExemptionAfterEur)}
                      </span>
                    </span>
                  </div>
                </div>

                {onSimulateActions && result.actions.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onSimulateActions(
                        result.actions.map((a) => ({
                          accountId: a.accountId,
                          isin: a.isin,
                          quantity: a.quantity,
                          unitPriceEur: a.unitPriceEur,
                        }))
                      )
                    }
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-blue-500/40 bg-blue-500/15 px-3 py-2 text-xs font-semibold text-blue-300 transition hover:bg-blue-500/25"
                  >
                    <span>
                      {isNl
                        ? "Plan handmatig aanpassen"
                        : "Tweak plan manually"}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Full-width Recommendation Banner */}
          <div className="rounded-lg border border-emerald-500/25 bg-emerald-950/30 px-4 py-3 text-xs leading-relaxed text-emerald-200">
            {result.actions.length > 0 ? (
              isNl ? (
                <>
                  <strong className="font-semibold text-emerald-300">
                    Aanbeveling:
                  </strong>{" "}
                  Verkoop en koop bovenstaande {result.actions.length}{" "}
                  {result.actions.length === 1 ? "positie" : "posities"} meteen
                  terug vóór 31 december om{" "}
                  <span className="font-mono font-semibold text-white">
                    {formatEur(result.summary.totalTaxSavedEur)}
                  </span>{" "}
                  aan toekomstige belasting te besparen (na{" "}
                  <span className="font-mono font-semibold text-white">
                    {formatEur(result.summary.totalFrictionCostEur)}
                  </span>{" "}
                  kosten geeft dat{" "}
                  <span className="font-mono font-semibold text-white">
                    {formatEur(result.summary.totalNetProfitEur, {
                      signed: true,
                    })}
                  </span>{" "}
                  netto voordeel).
                </>
              ) : (
                <>
                  <strong className="font-semibold text-emerald-300">
                    Recommendation:
                  </strong>{" "}
                  Sell and immediately rebuy the {result.actions.length}{" "}
                  {result.actions.length === 1 ? "position" : "positions"} above
                  before Dec 31 to save{" "}
                  <span className="font-mono font-semibold text-white">
                    {formatEur(result.summary.totalTaxSavedEur)}
                  </span>{" "}
                  in future tax (net{" "}
                  <span className="font-mono font-semibold text-white">
                    {formatEur(result.summary.totalNetProfitEur, {
                      signed: true,
                    })}
                  </span>{" "}
                  after{" "}
                  <span className="font-mono font-semibold text-white">
                    {formatEur(result.summary.totalFrictionCostEur)}
                  </span>{" "}
                  friction).
                </>
              )
            ) : (
              messages.optimizer.noActionsMessage
            )}
          </div>
        </div>
      )}

      {/* Active Mode Banner + Summary KPIs (Full Standalone View) */}
      {!loading && result && !isCompact && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 border-y border-slate-800 py-3">
            <div className="flex items-center gap-2">
              {result.activeMode === "TAX_GAIN_HARVESTING" && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
                  <TrendingUp className="h-3.5 w-3.5" />
                  {messages.optimizer.activeModeLabels.TAX_GAIN_HARVESTING}
                </span>
              )}
              {result.activeMode === "TAX_LOSS_HARVESTING" && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
                  <TrendingDown className="h-3.5 w-3.5" />
                  {messages.optimizer.activeModeLabels.TAX_LOSS_HARVESTING}
                </span>
              )}
              {result.activeMode === "CASH_NEED_LIQUIDATION" && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-medium text-sky-300">
                  <Coins className="h-3.5 w-3.5" />
                  {messages.optimizer.activeModeLabels.CASH_NEED_LIQUIDATION}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-400 tabular-nums">
              <span>Remaining Exemption:</span>
              <span className="font-medium text-slate-200">
                {formatEur(result.summary.remainingExemptionBeforeEur)}
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
              <span className="font-medium text-emerald-300">
                {formatEur(result.summary.remainingExemptionAfterEur)}
              </span>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4">
              <p className="text-xs text-slate-400">
                {isCashMode ? "Cash Raised (Proceeds)" : "Harvested Gain / Loss"}
              </p>
              <p className="mt-1 text-xl font-semibold text-slate-50 tabular-nums">
                {isCashMode
                  ? formatEur(result.summary.totalProceedsEur)
                  : formatEur(result.summary.totalHarvestedGainEur, {
                      signed: true,
                    })}
              </p>
              {isCashMode && result.summary.cashShortfallEur > 0.01 && (
                <p className="mt-1 text-xs text-amber-400 tabular-nums">
                  Shortfall: {formatEur(result.summary.cashShortfallEur)}
                </p>
              )}
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4">
              <p className="text-xs text-slate-400">
                {isCashMode ? "Immediate Tax Due" : "Tax Saved (10%)"}
              </p>
              <p
                className={`mt-1 text-xl font-semibold tabular-nums ${
                  isCashMode
                    ? result.summary.totalImmediateTaxDueEur > 0
                      ? "text-rose-400"
                      : "text-emerald-400"
                    : "text-emerald-400"
                }`}
              >
                {isCashMode
                  ? formatEur(result.summary.totalImmediateTaxDueEur)
                  : formatEur(result.summary.totalTaxSavedEur)}
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4">
              <p className="text-xs text-slate-400">Est. Friction Cost</p>
              <p className="mt-1 text-xl font-semibold text-amber-300 tabular-nums">
                {formatEur(result.summary.totalFrictionCostEur)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {isCashMode
                  ? "Single-leg TOB + brokerage + FX"
                  : "Round-trip 2× (TOB + brokerage + FX)"}
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4">
              <p className="text-xs text-slate-400">
                {isCashMode ? "Total Liquidation Cost" : "Net Profit (EUR)"}
              </p>
              <p
                className={`mt-1 text-xl font-semibold tabular-nums ${
                  isCashMode
                    ? "text-slate-100"
                    : result.summary.totalNetProfitEur >= 0
                      ? "text-emerald-400"
                      : "text-rose-400"
                }`}
              >
                {isCashMode
                  ? formatEur(
                      result.summary.totalImmediateTaxDueEur +
                        result.summary.totalFrictionCostEur
                    )
                  : formatEur(result.summary.totalNetProfitEur, {
                      signed: true,
                    })}
              </p>
            </div>
          </div>

          {/* Missing Market Prices Notice */}
          {result.missingPriceIsins.length > 0 && (
            <div className="flex items-start gap-2.5 rounded-lg border border-slate-700 bg-slate-950/60 p-3 text-xs text-slate-300">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
              <span>
                Skipped {result.missingPriceIsins.length} Instrument(s) missing
                a current market price ({result.missingPriceIsins.join(", ")}).
                Fetch or enter current prices in{" "}
                <span className="font-medium text-slate-100">
                  Portfolio &amp; Import
                </span>{" "}
                to include them.
              </span>
            </div>
          )}

          {/* Ranked Action Table */}
          {onSimulateActions && result.actions.length > 0 && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-slate-400">
                {isNl
                  ? "Wil je aantallen of verkoopkoersen zelf aanpassen?"
                  : "Want to tweak quantities or sale prices yourself?"}
              </span>
              <button
                type="button"
                onClick={() =>
                  onSimulateActions(
                    result.actions.map((a) => ({
                      accountId: a.accountId,
                      isin: a.isin,
                      quantity: a.quantity,
                      unitPriceEur: a.unitPriceEur,
                    }))
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/40 bg-blue-500/15 px-3 py-1.5 text-xs font-semibold text-blue-300 transition hover:bg-blue-500/25"
              >
                <span>
                  {isNl
                    ? "Plan handmatig simuleren"
                    : "Simulate plan manually"}
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950/50">
            {result.actions.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                {messages.optimizer.noActionsMessage}
              </div>
            ) : (
              <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-900/80 text-xs uppercase tracking-wider text-slate-400">
                    <th className="px-3 py-3">#</th>
                    <th className="px-3 py-3">Broker</th>
                    <th className="px-3 py-3">Instrument</th>
                    <th className="px-3 py-3 text-right">Quantity</th>
                    <th className="px-3 py-3">Action</th>
                    <th className="px-3 py-3 text-right">Harvested Gain</th>
                    <th className="px-3 py-3 text-right">
                      {isCashMode ? "Tax Impact" : "Tax Saved"}
                    </th>
                    <th className="px-3 py-3 text-right">Est. Friction Cost</th>
                    <th className="px-3 py-3 text-right">Net Profit (EUR)</th>
                    {onSimulateActions && <th className="px-3 py-3 text-right" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {result.actions.map((row) => (
                    <tr
                      key={`${row.rank}-${row.accountId}-${row.isin}-${row.lotId ?? "pre"}`}
                      className="hover:bg-slate-900/60"
                    >
                      <td className="px-3 py-3 text-xs text-slate-500 tabular-nums">
                        {row.rank}
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-medium text-slate-100">
                          {row.accountName}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
                          <span>{row.broker}</span>
                          {row.ownershipShare < 0.9999 && (
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                              {formatPercent(row.ownershipShare, 0)} share
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-medium text-slate-100">
                          {row.instrumentName}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                          <span className="font-mono text-[11px]">
                            {row.ticker ?? row.isin}
                          </span>
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                            {row.source === "PRE_2026_BLOCK"
                              ? row.costBasisType === "HISTORICAL_COST_EXCEPTION"
                                ? "Pre-2026 (HCE)"
                                : "Pre-2026 Block"
                              : "FIFO Lot"}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        <div className="font-medium text-slate-100">
                          {formatQuantity(row.quantity)}
                        </div>
                        <div className="text-xs text-slate-500">
                          {row.isPartialLot
                            ? `of ${formatQuantity(row.availableQuantity)} (partial)`
                            : `@ ${formatEur(row.unitPriceEur)}`}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <ActionBadge action={row.action} />
                      </td>
                      <td
                        className={`px-3 py-3 text-right font-medium tabular-nums ${
                          row.harvestedGainEur > 0
                            ? "text-emerald-300"
                            : row.harvestedGainEur < 0
                              ? "text-amber-300"
                              : "text-slate-300"
                        }`}
                      >
                        {formatEur(row.harvestedGainEur, { signed: true })}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {isCashMode && row.immediateTaxDueEur > 0 ? (
                          <span className="font-medium text-rose-400">
                            -{formatEur(row.immediateTaxDueEur)}
                          </span>
                        ) : (
                          <span className="font-medium text-emerald-400">
                            {formatEur(row.taxSavedEur)}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        <div className="font-medium text-amber-300">
                          {formatEur(row.frictionCostEur)}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          TOB {formatEur(row.frictionBreakdown.tobEur)} · Fee{" "}
                          {formatEur(row.frictionBreakdown.brokerageEur)}
                          {row.frictionBreakdown.fxFeeEur > 0
                            ? ` · FX ${formatEur(row.frictionBreakdown.fxFeeEur)}`
                            : ""}
                        </div>
                      </td>
                      <td
                        className={`px-3 py-3 text-right font-semibold tabular-nums ${
                          row.netProfitEur >= 0
                            ? "text-emerald-400"
                            : "text-rose-400"
                        }`}
                      >
                        {formatEur(row.netProfitEur, { signed: true })}
                      </td>
                      {onSimulateActions && (
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              onSimulateActions([
                                {
                                  accountId: row.accountId,
                                  isin: row.isin,
                                  quantity: row.quantity,
                                  unitPriceEur: row.unitPriceEur,
                                },
                              ])
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:border-blue-500/50 hover:text-blue-300"
                          >
                            + {isNl ? "Simuleer" : "Simulate"}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Strategic Alerts Panel */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-200">
              {messages.optimizer.strategicAlertsTitle}
            </h3>
            {result.alerts.length === 0 ? (
              <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/40 p-3.5 text-xs text-slate-400">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                <span>{messages.optimizer.noAlertsMessage}</span>
              </div>
            ) : (
              <div className="space-y-2.5">
                {result.alerts.map((alert, idx) => (
                  <StrategicAlertCard
                    key={`${alert.type}-${idx}`}
                    alert={alert}
                  />
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {loading && !result && (
        <div className="py-10 text-center text-sm text-slate-400">
          Calculating tax-optimal trades…
        </div>
      )}
    </section>
  );
}
