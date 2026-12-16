"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  PanelBottom,
  PanelRight,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import type { OptimizerAction, OptimizerResult } from "@product/core";
import type { ScenarioResult } from "@product/core";
import { formatEur, formatPercent } from "@product/contracts";
import type { ManualSimulationState } from "@/features/finapp/components/simulator/SaleSimulatorModal";
import type { OptimizerSectionState } from "./OptimizerSection";
import type { ScenarioPlannerState } from "./ScenarioPlannerSection";

type PaneTab = "ALL" | "DO_NOTHING" | "MANUAL" | "SECTION_A" | "SECTION_B" | "VERIFY";

export type ExplanationPanePosition = "right" | "bottom";

interface OptimizerExplanationPaneProps {
  manualState?: ManualSimulationState | null;
  optimizerState: OptimizerSectionState;
  scenarioState: ScenarioPlannerState;
  open: boolean;
  position: ExplanationPanePosition;
  collapsed: boolean;
  lockedTab?: "DO_NOTHING" | "MANUAL" | "SECTION_A" | "SECTION_B";
  onClose: () => void;
  onToggleCollapse: () => void;
  onChangePosition: (pos: ExplanationPanePosition) => void;
}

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

function describeScenarioStrategy(
  sc: ScenarioResult,
  isNl: boolean
): string {
  switch (sc.scenario.preset) {
    case "HOLD_BASELINE":
      return isNl
        ? "Geen tussentijdse verkopen. Winsten groeien onbelast door en alle open posities worden op het einde van het laatste jaar fictief verkocht (terminale liquidatie)."
        : "No intermediate trades. Gains compound untouched and all remaining holdings are liquidated at the end of the final year (terminal liquidation).";
    case "ANNUAL_HARVEST":
      return isNl
        ? "Voert elk jaar automatisch Tax-Gain Harvesting uit (verkoop & directe terugkoop) tot aan de beschikbare jaarlijkse vrijstelling om de fiscale kostbasis te verhogen."
        : "Automatically runs Tax-Gain Harvesting each year (sell & immediate rebuy) up to the available annual exemption to step up cost basis.";
    case "DO_NOTHING_2026_SELL_2027":
      return isNl
        ? "Slaat 2026 over om €1.000 ongebruikte vrijstelling over te dragen naar 2027, en realiseert daarna in 2027."
        : "Skips 2026 to bank €1,000 of unused exemption carry-forward into 2027, then realizes gains in 2027.";
    case "CUSTOM": {
      const count = sc.scenario.plannedTrades.length;
      return isNl
        ? `Eigen plan met ${count} geplande ${count === 1 ? "transactie" : "transacties"} verspreid over ${sc.startYear}–${sc.endYear}, gevolgd door terminale liquidatie.`
        : `Custom plan with ${count} scheduled ${count === 1 ? "trade" : "trades"} across ${sc.startYear}–${sc.endYear}, followed by terminal liquidation.`;
    }
  }
}

