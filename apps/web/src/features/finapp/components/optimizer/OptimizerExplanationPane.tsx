"use client";

import React, { useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  PanelBottom,
  PanelRight,
  X,
} from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import type { ManualSimulationState } from "@/features/finapp/components/simulator/SaleSimulatorModal";
import type { OptimizerSectionState } from "./OptimizerSection";
import type { ScenarioPlannerState } from "./ScenarioPlannerSection";
import { DoNothingBlock } from "./explanation/DoNothingBlock";
import { ManualBlock } from "./explanation/ManualBlock";
import { SectionABlock } from "./explanation/SectionABlock";
import { SectionBBlock } from "./explanation/SectionBBlock";
import { VerificationBlock } from "./explanation/VerificationBlock";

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
    <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
      <div className="flex items-center gap-2 min-w-0">
        <BookOpen className="h-4 w-4 shrink-0 text-primary" />
        <h2 className="truncate text-sm font-semibold text-foreground">
          {isNl ? "Live Cijferuitleg" : "Live Numbers Explained"}
        </h2>
        <span className="hidden sm:inline-flex shrink-0 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
          {isNl ? "Actuele data" : "Live Data"}
        </span>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {/* Position switcher: Right drawer vs Bottom */}
        <div
          className="inline-flex rounded-md border border-border bg-muted p-0.5"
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
                ? "bg-primary/20 text-primary"
                : "text-muted-foreground hover:text-foreground"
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
        className="rounded-xl border border-border bg-card/95 p-5 text-card-foreground shadow-lg transition-all duration-200"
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
        className={`fixed inset-0 z-40 bg-background/60 backdrop-blur-[1px] transition-opacity duration-300 ${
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
        className={`fixed right-0 top-0 z-50 flex w-full max-w-[420px] flex-col border-l border-border bg-card/95 p-5 text-card-foreground shadow-2xl backdrop-blur-md transition-transform duration-300 ease-in-out ${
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
