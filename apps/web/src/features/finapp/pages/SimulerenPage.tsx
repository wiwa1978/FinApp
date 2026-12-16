"use client";

import React, { useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  PanelBottom,
  PanelRightClose,
  PanelRightOpen,
  ShieldCheck,
} from "lucide-react";
import { formatEur } from "@product/contracts";
import type { OptimizerResult } from "@product/core";
import { useApp } from "@/features/finapp/components/AppProvider";
import {
  SaleSimulatorBody,
  type ManualSimulationState,
  type SimulatorSeedItem,
} from "@/features/finapp/components/simulator/SaleSimulatorModal";
import {
  OptimizerSection,
  type OptimizerSectionState,
} from "@/features/finapp/components/optimizer/OptimizerSection";
import {
  ScenarioPlannerSection,
  type ScenarioPlannerState,
} from "@/features/finapp/components/optimizer/ScenarioPlannerSection";
import {
  OptimizerExplanationPane,
  type ExplanationPanePosition,
} from "@/features/finapp/components/optimizer/OptimizerExplanationPane";

type SimulationTab = "SALE" | "TAX" | "CASH" | "DO_NOTHING" | "B";

function DoNothingComparison({
  taxYear,
  result,
  isNl,
  onGoToTaxOptimizer,
  onGoToMultiYear,
}: {
  taxYear: number;
  result: OptimizerResult | null;
  isNl: boolean;
  onGoToTaxOptimizer: () => void;
  onGoToMultiYear: () => void;
}) {
  if (!result) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-400">
        ...
      </div>
    );
  }

  const s = result.summary;
  const remainingUnused = s.remainingExemptionBeforeEur;
  const carriedForwardNextYear = Math.min(1000, remainingUnused);
  const lostExemption = Math.max(0, remainingUnused - carriedForwardNextYear);

  return (
    <div className="space-y-5">
      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Left Section: What stays unchanged */}
        <div className="space-y-3 lg:col-span-7">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                {isNl ? `Niets doen in ${taxYear}` : `Do nothing in ${taxYear}`}
              </span>
              <span className="rounded-md border border-slate-700 bg-slate-800/70 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                Hold
              </span>
            </div>

            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {isNl
                ? `Je verkoopt geen posities in ${taxYear}. Je betaalt nu €0,00 beurstaks en €0,00 meerwaardebelasting, maar je fiscale aankoopbasis blijft op het oude niveau staan.`
                : `You sell nothing in ${taxYear}. You pay €0.00 in stock tax and €0.00 in capital gains tax today, but your tax cost basis stays un-stepped-up.`}
            </p>

            <div className="mt-4 space-y-2 border-t border-slate-200 pt-4 text-xs dark:border-[var(--app-border)]">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">
                  {isNl ? "Huidige resterende vrijstelling" : "Current remaining exemption"}
                </span>
                <span className="font-mono text-slate-900 dark:text-slate-100">
                  {formatEur(remainingUnused)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">
                  {isNl
                    ? `Overdraagbaar naar ${taxYear + 1} (max €1.000/jaar)`
                    : `Carried forward to ${taxYear + 1} (max €1,000/yr)`}
                </span>
                <span className="font-mono text-emerald-500 dark:text-emerald-400">
                  {formatEur(carriedForwardNextYear)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">
                  {isNl ? "Onbenutte vrijstelling die vervalt" : "Unused exemption expiring"}
                </span>
                <span className="font-mono font-semibold text-amber-500 dark:text-amber-300">
                  {formatEur(lostExemption)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Section: Comparison Ledger vs Harvesting */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] lg:col-span-5">
          <div className="space-y-4">
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {isNl
                  ? "Gemiste belastingbesparing"
                  : "Forgone tax savings"}
              </span>
              <span className="text-2xl font-bold tracking-tight text-amber-500 dark:text-amber-300">
                {formatEur(s.totalTaxSavedEur)}
              </span>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">
                  {isNl ? "Beurstaks & kosten nu" : "TOB & friction today"}
                </span>
                <span className="font-mono text-slate-900 dark:text-slate-200">
                  {formatEur(0)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">
                  {isNl ? "Meerwaardebelasting nu" : "Capital gains tax today"}
                </span>
                <span className="font-mono text-slate-900 dark:text-slate-200">
                  {formatEur(0)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {isNl
                    ? "Verschil t.o.v. fiscaal oogsten"
                    : "Difference vs. tax harvesting"}
                </span>
                <span
                  className={`font-mono font-semibold ${
                    s.totalNetProfitEur > 0
                      ? "text-rose-500 dark:text-rose-400"
                      : "text-emerald-500 dark:text-emerald-400"
                  }`}
                >
                  {formatEur(-s.totalNetProfitEur, { signed: true })}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={onGoToTaxOptimizer}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/25 dark:text-emerald-300"
              >
                <span>
                  {isNl
                    ? "Bekijk oogstplan (Automatische fiscale optimalisatie)"
                    : "View harvest plan (Automatic tax optimization)"}
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onGoToMultiYear}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
              >
                <span>
                  {isNl
                    ? "Vergelijk over 3–10 jaar (Meerjarenoptimalisatie)"
                    : "Compare over 3–10 years (Multi-year)"}
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Full-width Recommendation */}
      <div className="rounded-lg border border-amber-500/25 bg-amber-950/20 px-4 py-3 text-xs leading-relaxed text-amber-200">
        {s.totalNetProfitEur > 0 ? (
          isNl ? (
            <>
              <strong className="font-semibold text-amber-300">
                Conclusie:
              </strong>{" "}
              Niets doen spaart vandaag{" "}
              <span className="font-mono font-semibold text-white">
                {formatEur(s.totalFrictionCostEur)}
              </span>{" "}
              aan beurstaks en kosten uit, maar laat tot{" "}
              <span className="font-mono font-semibold text-white">
                {formatEur(s.totalTaxSavedEur)}
              </span>{" "}
              aan toekomstige belastingbesparing liggen (netto gemist voordeel:{" "}
              <span className="font-mono font-semibold text-white">
                {formatEur(s.totalNetProfitEur)}
              </span>
              ).
            </>
          ) : (
            <>
              <strong className="font-semibold text-amber-300">
                Summary:
              </strong>{" "}
              Doing nothing saves{" "}
              <span className="font-mono font-semibold text-white">
                {formatEur(s.totalFrictionCostEur)}
              </span>{" "}
              in friction today, but leaves up to{" "}
              <span className="font-mono font-semibold text-white">
                {formatEur(s.totalTaxSavedEur)}
              </span>{" "}
              in future tax savings on the table (net forgone benefit:{" "}
              <span className="font-mono font-semibold text-white">
                {formatEur(s.totalNetProfitEur)}
              </span>
              ).
            </>
          )
        ) : isNl ? (
          <>
            <strong className="font-semibold text-emerald-300">
              Conclusie:
            </strong>{" "}
            Voor {taxYear} levert niets doen het beste resultaat op — oogsten
            zou meer aan transactiekosten kosten dan het aan belasting bespaart.
          </>
        ) : (
          <>
            <strong className="font-semibold text-emerald-300">
              Summary:
            </strong>{" "}
            For {taxYear}, doing nothing is optimal — harvesting would cost more
            in transaction fees than it saves in tax.
          </>
        )}
      </div>
    </div>
  );
}