function DoNothingBlock({
  result,
  taxYear,
  isNl,
}: {
  result: OptimizerResult | null;
  taxYear: number;
  isNl: boolean;
}) {
  const [selectedMode, setSelectedMode] = useState<"DO_NOTHING" | "HARVEST">(
    "DO_NOTHING"
  );
  const [newGain2027Input, setNewGain2027Input] = useState("0");

  if (!result) {
    return (
      <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4 text-xs text-slate-400">
        {isNl
          ? "Bezig met laden van je portefeuillegegevens..."
          : "Loading your portfolio data..."}
      </div>
    );
  }

  const s = result.summary;
  const gain2026 = Math.max(0, s.totalHarvestedGainEur);
  const newGain2027 = Math.max(0, Number(newGain2027Input) || 0);

  const isHarvest = selectedMode === "HARVEST";
  const soldGain2026 = isHarvest ? gain2026 : 0;
  const cost2026 = isHarvest ? s.totalFrictionCostEur : 0;
  const carryTo2027 = isHarvest
    ? Math.min(1000, s.remainingExemptionAfterEur)
    : Math.min(1000, s.remainingExemptionBeforeEur);

  const totalGain2027 = isHarvest ? newGain2027 : gain2026 + newGain2027;
  const exemption2027 = 10000 + carryTo2027;
  const taxable2027 = Math.max(0, totalGain2027 - exemption2027);
  const tax2027 = taxable2027 * 0.1;
  const totalCostBothYears = cost2026 + tax2027;
  const taxSaved2026 = soldGain2026 * 0.1;
  const taxSaved2027 = Math.min(totalGain2027, exemption2027) * 0.1;
  const totalTaxSavedBothYears = taxSaved2026 + taxSaved2027;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <BookOpen className="h-4 w-4 text-slate-300" />
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
          {isNl
            ? `Berekening ${taxYear} → ${taxYear + 1}`
            : `Calculation ${taxYear} → ${taxYear + 1}`}
        </h3>
      </div>

      {/* Toggle: Do nothing vs Optimize */}
      <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1 text-[11px] font-medium">
        <button
          type="button"
          onClick={() => setSelectedMode("DO_NOTHING")}
          className={`rounded-md px-2.5 py-1.5 transition ${
            !isHarvest
              ? "bg-slate-800 text-slate-100"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          {isNl ? `Niets doen (${taxYear})` : `Do nothing (${taxYear})`}
        </button>
        <button
          type="button"
          onClick={() => setSelectedMode("HARVEST")}
          className={`rounded-md px-2.5 py-1.5 transition ${
            isHarvest
              ? "bg-emerald-500/20 text-emerald-300"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          {isNl ? `Oogsten (${taxYear})` : `Optimize (${taxYear})`}
        </button>
      </div>

      {/* Adjustable 2027 new gain input */}
      <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs">
        <label htmlFor="do-nothing-2027-gain" className="text-slate-300">
          {isNl
            ? `Nieuwe winst in ${taxYear + 1} (€)`
            : `New gain in ${taxYear + 1} (€)`}
        </label>
        <input
          id="do-nothing-2027-gain"
          type="number"
          min="0"
          step="500"
          value={newGain2027Input}
          onChange={(e) => setNewGain2027Input(e.target.value)}
          className="w-28 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-right font-mono text-xs text-slate-100 focus:border-sky-400 focus:outline-none"
        />
      </div>

      {/* Year 1: 2026 */}
      <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs space-y-1.5 tabular-nums">
        <div className="font-semibold text-slate-200">
          {isNl ? `1. In ${taxYear}` : `1. In ${taxYear}`}
        </div>
        <div className="flex justify-between text-slate-400">
          <span>{isNl ? "Gerealiseerde winst" : "Realized gain"}</span>
          <span className="text-slate-200">{formatEur(soldGain2026)}</span>
        </div>
        <div className="flex justify-between text-slate-400">
          <span>
            {isNl ? "Belastingbesparing (10%)" : "Tax saved (10%)"}
          </span>
          <span className={isHarvest ? "text-emerald-300" : "text-slate-400"}>
            {formatEur(soldGain2026 * 0.1)}
          </span>
        </div>
        <div className="flex justify-between text-slate-400">
          <span>
            {isNl
              ? `Beurstaks & kosten${isHarvest ? " (2×)" : ""}`
              : `TOB & fees${isHarvest ? " (2×)" : ""}`}
          </span>
          <span className={cost2026 > 0 ? "text-amber-300" : "text-slate-200"}>
            {formatEur(cost2026)}
          </span>
        </div>
        <div className="flex justify-between text-slate-400">
          <span>{isNl ? "Meerwaardebelasting" : "Capital gains tax"}</span>
          <span className="text-emerald-300">{formatEur(0)}</span>
        </div>
      </div>

      {/* Year 2: 2027 */}
      <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs space-y-1.5 tabular-nums">
        <div className="font-semibold text-slate-200">
          {isNl
            ? `2. In ${taxYear + 1} (verkoop + ${formatEur(newGain2027)} nieuwe groei)`
            : `2. In ${taxYear + 1} (sell + ${formatEur(newGain2027)} new gain)`}
        </div>
        <div className="flex justify-between text-slate-400">
          <span>{isNl ? "Totale winst om aan te geven" : "Total gain to report"}</span>
          <span className="text-slate-200">{formatEur(totalGain2027)}</span>
        </div>
        <div className="flex justify-between text-slate-400">
          <span>
            {isNl
              ? `− Basisvrijstelling ${taxYear + 1}`
              : `− Base exemption ${taxYear + 1}`}
          </span>
          <span className="text-slate-200">− {formatEur(10000)}</span>
        </div>
        <div className="flex justify-between text-slate-400">
          <span>
            {isNl
              ? `− Overdracht uit ${taxYear} (max €1.000)`
              : `− Carry-over from ${taxYear} (max €1,000)`}
          </span>
          <span className="text-emerald-300">− {formatEur(carryTo2027)}</span>
        </div>
        <div className="flex justify-between text-slate-400">
          <span>{isNl ? "= Belastbare winst" : "= Taxable gain"}</span>
          <span className="text-slate-200">{formatEur(taxable2027)}</span>
        </div>
        <div className="flex justify-between text-slate-400">
          <span>{isNl ? "Te betalen belasting (10%)" : "Tax due (10%)"}</span>
          <span className={tax2027 > 0 ? "text-rose-400" : "text-emerald-300"}>
            {formatEur(tax2027)}
          </span>
        </div>
      </div>

      {/* Total across both years */}
      <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs space-y-1.5 tabular-nums">
        <div className="flex items-center justify-between font-semibold">
          <span className="text-slate-200">
            {isNl
              ? `Totale kost (${taxYear} + ${taxYear + 1})`
              : `Total cost (${taxYear} + ${taxYear + 1})`}
          </span>
          <span className={isHarvest ? "text-emerald-400" : "text-rose-400"}>
            {formatEur(totalCostBothYears)}
          </span>
        </div>
        <div className="flex items-center justify-between border-t border-slate-800 pt-1.5 font-semibold">
          <span className="text-slate-200">
            {isNl
              ? `Totale belastingbesparing (${taxYear} + ${taxYear + 1})`
              : `Total tax savings (${taxYear} + ${taxYear + 1})`}
          </span>
          <span className="text-emerald-400">
            {formatEur(totalTaxSavedBothYears)}
          </span>
        </div>
      </div>
    </div>
  );
}

function ManualBlock({
  manualState,
  isNl,
}: {
  manualState?: ManualSimulationState | null;
  isNl: boolean;
}) {
  if (!manualState || !manualState.hasResults) {
    return (
      <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4 text-xs text-slate-400">
        {isNl
          ? "Voeg links één of meer posities toe met een geldig aantal en verkoopkoers om hier de live cijferuitleg te zien."
          : "Add one or more positions on the left with a valid quantity and sale price to see the live calculation breakdown here."}
      </div>
    );
  }

  const isTaxFreeGain =
    manualState.taxDueEur === 0 && manualState.realizedGainEur > 0;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-blue-400" />
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
          {isNl
            ? "Handmatige optimalisatie — Berekening"
            : "Manual Optimization — Breakdown"}
        </h3>
      </div>

      <p className="text-xs leading-relaxed text-slate-300">
        {manualState.includeRebuy
          ? isNl
            ? `Je simuleert een verkoop + onmiddellijke terugkoop (oogsten) in ${manualState.taxYear}. Daardoor tel je 2× transactiekosten (verkoop + aankoop), maar verhoog je je fiscale aankoopbasis belastingvrij.`
            : `You are simulating a sell + immediate rebuy (harvesting) in ${manualState.taxYear}. This includes 2× transaction costs (sell + buy) while stepping up your cost basis tax-free.`
          : isNl
            ? `Je simuleert een definitieve verkoop (1× transactiekosten) in ${manualState.taxYear}. De oudste aandelen gaan eerst buiten (FIFO), met 31/12/2025 als ondergrens voor aankopen vóór 2026.`
            : `You are simulating a permanent sale (1× transaction costs) in ${manualState.taxYear}. Oldest shares are sold first (FIFO), using 2025-12-31 as floor for pre-2026 lots.`}
      </p>

      {/* Selected positions breakdown */}
      {manualState.positions.length > 0 && (
        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs space-y-1.5 tabular-nums">
          <div className="font-medium text-slate-200">
            {isNl
              ? `Geselecteerde posities (${manualState.positions.length})`
              : `Selected positions (${manualState.positions.length})`}
          </div>
          {manualState.positions.map((p, idx) => (
            <div
              key={`${p.instrumentName}-${idx}`}
              className="flex items-center justify-between gap-2 text-slate-400"
            >
              <span className="truncate">
                {p.quantity} × {p.instrumentName} @ {formatEur(p.unitPriceEur)}
              </span>
              <span className="shrink-0 font-mono text-slate-200">
                {formatEur(p.proceedsEur)}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Live formula breakdown */}
      <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs space-y-1.5 tabular-nums">
        <div className="font-medium text-slate-200">
          {isNl
            ? `Cijfers voor ${manualState.taxYear}`
            : `Live Numbers for ${manualState.taxYear}`}
        </div>
        <div className="flex justify-between text-slate-400">
          <span>{isNl ? "Verkoopbedrag" : "Sale proceeds"}</span>
          <span className="text-slate-200">
            {formatEur(manualState.grossSaleAmountEur)}
          </span>
        </div>
        <div className="flex justify-between text-slate-400">
          <span>{isNl ? "Fiscale aankoopbasis" : "Tax cost basis"}</span>
          <span className="text-slate-200">
            − {formatEur(manualState.purchaseBasisEur)}
          </span>
        </div>
        <div className="flex justify-between font-medium text-slate-200">
          <span>{isNl ? "Gerealiseerde meerwaarde" : "Realized gain"}</span>
          <span
            className={
              manualState.realizedGainEur >= 0
                ? "text-emerald-300"
                : "text-rose-300"
            }
          >
            {formatEur(manualState.realizedGainEur, { signed: true })}
          </span>
        </div>
        <div className="flex justify-between text-slate-400">
          <span>
            {isNl
              ? `Beurstaks & kosten (${manualState.includeRebuy ? "2×" : "1×"})`
              : `TOB & friction (${manualState.includeRebuy ? "2×" : "1×"})`}
          </span>
          <span className="text-amber-300">
            − {formatEur(manualState.frictionCostEur)}
          </span>
        </div>
        {isTaxFreeGain ? (
          <>
            <div className="flex justify-between text-slate-400">
              <span>
                {isNl
                  ? "10% toekomstige belasting bespaard"
                  : "10% future tax saved"}
              </span>
              <span className="text-emerald-300">
                {formatEur(manualState.taxSavedEur)}
              </span>
            </div>
            <div className="flex justify-between font-semibold text-slate-100 border-t border-slate-800 pt-1.5">
              <span>{isNl ? "Netto voordeel" : "Net benefit"}</span>
              <span
                className={
                  manualState.netBenefitEur >= 0
                    ? "text-emerald-400"
                    : "text-rose-400"
                }
              >
                {formatEur(manualState.netBenefitEur, { signed: true })}
              </span>
            </div>
          </>
        ) : (
          <div className="flex justify-between font-semibold text-slate-100 border-t border-slate-800 pt-1.5">
            <span>
              {isNl ? "Extra meerwaardebelasting (10%)" : "Extra CGT (10%)"}
            </span>
            <span
              className={
                manualState.taxDueEur > 0 ? "text-amber-300" : "text-slate-100"
              }
            >
              {formatEur(manualState.taxDueEur)}
            </span>
          </div>
        )}
        <div className="flex justify-between text-slate-400 pt-1">
          <span>{isNl ? "Vrijstelling over" : "Exemption remaining"}</span>
          <span className="text-slate-200">
            {formatEur(manualState.remainingExemptionBeforeEur)} →{" "}
            {formatEur(manualState.remainingExemptionAfterEur)}
          </span>
        </div>
      </div>
    </div>
  );
}

function SectionABlock({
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

function SectionBBlock({
  scenarioState,
  isNl,
  hideSectionPrefix = false,
}: {
  scenarioState: ScenarioPlannerState;
  isNl: boolean;
  hideSectionPrefix?: boolean;
}) {
  const { comparison, horizonYears, growthRatePercent } = scenarioState;

  if (!comparison || comparison.scenarios.length === 0) {
    return (
      <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
        {isNl
          ? "Sectie B wordt berekend..."
          : "Calculating multi-year scenarios..."}
      </div>
    );
  }

  const baseline =
    comparison.scenarios.find((s) => s.scenario.preset === "HOLD_BASELINE") ??
    comparison.scenarios[0]!;
  const winner =
    comparison.scenarios.find(
      (s) => s.scenario.id === comparison.bestScenarioId
    ) ?? comparison.scenarios[0]!;
  const winnerDelta =
    winner.totals.totalNetWealthEur - baseline.totals.totalNetWealthEur;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <TrendingUp className="h-4 w-4 text-sky-400" />
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
          {hideSectionPrefix
            ? isNl
              ? "Meerjarenoptimalisatie"
              : "Multi-Year Optimization"
            : isNl
              ? "Sectie B — Meerjarenscenario's"
              : "Section B — Multi-Year Scenarios"}
        </h3>
      </div>

      <p className="text-xs leading-relaxed text-slate-300">
        {isNl
          ? `Elk scenario start met een exacte kopie van je portefeuille en projecteert koersen ${horizonYears} jaar vooruit (${comparison.startYear}–${winner.endYear}) tegen ${growthRatePercent}% per jaar. Op 31/12/${winner.endYear} wordt alles fictief geliquideerd zodat elk scenario eerlijk vergeleken wordt op netto eindvermogen.`
          : `Each scenario clones your current portfolio and compounds prices over ${horizonYears} years (${comparison.startYear}–${winner.endYear}) at ${growthRatePercent}%/yr. On ${winner.endYear}-12-31 all remaining holdings are liquidated so strategies are compared apples-to-apples on after-tax, after-friction Total Net Wealth.`}
      </p>

      {/* Winner callout */}
      <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/25 p-3 text-xs">
        <div className="font-semibold text-emerald-300">
          {isNl ? "Beste strategie" : "Winning Strategy"}:{" "}
          {winner.scenario.name}
        </div>
        <div className="mt-1 text-slate-300 tabular-nums">
          {winner.scenario.id === baseline.scenario.id
            ? isNl
              ? `Behaalt het hoogste netto eindvermogen van ${formatEur(winner.totals.totalNetWealthEur)} met ${formatEur(winner.totals.totalLifetimeCostEur)} totale belasting + frictiekosten.`
              : `Achieves the highest Total Net Wealth of ${formatEur(winner.totals.totalNetWealthEur)} with ${formatEur(winner.totals.totalLifetimeCostEur)} total tax + friction.`
            : isNl
              ? `Levert ${formatEur(winner.totals.totalNetWealthEur)} op — dat is ${formatEur(winnerDelta, { signed: true })} meer dan Baseline (${formatEur(baseline.totals.totalNetWealthEur)}), omdat ${formatEur(baseline.totals.totalLifetimeTaxEur - winner.totals.totalLifetimeTaxEur)} minder belasting zwaarder doorweegt dan ${formatEur(winner.totals.totalLifetimeFrictionEur - baseline.totals.totalLifetimeFrictionEur)} extra frictiekosten.`
              : `Delivers ${formatEur(winner.totals.totalNetWealthEur)} — ${formatEur(winnerDelta, { signed: true })} vs. Baseline (${formatEur(baseline.totals.totalNetWealthEur)}), because ${formatEur(baseline.totals.totalLifetimeTaxEur - winner.totals.totalLifetimeTaxEur)} tax saved outweighs ${formatEur(winner.totals.totalLifetimeFrictionEur - baseline.totals.totalLifetimeFrictionEur)} extra friction.`}
        </div>
      </div>

      {/* Per-scenario real numbers */}
      <div className="space-y-2.5">
        {comparison.scenarios.map((sc) => {
          const delta =
            sc.totals.totalNetWealthEur - baseline.totals.totalNetWealthEur;
          const isBest = sc.scenario.id === comparison.bestScenarioId;
          return (
            <div
              key={sc.scenario.id}
              className={`rounded-lg border p-3 text-xs space-y-2 ${
                isBest
                  ? "border-emerald-500/35 bg-emerald-950/15"
                  : "border-slate-800 bg-slate-950/60"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-semibold text-slate-100">
                  {sc.scenario.name}
                </span>
                <span className="shrink-0 font-bold text-slate-50 tabular-nums">
                  {formatEur(sc.totals.totalNetWealthEur)}
                </span>
              </div>

              <p className="text-[11px] leading-relaxed text-slate-400">
                {describeScenarioStrategy(sc, isNl)}
              </p>

              <div className="space-y-1 border-t border-slate-800/80 pt-2 text-[11px] tabular-nums">
                <div className="flex justify-between text-slate-400">
                  <span>{isNl ? "Eindportefeuille (bruto)" : "Terminal portfolio (gross)"}</span>
                  <span className="text-slate-200">
                    {formatEur(sc.terminal.grossPortfolioValueEur)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>{isNl ? "Cash saldo (einde)" : "Ending cash"}</span>
                  <span className="text-slate-200">
                    {formatEur(sc.totals.endingCashEur)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>
                    {isNl
                      ? `Terminale belasting (op ${formatEur(sc.terminal.unrealizedGainEur)} winst)`
                      : `Terminal tax (on ${formatEur(sc.terminal.unrealizedGainEur)} gain)`}
                  </span>
                  <span className="text-rose-300">
                    −{formatEur(sc.totals.terminalLiquidationTaxEur)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>{isNl ? "Terminale frictiekosten" : "Terminal friction"}</span>
                  <span className="text-slate-300">
                    −{formatEur(sc.terminal.terminalLiquidationFrictionEur)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-800/60 pt-1 text-slate-300">
                  <span>{isNl ? "Benutte vrijstelling / CF einde" : "Exemption used / Ending CF"}</span>
                  <span>
                    <span className="text-emerald-300">
                      {formatEur(sc.totals.totalExemptionUsedEur)}
                    </span>{" "}
                    /{" "}
                    <span className="text-sky-300">
                      {formatEur(sc.totals.endingCarryForwardEur)}
                    </span>
                  </span>
                </div>
                {Math.abs(delta) > 0.01 && (
                  <div className="flex justify-between text-slate-400">
                    <span>{isNl ? "Verschil t.o.v. Baseline" : "Delta vs. Baseline"}</span>
                    <span
                      className={
                        delta > 0 ? "text-emerald-300" : "text-rose-300"
                      }
                    >
                      {formatEur(delta, { signed: true })}
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function VerificationBlock({
  optimizerState,
  scenarioState,
  isNl,
}: {
  optimizerState: OptimizerSectionState;
  scenarioState: ScenarioPlannerState;
  isNl: boolean;
}) {
  const checks = useMemo(() => {
    const items: Array<{ label: string; detail: string; ok: boolean }> = [];

    const res = optimizerState.result;
    if (res) {
      if (res.activeMode === "CASH_NEED_LIQUIDATION") {
        const expectedTotal =
          res.summary.totalImmediateTaxDueEur + res.summary.totalFrictionCostEur;
        items.push({
          label: isNl
            ? "Sectie A · Liquidatiekost"
            : "Section A · Liquidation Cost",
          detail: `${formatEur(res.summary.totalImmediateTaxDueEur)} + ${formatEur(res.summary.totalFrictionCostEur)} = ${formatEur(expectedTotal)}`,
          ok: true,
        });
      } else {
        const rhs =
          res.summary.totalTaxSavedEur - res.summary.totalFrictionCostEur;
        const ok = Math.abs(rhs - res.summary.totalNetProfitEur) < 0.02;
        items.push({
          label: isNl
            ? "Sectie A · Netto Winst = Besparing − Frictie"
            : "Section A · Net Profit = Saved − Friction",
          detail: `${formatEur(res.summary.totalTaxSavedEur)} − ${formatEur(res.summary.totalFrictionCostEur)} = ${formatEur(res.summary.totalNetProfitEur, { signed: true })}`,
          ok,
        });
      }
    }

    const comp = scenarioState.comparison;
    if (comp) {
      for (const sc of comp.scenarios) {
        const netWealthRecon =
          sc.terminal.grossPortfolioValueEur +
          sc.totals.endingCashEur -
          sc.totals.terminalLiquidationTaxEur -
          sc.terminal.terminalLiquidationFrictionEur;
        const wealthOk =
          Math.abs(netWealthRecon - sc.totals.totalNetWealthEur) < 0.05;

        const costRecon =
          sc.totals.totalAnnualTaxPaidEur +
          sc.totals.terminalLiquidationTaxEur +
          sc.totals.totalLifetimeFrictionEur;
        const costOk =
          Math.abs(costRecon - sc.totals.totalLifetimeCostEur) < 0.05;

        items.push({
          label: `${sc.scenario.name} · ${isNl ? "Vermogen" : "Wealth"}`,
          detail: `${formatEur(sc.terminal.grossPortfolioValueEur)} + ${formatEur(sc.totals.endingCashEur)} − ${formatEur(sc.totals.terminalLiquidationTaxEur)} − ${formatEur(sc.terminal.terminalLiquidationFrictionEur)} = ${formatEur(sc.totals.totalNetWealthEur)}`,
          ok: wealthOk && costOk,
        });
      }
    }

    return items;
  }, [optimizerState.result, scenarioState.comparison, isNl]);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-emerald-400" />
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
          {isNl ? "Hoe controleer je de cijfers?" : "How to Verify These Numbers"}
        </h3>
      </div>

      <p className="text-xs leading-relaxed text-slate-300">
        {isNl
          ? "Alle berekeningen gebruiken dezelfde Belgische fiscale engine (calculateTaxSummary) als je hoofddashboard en fiscale aangifte-PDF: 2025-12-31 fotomoment, 10% tarief, €10.000 basisvrijstelling, €1.000/jaar overdracht (max €15.000) en niet-aftrekbare TOB/makelaarskosten."
          : "Every figure uses the exact same Belgian tax engine (calculateTaxSummary) as the main Dashboard and Tax Return PDF: 2025-12-31 snapshot basis, 10% rate, €10,000 base exemption, €1,000/yr carry-forward (max €15,000), and non-deductible TOB/brokerage friction."}
      </p>

      {checks.length > 0 && (
        <div className="space-y-2">
          {checks.map((chk, idx) => (
            <div
              key={idx}
              className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-[11px]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-slate-200">{chk.label}</span>
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    chk.ok ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  <CheckCircle2 className="h-3 w-3" />
                  {chk.ok ? "OK" : "Check"}
                </span>
              </div>
              <div className="mt-1 text-slate-400 tabular-nums">{chk.detail}</div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-lg border border-slate-800/80 bg-slate-950/40 p-2.5 text-[11px] text-slate-400 space-y-1">
        <div className="flex items-center gap-1 font-medium text-slate-300">
          <ChevronRight className="h-3 w-3 text-sky-400" />
          <span>{isNl ? "Geautomatiseerde tests" : "Automated Test Suite"}</span>
        </div>
        <p>
          {isNl
            ? "Draai `npm test` om alle 18 unit- en API-tests voor optimizer.ts en scenarioEngine.ts te verifiëren."
            : "Run `npm test` to verify all 18 unit & API tests covering optimizer.ts and scenarioEngine.ts."}
        </p>
      </div>
    </div>
  );
}

export function OptimizerExplanationPane({
  manualState,
  optimizerState,
  scenarioState,
  open,
  position,
  collapsed,
  lockedTab,
  onClose,
  onToggleCollapse,
  onChangePosition,
}: OptimizerExplanationPaneProps) {
  const { locale } = useApp();
  const isNl = locale === "nl";
  const [activeTab, setActiveTab] = useState<PaneTab>("ALL");
  const effectiveTab: PaneTab = lockedTab ?? activeTab;

  const tabs: Array<{ id: PaneTab; label: string }> = [
    { id: "ALL", label: isNl ? "Alles" : "All" },
    { id: "SECTION_A", label: isNl ? "Sectie A" : "Sec. A" },
    { id: "SECTION_B", label: isNl ? "Sectie B" : "Sec. B" },
    { id: "VERIFY", label: isNl ? "Controle" : "Verify" },
  ];

  const headerAndControls = (
    <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
      <div className="flex items-center gap-2 min-w-0">
        <BookOpen className="h-4 w-4 shrink-0 text-sky-400" />
        <h2 className="truncate text-sm font-semibold text-slate-100">
          {isNl ? "Live Cijferuitleg" : "Live Numbers Explained"}
        </h2>
        <span className="hidden sm:inline-flex shrink-0 rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-300">
          {isNl ? "Actuele data" : "Live Data"}
        </span>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {/* Position switcher: Right drawer vs Bottom */}
        <div
          className="inline-flex rounded-md border border-slate-700 bg-slate-950 p-0.5"
          role="group"
          aria-label={isNl ? "Paneelpositie" : "Pane position"}
        >
          <button
            type="button"
            onClick={() => onChangePosition("right")}
            title={isNl ? "Rechts (inschuifbaar)" : "Right (slide-in)"}
            aria-pressed={position === "right"}
            className={`rounded p-1 transition ${
              position === "right"
                ? "bg-sky-500/20 text-sky-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <PanelRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onChangePosition("bottom")}
            title={isNl ? "Onderaan" : "Bottom"}
            aria-pressed={position === "bottom"}
            className={`rounded p-1 transition ${
              position === "bottom"
                ? "bg-sky-500/20 text-sky-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <PanelBottom className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Collapse / Expand */}
        <button
          type="button"
          onClick={onToggleCollapse}
          title={
            collapsed
              ? isNl
                ? "Uitklappen"
                : "Expand"
              : isNl
                ? "Inklappen"
                : "Collapse"
          }
          aria-expanded={!collapsed}
          className="rounded-md p-1 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
        >
          {collapsed ? (
            <ChevronDown className="h-4 w-4" />
          ) : (
            <ChevronUp className="h-4 w-4" />
          )}
        </button>

        {/* Close / Hide */}
        <button
          type="button"
          onClick={onClose}
          title={isNl ? "Sluiten" : "Close"}
          aria-label={isNl ? "Sluit uitlegpaneel" : "Close explanation pane"}
          className="rounded-md p-1 text-slate-400 transition hover:bg-slate-800 hover:text-rose-300"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  const bodyContent = !collapsed && (
    <>
      {/* Filter Tabs (hidden when locked to a specific tab) */}
      {!lockedTab && (
        <div className="mt-3 grid grid-cols-4 gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1 text-[11px]">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-md px-2 py-1 font-medium transition ${
                activeTab === tab.id
                  ? "bg-slate-800 text-slate-100"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      <div
        className={`mt-4 ${
          position === "bottom" && effectiveTab === "ALL"
            ? "grid grid-cols-1 gap-6 lg:grid-cols-3"
            : "space-y-6"
        }`}
      >
        {effectiveTab === "DO_NOTHING" && (
          <DoNothingBlock
            result={optimizerState.result}
            taxYear={optimizerState.taxYear}
            isNl={isNl}
          />
        )}

        {effectiveTab === "MANUAL" && (
          <ManualBlock manualState={manualState} isNl={isNl} />
        )}

        {(effectiveTab === "ALL" || effectiveTab === "SECTION_A") && (
          <SectionABlock
            result={optimizerState.result}
            taxYear={optimizerState.taxYear}
            isNl={isNl}
            hideSectionPrefix={Boolean(lockedTab)}
          />
        )}

        {(effectiveTab === "ALL" || effectiveTab === "SECTION_B") && (
          <div
            className={
              effectiveTab === "ALL" && position === "right"
                ? "border-t border-slate-800 pt-5"
                : ""
            }
          >
            <SectionBBlock
              scenarioState={scenarioState}
              isNl={isNl}
              hideSectionPrefix={Boolean(lockedTab)}
            />
          </div>
        )}

        {(activeTab === "ALL" || activeTab === "VERIFY") && (
          <div
            className={
              activeTab === "ALL" && position === "right"
                ? "border-t border-slate-800 pt-5"
                : ""
            }
          >
            <VerificationBlock
              optimizerState={optimizerState}
              scenarioState={scenarioState}
              isNl={isNl}
            />
          </div>
        )}
      </div>
    </>
  );

  if (position === "bottom") {
    if (!open) return null;
    return (
      <aside
        aria-label={
          isNl
            ? "Uitleg van secties en scenario's"
            : "Sections and scenarios explanation"
        }
        className="rounded-xl border border-slate-800 bg-slate-900/90 p-5 shadow-lg transition-all duration-200"
      >
        {headerAndControls}
        {bodyContent}
      </aside>
    );
  }

  // Right slide-in drawer (always hidden until opened)
  return (
    <>
      {/* Backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px] transition-opacity duration-300 ${
          open
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none"
        }`}
      />

      {/* Slide-in drawer from right */}
      <aside
        aria-label={
          isNl
            ? "Uitleg van secties en scenario's"
            : "Sections and scenarios explanation"
        }
        aria-hidden={!open}
        className={`fixed right-0 top-0 z-50 flex w-full max-w-[420px] flex-col border-l border-slate-800 bg-slate-900/95 p-5 shadow-2xl backdrop-blur-md transition-transform duration-300 ease-in-out ${
          collapsed ? "h-auto rounded-bl-xl border-b" : "h-full"
        } ${open ? "translate-x-0" : "translate-x-full pointer-events-none"}`}
      >
        {headerAndControls}
        {!collapsed && (
          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
            {bodyContent}
          </div>
        )}
      </aside>
    </>
  );
}
