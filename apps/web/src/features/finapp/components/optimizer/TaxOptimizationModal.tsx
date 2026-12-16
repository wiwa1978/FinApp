"use client";

import React, { useEffect, useState } from "react";
import { Calculator, ShieldCheck, X } from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import {
  SaleSimulatorBody,
  type SimulatorSeedItem,
} from "@/features/finapp/components/simulator/SaleSimulatorModal";
import { OptimizerSection } from "@/features/finapp/components/optimizer/OptimizerSection";
import { ScenarioPlannerSection } from "@/features/finapp/components/optimizer/ScenarioPlannerSection";

type SimulationTab = "SALE" | "A" | "B";

interface TaxOptimizationModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: SimulationTab;
}

export function TaxOptimizationModal({
  open,
  onClose,
  initialTab = "SALE",
}: TaxOptimizationModalProps) {
  const { messages, locale, activeTaxpayer } = useApp();
  const isNl = locale === "nl";
  const [activeTab, setActiveTab] = useState<SimulationTab>(initialTab);
  const [seedNonce, setSeedNonce] = useState(1);
  const [externalSeed, setExternalSeed] = useState<{
    nonce: number;
    items: SimulatorSeedItem[];
  } | null>(null);

  const handleSimulateActions = (items: SimulatorSeedItem[]) => {
    const nextNonce = seedNonce + 1;
    setSeedNonce(nextNonce);
    setExternalSeed({ nonce: nextNonce, items });
    setActiveTab("SALE");
  };

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={messages.simulator.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-2xl dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]">
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-500 ring-1 ring-emerald-500/30">
              <Calculator className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                {messages.simulator.title}
                {activeTaxpayer ? (
                  <span className="ml-2 text-xs font-normal text-slate-400">
                    · {activeTaxpayer.name}
                  </span>
                ) : null}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeTab === "SALE"
                  ? isNl
                    ? "Zelf posities en aantallen kiezen om de directe impact van een verkoop te berekenen. Er wordt niets opgeslagen."
                    : "Pick positions and quantities yourself to preview the immediate tax impact of a sale. Nothing is saved."
                  : activeTab === "A"
                    ? isNl
                      ? "Automatisch advies: welke posities je best verkoopt en meteen terugkoopt om je jaarlijkse €10.000 vrijstelling te benutten."
                      : "Automated advice: which positions to sell and immediately rebuy to lock in your annual €10,000 exemption."
                    : isNl
                      ? "Vergelijk verschillende verkoop- en oogststrategieën over meerdere belastingjaren (3–10 jaar)."
                      : "Compare different selling and harvesting strategies across multiple tax years (3–10 years)."}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isNl ? "Sluiten" : "Close"}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[var(--app-surface-elevated)] dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Three Tabs: Manual | Automatic | Multi-year optimization */}
        <div className="flex flex-wrap gap-6 border-b border-slate-200 bg-white px-6 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
          <button
            type="button"
            onClick={() => setActiveTab("SALE")}
            className={`-mb-px border-b-2 py-3 text-xs font-semibold transition ${
              activeTab === "SALE"
                ? "border-blue-500 text-slate-900 dark:text-slate-50"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            {isNl ? "Handmatige optimalisatie" : "Manual optimization"}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("A")}
            className={`-mb-px border-b-2 py-3 text-xs font-semibold transition ${
              activeTab === "A"
                ? "border-emerald-500 text-slate-900 dark:text-slate-50"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            {isNl ? "Automatische optimalisatie" : "Automatic optimization"}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("B")}
            className={`-mb-px border-b-2 py-3 text-xs font-semibold transition ${
              activeTab === "B"
                ? "border-emerald-500 text-slate-900 dark:text-slate-50"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            {isNl ? "Meerjarenoptimalisatie" : "Multi-year optimization"}
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === "SALE" ? (
            <SaleSimulatorBody active={open} externalSeed={externalSeed} />
          ) : activeTab === "A" ? (
            <OptimizerSection
              variant="compact"
              onSimulateActions={handleSimulateActions}
            />
          ) : (
            <ScenarioPlannerSection />
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-6 py-3.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
            <span>{messages.simulator.nonDestructiveNote}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-elevated)] dark:text-slate-100 dark:hover:bg-slate-700"
          >
            {isNl ? "Sluiten" : "Close"}
          </button>
        </div>
      </div>
    </div>
  );
}