export default function SimulerenPage() {
  const { messages, locale, activeTaxpayer } = useApp();
  const isNl = locale === "nl";

  const [activeTab, setActiveTab] = useState<SimulationTab>("DO_NOTHING");
  const [seedNonce, setSeedNonce] = useState(1);
  const [externalSeed, setExternalSeed] = useState<{
    nonce: number;
    items: SimulatorSeedItem[];
  } | null>(null);

  const [paneOpen, setPaneOpen] = useState(false);
  const [panePosition, setPanePosition] =
    useState<ExplanationPanePosition>("right");
  const [paneCollapsed, setPaneCollapsed] = useState(false);

  const [manualState, setManualState] = useState<ManualSimulationState | null>(
    null
  );

  const [taxOptimizerState, setTaxOptimizerState] =
    useState<OptimizerSectionState>({
      mode: "TAX_OPTIMIZATION",
      taxYear: 2026,
      targetCashInput: "10000",
      loading: false,
      result: null,
    });
  const [cashOptimizerState, setCashOptimizerState] =
    useState<OptimizerSectionState>({
      mode: "CASH_NEED",
      taxYear: 2026,
      targetCashInput: "10000",
      loading: false,
      result: null,
    });
  const [scenarioState, setScenarioState] = useState<ScenarioPlannerState>({
    horizonYears: 5,
    growthRatePercent: "7",
    loading: false,
    comparison: null,
  });

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get("tab");
    if (
      param === "SALE" ||
      param === "TAX" ||
      param === "CASH" ||
      param === "DO_NOTHING" ||
      param === "B"
    ) {
      setActiveTab(param);
    } else if (param === "A") {
      setActiveTab("TAX");
    }
  }, []);

  const handleSimulateActions = (items: SimulatorSeedItem[]) => {
    const nextNonce = seedNonce + 1;
    setSeedNonce(nextNonce);
    setExternalSeed({ nonce: nextNonce, items });
    setActiveTab("SALE");
  };

  return (
    <div className="space-y-6">
      {/* Back link & Header */}
      <div className="space-y-3">
        <Link
          href="/extensions/belastingen"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{isNl ? "Terug naar Belastingen" : "Back to Taxes"}</span>
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500 ring-1 ring-emerald-500/30">
              <Calculator className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
                {messages.simulator.title}
                {activeTaxpayer ? (
                  <span className="ml-2 text-sm font-normal text-slate-400">
                    · {activeTaxpayer.name}
                  </span>
                ) : null}
              </h1>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {activeTab === "SALE"
                  ? isNl
                    ? "Zelf posities en aantallen kiezen om de directe impact van een verkoop te berekenen. Er wordt niets opgeslagen."
                    : "Pick positions and quantities yourself to preview the immediate tax impact of a sale. Nothing is saved."
                  : activeTab === "TAX"
                    ? isNl
                      ? "Automatisch advies: welke posities je best verkoopt en meteen terugkoopt om je jaarlijkse €10.000 vrijstelling te benutten."
                      : "Automated advice: which positions to sell and immediately rebuy to lock in your annual €10,000 exemption."
                    : activeTab === "CASH"
                      ? isNl
                        ? "Automatisch advies: welk bedrag (€X) je met zo weinig mogelijk belasting en beurstaks uit je portefeuille kan opnemen."
                        : "Automated advice: raise a target cash amount (€X) with the lowest possible tax and transaction cost."
                      : activeTab === "DO_NOTHING"
                        ? isNl
                          ? "Wat gebeurt er als je dit jaar niets verkoopt en al je posities aanhoudt? Vergelijk met fiscaal oogsten."
                          : "What happens if you sell nothing this year and hold all positions? Compare against tax-gain harvesting."
                        : isNl
                          ? "Vergelijk verschillende verkoop- en oogststrategieën over meerdere belastingjaren (3–10 jaar)."
                          : "Compare different selling and harvesting strategies across multiple tax years (3–10 years)."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-500 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-400">
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              <span>{messages.simulator.nonDestructiveNote}</span>
            </div>

            <div
              className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
              role="group"
              aria-label={isNl ? "Paneelpositie" : "Explanation pane position"}
            >
              <button
                type="button"
                onClick={() => {
                  setPanePosition("right");
                  setPaneOpen(true);
                  setPaneCollapsed(false);
                }}
                title={isNl ? "Open rechts (inschuifbaar)" : "Open on right"}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                  paneOpen && panePosition === "right"
                    ? "bg-sky-500/20 text-sky-400"
                    : "text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100"
                }`}
              >
                <PanelRightOpen className="h-3.5 w-3.5" />
                <span>{isNl ? "Rechts" : "Right"}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPanePosition("bottom");
                  setPaneOpen(true);
                  setPaneCollapsed(false);
                }}
                title={isNl ? "Open onderaan" : "Open at bottom"}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                  paneOpen && panePosition === "bottom"
                    ? "bg-sky-500/20 text-sky-400"
                    : "text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100"
                }`}
              >
                <PanelBottom className="h-3.5 w-3.5" />
                <span>{isNl ? "Onderaan" : "Bottom"}</span>
              </button>
            </div>

            {paneOpen && (
              <button
                type="button"
                onClick={() => setPaneOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-[var(--app-surface-elevated)]"
              >
                <PanelRightClose className="h-4 w-4 text-slate-400" />
                <span>{isNl ? "Verberg uitleg" : "Hide"}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Five Tabs */}
      <div className="flex flex-wrap gap-6 border-b border-slate-200 dark:border-[var(--app-border)]">
        <button
          type="button"
          onClick={() => setActiveTab("DO_NOTHING")}
          className={`-mb-px border-b-2 pb-2.5 text-sm font-medium transition ${
            activeTab === "DO_NOTHING"
              ? "border-slate-400 text-slate-900 dark:text-slate-50"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          {isNl ? "Niets doen (Hold)" : "Do nothing (Hold)"}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("TAX")}
          className={`-mb-px border-b-2 pb-2.5 text-sm font-medium transition ${
            activeTab === "TAX"
              ? "border-emerald-500 text-slate-900 dark:text-slate-50"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          {isNl
            ? "Automatische fiscale optimalisatie"
            : "Automatic tax optimization"}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("CASH")}
          className={`-mb-px border-b-2 pb-2.5 text-sm font-medium transition ${
            activeTab === "CASH"
              ? "border-sky-500 text-slate-900 dark:text-slate-50"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          {isNl
            ? "Automatische cash optimalisatie"
            : "Automatic cash optimization"}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("SALE")}
          className={`-mb-px border-b-2 pb-2.5 text-sm font-medium transition ${
            activeTab === "SALE"
              ? "border-blue-500 text-slate-900 dark:text-slate-50"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          {isNl ? "Handmatige optimalisatie" : "Manual optimization"}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("B")}
          className={`-mb-px border-b-2 pb-2.5 text-sm font-medium transition ${
            activeTab === "B"
              ? "border-emerald-500 text-slate-900 dark:text-slate-50"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          {isNl ? "Meerjarenoptimalisatie" : "Multi-year optimization"}
        </button>
      </div>

      {/* Keep all four tabs mounted so switching tabs preserves simulations */}
      <div className={activeTab === "SALE" ? "block" : "hidden"}>
        <SaleSimulatorBody
          active={true}
          externalSeed={externalSeed}
          onStateChange={setManualState}
        />
      </div>

      <div className={activeTab === "TAX" ? "block" : "hidden"}>
        <OptimizerSection
          variant="compact"
          fixedMode="TAX_OPTIMIZATION"
          onStateChange={setTaxOptimizerState}
          onSimulateActions={handleSimulateActions}
        />
      </div>

      <div className={activeTab === "CASH" ? "block" : "hidden"}>
        <OptimizerSection
          variant="compact"
          fixedMode="CASH_NEED"
          onStateChange={setCashOptimizerState}
          onSimulateActions={handleSimulateActions}
        />
      </div>

      <div className={activeTab === "DO_NOTHING" ? "block" : "hidden"}>
        <DoNothingComparison
          taxYear={taxOptimizerState.taxYear}
          result={taxOptimizerState.result}
          isNl={isNl}
          onGoToTaxOptimizer={() => setActiveTab("TAX")}
          onGoToMultiYear={() => setActiveTab("B")}
        />
      </div>

      <div className={activeTab === "B" ? "block" : "hidden"}>
        <ScenarioPlannerSection onStateChange={setScenarioState} />
      </div>

      {/* Explanation Pane: slides in from right OR docks at bottom, collapsible */}
      <OptimizerExplanationPane
        manualState={manualState}
        optimizerState={
          activeTab === "CASH" ? cashOptimizerState : taxOptimizerState
        }
        scenarioState={scenarioState}
        open={paneOpen}
        position={panePosition}
        collapsed={paneCollapsed}
        lockedTab={
          activeTab === "DO_NOTHING"
            ? "DO_NOTHING"
            : activeTab === "SALE"
              ? "MANUAL"
              : activeTab === "B"
                ? "SECTION_B"
                : "SECTION_A"
        }
        onClose={() => setPaneOpen(false)}
        onToggleCollapse={() => setPaneCollapsed((prev) => !prev)}
        onChangePosition={(pos) => {
          setPanePosition(pos);
          setPaneCollapsed(false);
        }}
      />
    </div>
  );
}
