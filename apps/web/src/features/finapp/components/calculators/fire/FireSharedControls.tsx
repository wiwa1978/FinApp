"use client";

import React, { useState } from "react";
import { Briefcase, RotateCcw } from "lucide-react";
import { formatEur } from "@product/contracts";
import { finappFetch } from "@/features/finapp/lib/api";
import { useAppOptional } from "@/features/finapp/components/AppProvider";
import type { DashboardViewModel } from "@/features/finapp/lib/serviceTypes";
import {
  DEFAULT_FIRE_BASE_PARAMS,
  type FireBaseParams,
} from "./fireSimulations";

export const INPUT_CLS =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm tabular-nums dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]";

export const CARD_CLS =
  "rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]";

interface FireSharedControlsProps {
  params: FireBaseParams;
  onChange: (next: FireBaseParams) => void;
  isNl: boolean;
}

export function FireSharedControls({
  params,
  onChange,
  isNl,
}: FireSharedControlsProps) {
  const app = useAppOptional();
  const [seeding, setSeeding] = useState(false);
  const [seedMessage, setSeedMessage] = useState<string | null>(null);

  const updateField = <K extends keyof FireBaseParams>(
    key: K,
    value: FireBaseParams[K]
  ) => {
    onChange({ ...params, [key]: value });
  };

  const handleSeedFromPortfolio = async () => {
    setSeeding(true);
    setSeedMessage(null);
    try {
      const year = app?.selectedTaxYear ?? Math.max(2026, new Date().getFullYear());
      const query = new URLSearchParams({ year: String(year) });
      if (app?.activeTaxpayerId) {
        query.set("taxpayerId", app.activeTaxpayerId);
      }
      const res = await finappFetch(`/api/tax-summary?${query.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        viewModel?: DashboardViewModel | null;
      };
      const unrealized = data.viewModel?.unrealized;
      if (!unrealized || unrealized.totalCurrentValueEur <= 0) {
        setSeedMessage(
          isNl
            ? "Geen actieve portefeuillewaarde gevonden."
            : "No active portfolio value found."
        );
        return;
      }
      const value = Math.round(unrealized.totalCurrentValueEur);
      const gain = Math.max(0, Math.round(unrealized.totalUnrealizedGainEur));
      onChange({
        ...params,
        initialCapitalEur: value,
        initialUnrealizedGainEur: Math.min(value, gain),
      });
      setSeedMessage(
        isNl
          ? `Geladen: ${formatEur(value)} (${formatEur(gain)} meerwaarde)`
          : `Loaded: ${formatEur(value)} (${formatEur(gain)} unrealized gain)`
      );
    } catch {
      setSeedMessage(
        isNl
          ? "Kon portefeuille niet laden (log in of importeer transacties)."
          : "Could not load portfolio (sign in or import transactions)."
      );
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className={CARD_CLS}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">
            {isNl ? "Basishypothesen" : "Base Assumptions"}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isNl
              ? "Gedeeld over alle FIRE-simulaties (Belgische TOB & 10% meerwaardebelasting)."
              : "Shared across all FIRE simulations (Belgian TOB & 10% capital gains tax)."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => updateField("useRealTerms", !params.useRealTerms)}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              params.useRealTerms
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:text-slate-300"
            }`}
          >
            {params.useRealTerms
              ? isNl
                ? "Reële € (koopkracht vandaag)"
                : "Real € (today's purchasing power)"
              : isNl
                ? "Nominale €"
                : "Nominal €"}
          </button>

          <button
            type="button"
            onClick={handleSeedFromPortfolio}
            disabled={seeding}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:text-slate-200"
          >
            <Briefcase className="h-3.5 w-3.5 text-emerald-500" />
            <span>
              {seeding
                ? isNl
                  ? "Laden..."
                  : "Loading..."
                : isNl
                  ? "Vul uit mijn portefeuille"
                  : "Seed from my portfolio"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onChange(DEFAULT_FIRE_BASE_PARAMS);
              setSeedMessage(null);
            }}
            title={isNl ? "Standaardwaarden herstellen" : "Reset defaults"}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-500 transition hover:bg-slate-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:text-slate-400"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {seedMessage && (
        <div className="mb-3 rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-700 dark:text-emerald-300">
          {seedMessage}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <NumberField
          label={isNl ? "Startkapitaal (€)" : "Starting capital (€)"}
          value={params.initialCapitalEur}
          step={1000}
          min={0}
          onChange={(v) => updateField("initialCapitalEur", v)}
        />
        <NumberField
          label={isNl ? "Bestaande meerwaarde (€)" : "Existing unrealized gain (€)"}
          value={params.initialUnrealizedGainEur}
          step={500}
          min={0}
          onChange={(v) => updateField("initialUnrealizedGainEur", v)}
        />
        <NumberField
          label={isNl ? "Maandelijkse inleg (€)" : "Monthly contribution (€)"}
          value={params.monthlyContributionEur}
          step={50}
          min={0}
          onChange={(v) => updateField("monthlyContributionEur", v)}
        />
        <NumberField
          label={isNl ? "Jaarlijkse stijging inleg (%)" : "Annual contrib. growth (%)"}
          value={params.contributionGrowthPct}
          step={0.5}
          min={0}
          max={20}
          onChange={(v) => updateField("contributionGrowthPct", v)}
        />
        <NumberField
          label={isNl ? "Verwacht rendement (%)" : "Expected return (%)"}
          value={params.expectedReturnPct}
          step={0.5}
          min={-10}
          max={25}
          onChange={(v) => updateField("expectedReturnPct", v)}
        />
        <NumberField
          label={isNl ? "ETF-kostenratio TER (%)" : "ETF TER (%)"}
          value={params.terPct}
          step={0.05}
          min={0}
          max={5}
          onChange={(v) => updateField("terPct", v)}
        />
        <NumberField
          label={isNl ? "TOB per transactie (%)" : "TOB per trade (%)"}
          value={params.tobPct}
          step={0.01}
          min={0}
          max={5}
          onChange={(v) => updateField("tobPct", v)}
        />
        <NumberField
          label={isNl ? "Inflatie (% / jaar)" : "Inflation (% / yr)"}
          value={params.inflationPct}
          step={0.2}
          min={0}
          max={15}
          onChange={(v) => updateField("inflationPct", v)}
        />
      </div>
    </div>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
}: {
  label: string;
  value: number;
  onChange: (val: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
        {label}
      </label>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => {
          const parsed = Number(e.target.value);
          onChange(Number.isFinite(parsed) ? parsed : 0);
        }}
        className={INPUT_CLS}
      />
    </div>
  );
}

export interface FireShellTab<T extends string> {
  id: T;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export function FireTabShell<T extends string>({
  tabs,
  activeTab,
  onTabChange,
  params,
  onParamsChange,
  isNl,
  ariaLabel,
  children,
}: {
  tabs: ReadonlyArray<FireShellTab<T>>;
  activeTab: T;
  onTabChange: (tab: T) => void;
  params: FireBaseParams;
  onParamsChange: (next: FireBaseParams) => void;
  isNl: boolean;
  ariaLabel: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-6">
      <FireSharedControls
        params={params}
        onChange={onParamsChange}
        isNl={isNl}
      />

      <div
        role="tablist"
        aria-label={ariaLabel}
        className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-[var(--app-border)]"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onTabChange(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                isActive
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-300 dark:hover:bg-[var(--app-surface-alt)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {children}
    </div>
  );
}
