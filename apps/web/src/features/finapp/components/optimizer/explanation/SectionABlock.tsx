"use client";

import React from "react";
import { AlertTriangle, Sparkles } from "lucide-react";
import type { OptimizerAction, OptimizerResult } from "@product/core";
import { formatEur, formatPercent } from "@product/contracts";

function formatQty(qty: number): string {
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

function describeActionFormula(
  action: OptimizerAction,
  isNl: boolean
): string {
  const shareText =
    action.ownershipShare < 0.9999
      ? ` × ${formatPercent(action.ownershipShare, 0)}`
      : "";
  const verb = isNl ? "Verkoop" : "Sell";
  const rebuy =
    action.action === "SELL_AND_REBUY"
      ? isNl
        ? " & koop terug"
        : " & rebuy"
      : "";
  return `${verb}${rebuy} ${formatQty(action.quantity)} × (${formatEur(
    action.unitPriceEur
  )} − ${formatEur(action.basisUnitPriceEur)})${shareText} = ${formatEur(
    action.harvestedGainEur,
    { signed: true }
  )}`;
}

export function SectionABlock({
  result,
  taxYear,
  isNl,
  hideSectionPrefix = false,
}: {
  result: OptimizerResult | null;
  taxYear: number;
  isNl: boolean;
  hideSectionPrefix?: boolean;
}) {
  if (!result) {
    return (
      <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
        {isNl
          ? "Sectie A wordt berekend..."
          : "Calculating Section A numbers..."}
      </div>
    );
  }

  const { summary, activeMode, actions, alerts } = result;
  const isCashMode = activeMode === "CASH_NEED_LIQUIDATION";
  const topActions = actions.slice(0, 3);

  const modeDescription =
    activeMode === "TAX_GAIN_HARVESTING"
      ? isNl
        ? `Je hebt nog ${formatEur(summary.remainingExemptionBeforeEur)} jaarlijkse vrijstelling over in ${taxYear}. De optimizer zoekt posities met latente winst die je kunt verkopen en meteen terugkopen (Sell & Rebuy) om je aankoopbasis fiscaal te verhogen zonder belasting te betalen.`
        : `You still have ${formatEur(summary.remainingExemptionBeforeEur)} of Annual Exemption left in ${taxYear}. The optimizer finds profitable positions to Sell & Rebuy, stepping up your cost basis tax-free.`
      : activeMode === "TAX_LOSS_HARVESTING"
        ? isNl
          ? `Je netto gerealiseerde winst (${formatEur(summary.netRealizedGainBeforeEur)}) ligt boven je vrijstelling, waardoor er nu ${formatEur(summary.taxDueBeforeEur)} belasting verschuldigd is. De optimizer zoekt verliesposities om je belastbare winst (en 10% belasting) te verlagen.`
          : `Your net realized gain (${formatEur(summary.netRealizedGainBeforeEur)}) exceeds your exemption, creating ${formatEur(summary.taxDueBeforeEur)} tax due. The optimizer targets unrealized losses to offset taxable gains and cut the 10% tax.`
        : isNl
          ? `Je wil ${formatEur(summary.targetCashEur ?? 0)} cash vrijmaken in ${taxYear}. De optimizer rangschikt verkopen van laagste naar hoogste totale kost (eerst verliesposities, dan posities onder Historical Cost Exception, daarna laagste belastbare meerwaarde) + enkelvoudige frictiekosten.`
          : `You need to raise ${formatEur(summary.targetCashEur ?? 0)} cash in ${taxYear}. Sales are ranked from lowest to highest total cost (losses first, then Historical Cost Exception buffers, then lowest-gain lots) plus single-leg friction.`;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-emerald-400" />
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
          {hideSectionPrefix
            ? activeMode === "CASH_NEED_LIQUIDATION"
              ? isNl
                ? "Automatische cash optimalisatie"
                : "Automatic Cash Optimization"
              : isNl
                ? "Automatische fiscale optimalisatie"
                : "Automatic Tax Optimization"
            : isNl
              ? "Sectie A — Wat verkoop ik best?"
              : "Section A — What Should I Sell?"}
        </h3>
      </div>

      <p className="text-xs leading-relaxed text-slate-300">{modeDescription}</p>

      {/* Live before -> after numbers */}
      <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs space-y-1.5 tabular-nums">
        <div className="font-medium text-slate-200">
          {isNl ? `Cijfers voor ${taxYear}` : `Live Numbers for ${taxYear}`}
        </div>
        <div className="flex justify-between text-slate-400">
          <span>{isNl ? "Netto winst (voor → na)" : "Net gain (before → after)"}</span>
          <span className="text-slate-200">
            {formatEur(summary.netRealizedGainBeforeEur, { signed: true })} →{" "}
            {formatEur(summary.netRealizedGainAfterEur, { signed: true })}
          </span>
        </div>
        <div className="flex justify-between text-slate-400">
          <span>{isNl ? "Resterende vrijstelling" : "Remaining exemption"}</span>
          <span className="text-emerald-300">
            {formatEur(summary.remainingExemptionBeforeEur)} →{" "}
            {formatEur(summary.remainingExemptionAfterEur)}
          </span>
        </div>
        {isCashMode ? (
          <>
            <div className="flex justify-between text-slate-400">
              <span>{isNl ? "Opgehaalde cash" : "Cash raised"}</span>
              <span className="text-sky-300">
                {formatEur(summary.totalProceedsEur)}
                {summary.cashShortfallEur > 0.01
                  ? ` (${isNl ? "tekort" : "shortfall"} ${formatEur(summary.cashShortfallEur)})`
                  : ""}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-800/80 pt-1.5 text-slate-300">
              <span>{isNl ? "Totale kost" : "Total cost"}</span>
              <span className="font-semibold text-rose-300">
                {formatEur(summary.totalImmediateTaxDueEur)} +{" "}
                {formatEur(summary.totalFrictionCostEur)} ={" "}
                {formatEur(
                  summary.totalImmediateTaxDueEur + summary.totalFrictionCostEur
                )}
              </span>
            </div>
          </>
        ) : (
          <div className="flex justify-between border-t border-slate-800/80 pt-1.5 text-slate-300">
            <span>{isNl ? "Netto winstformule" : "Net profit math"}</span>
            <span
              className={`font-semibold ${
                summary.totalNetProfitEur >= 0
                  ? "text-emerald-300"
                  : "text-rose-300"
              }`}
            >
              {formatEur(summary.totalTaxSavedEur)} −{" "}
              {formatEur(summary.totalFrictionCostEur)} ={" "}
              {formatEur(summary.totalNetProfitEur, { signed: true })}
            </span>
          </div>
        )}
      </div>

      {/* Top recommended actions breakdown */}
      {topActions.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            {isNl
              ? `Top ${topActions.length} aanbevolen ${topActions.length === 1 ? "actie" : "acties"}`
              : `Top ${topActions.length} Recommended ${topActions.length === 1 ? "Action" : "Actions"}`}
          </div>
          {topActions.map((act) => (
            <div
              key={`${act.rank}-${act.accountId}-${act.isin}-${act.lotId ?? "pre"}`}
              className="rounded-lg border border-slate-800/90 bg-slate-950/50 p-2.5 text-[11px] space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-slate-200 truncate">
                  #{act.rank} {act.instrumentName} ({act.accountName})
                </span>
                <span
                  className={`shrink-0 font-semibold tabular-nums ${
                    act.netProfitEur >= 0 ? "text-emerald-300" : "text-rose-300"
                  }`}
                >
                  {formatEur(act.netProfitEur, { signed: true })}
                </span>
              </div>
              <div className="text-slate-400 tabular-nums">
                {describeActionFormula(act, isNl)}
              </div>
              <div className="text-slate-500 tabular-nums">
                {isNl ? "Frictie" : "Friction"}: TOB{" "}
                {formatEur(act.frictionBreakdown.tobEur)} +{" "}
                {isNl ? "Makelaar" : "Broker"}{" "}
                {formatEur(act.frictionBreakdown.brokerageEur)}
                {act.frictionBreakdown.fxFeeEur > 0
                  ? ` + FX ${formatEur(act.frictionBreakdown.fxFeeEur)}`
                  : ""}{" "}
                = {formatEur(act.frictionCostEur)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Alerts explanation */}
      {alerts.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>
              {isNl ? "Actieve waarschuwingen" : "Active Strategic Alerts"}
            </span>
          </div>
          {alerts.map((al, i) => (
            <div
              key={`${al.type}-${i}`}
              className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-100/90"
            >
              {al.type === "HISTORICAL_BASIS_CLIFF_2030" ? (
                <span>
                  <strong>{al.instrumentName}</strong>:{" "}
                  {isNl
                    ? `Historische aankoopprijs (${formatEur(al.weightedAvgOrigPriceEur)}) ligt boven de 2025-12-31 fotomomentkoers (${formatEur(al.snapshotPrice2025Eur)}). Na 31/12/2030 vervalt die bescherming, goed voor max. ${formatEur(al.maxExtraTaxExposureEur)} extra belastingrisico.`
                    : `Historical cost (${formatEur(al.weightedAvgOrigPriceEur)}) is above the 2025-12-31 snapshot (${formatEur(al.snapshotPrice2025Eur)}). After 2030-12-31 that exception expires, exposing up to ${formatEur(al.maxExtraTaxExposureEur)} extra tax.`}
                </span>
              ) : (
                <span>
                  {isNl
                    ? `Door nu ${formatEur(al.proposedHarvestGainEur)} te harvesten verlies je ${formatEur(al.carryForwardForfeitedEur)} overdraagbare vrijstelling (10% toekomstige besparing) en betaal je ${formatEur(al.estimatedFrictionEur)} frictie.`
                    : `Harvesting ${formatEur(al.proposedHarvestGainEur)} now forfeits ${formatEur(al.carryForwardForfeitedEur)} of carry-forward exemption while costing ${formatEur(al.estimatedFrictionEur)} in friction.`}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
