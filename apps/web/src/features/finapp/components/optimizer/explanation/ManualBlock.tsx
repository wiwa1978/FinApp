"use client";

import React from "react";
import { Sparkles } from "lucide-react";
import { formatEur } from "@product/contracts";
import type { ManualSimulationState } from "@/features/finapp/components/simulator/SaleSimulatorModal";

export function ManualBlock({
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
