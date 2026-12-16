"use client";

import { useState } from "react";
import {
  PanelBottom,
  PanelRightClose,
  PanelRightOpen,
} from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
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

export default function OptimizerPage() {
  const { locale, messages, activeTaxpayer } = useApp();
  const isNl = locale === "nl";

  const [paneOpen, setPaneOpen] = useState(false);
  const [panePosition, setPanePosition] =
    useState<ExplanationPanePosition>("right");
  const [paneCollapsed, setPaneCollapsed] = useState(false);

  const [optimizerState, setOptimizerState] = useState<OptimizerSectionState>({
    mode: "TAX_OPTIMIZATION",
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
            {messages.optimizer.heading}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {messages.optimizer.subheading}
            {activeTaxpayer ? ` · ${activeTaxpayer.name}` : ""}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="inline-flex rounded-lg border border-slate-700 bg-slate-900 p-0.5"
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
                  ? "bg-sky-500/20 text-sky-300"
                  : "text-slate-300 hover:text-slate-100"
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
                  ? "bg-sky-500/20 text-sky-300"
                  : "text-slate-300 hover:text-slate-100"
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
            >
              <PanelRightClose className="h-4 w-4 text-slate-400" />
              <span>{isNl ? "Verberg uitleg" : "Hide"}</span>
            </button>
          )}
        </div>
      </div>

      <div className="space-y-6">
        {/* Section A — Automated Tax Optimizer ("What should I sell?") */}
        <OptimizerSection onStateChange={setOptimizerState} />

        {/* Section B — Multi-Year Scenario Planner */}
        <ScenarioPlannerSection onStateChange={setScenarioState} />
      </div>

      {/* Explanation Pane: slides in from right OR docks at bottom, collapsible */}
      <OptimizerExplanationPane
        optimizerState={optimizerState}
        scenarioState={scenarioState}
        open={paneOpen}
        position={panePosition}
        collapsed={paneCollapsed}
        onClose={() => setPaneOpen(false)}
        onToggleCollapse={() => setPaneCollapsed((prev) => !prev)}
        onChangePosition={(pos) => {
          setPanePosition(pos);
          setPaneCollapsed(false);
        }}
      />

      <p className="text-xs text-slate-500">
        {messages.disclaimer.notTaxAdvice}
      </p>
    </div>
  );
}
