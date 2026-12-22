"use client";

import React, { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatEur } from "@product/contracts";
import { CARD_CLS, INPUT_CLS, NumberField } from "./FireSharedControls";
import {
  simulateAccumulation,
  simulateBelgianWrappers,
  simulateCoastFire,
  simulateDecumulation,
  simulateMonteCarlo,
  type FireBaseParams,
  type WithdrawalMode,
} from "./fireSimulations";

function formatCompactEur(v: number): string {
  if (Math.abs(v) >= 1_000_000) return `€${(v / 1_000_000).toFixed(1)}M`;
  if (Math.abs(v) >= 1_000) return `€${Math.round(v / 1_000)}k`;
  return `€${Math.round(v)}`;
}

function ChartTooltipBox({
  active,
  payload,
  label,
  labelPrefix,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string | number;
  labelPrefix: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white/95 p-2.5 text-xs shadow-lg backdrop-blur dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
      <div className="mb-1 font-semibold text-slate-700 dark:text-slate-200">
        {labelPrefix} {label}
      </div>
      <div className="space-y-1 tabular-nums">
        {payload.map((entry) => (
          <div key={entry.name} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color ?? "#10b981" }}
              />
              {entry.name}
            </span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {formatEur(Number(entry.value ?? 0))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function KpiStat({
  label,
  value,
  tone = "default",
  sub,
}: {
  label: string;
  value: string;
  tone?: "default" | "emerald" | "amber" | "rose";
  sub?: string;
}) {
  const toneCls =
    tone === "emerald"
      ? "text-emerald-600 dark:text-emerald-400"
      : tone === "amber"
        ? "text-amber-600 dark:text-amber-400"
        : tone === "rose"
          ? "text-rose-600 dark:text-rose-400"
          : "text-slate-900 dark:text-white";

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
      <div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
      <div className={`mt-1 text-lg font-bold tabular-nums ${toneCls}`}>{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-slate-400">{sub}</div>}
    </div>
  );
}

// ============================================================================
// Tab 1: Accumulation & Tax-Gain Harvesting
// ============================================================================

export function AccumulationTab({
  base,
  isNl,
}: {
  base: FireBaseParams;
  isNl: boolean;
}) {
  const [horizonYears, setHorizonYears] = useState(20);
  const [enableCarryForward, setEnableCarryForward] = useState(true);

  const result = useMemo(
    () => simulateAccumulation(base, horizonYears, enableCarryForward),
    [base, horizonYears, enableCarryForward]
  );

  return (
    <div className="space-y-5">
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid w-full max-w-md gap-3 sm:grid-cols-2">
            <NumberField
              label={isNl ? "Looptijd (jaar)" : "Horizon (years)"}
              value={horizonYears}
              min={1}
              max={50}
              onChange={setHorizonYears}
            />
            <div className="flex items-end">
              <button
                type="button"
                onClick={() => setEnableCarryForward((v) => !v)}
                className={`w-full rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  enableCarryForward
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    : "border-slate-200 bg-white text-slate-600 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:text-slate-300"
                }`}
              >
                {isNl
                  ? `€1.000 overdracht: ${enableCarryForward ? "AAN" : "UIT"}`
                  : `€1,000 carry-forward: ${enableCarryForward ? "ON" : "OFF"}`}
              </button>
            </div>
          </div>
          <p className="max-w-md text-xs text-slate-500 dark:text-slate-400">
            {isNl
              ? "Vergelijkt Buy & Hold (10% eindbelasting) met jaarlijks benutten van de €10k vrijstelling (inclusief aan- en verkoop-TOB)."
              : "Compares Buy & Hold (10% exit CGT) against annual €10k tax-gain harvesting (including buy + sell TOB friction)."}
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiStat
          label={isNl ? "Netto met Harvesting" : "Net with Harvesting"}
          value={formatEur(result.harvestNet)}
          tone="emerald"
          sub={
            isNl
              ? `Resterende CGT: ${formatEur(result.harvestExitCgt)}`
              : `Remaining CGT: ${formatEur(result.harvestExitCgt)}`
          }
        />
        <KpiStat
          label={isNl ? "Netto Buy & Hold" : "Net Buy & Hold"}
          value={formatEur(result.buyHoldNet)}
          sub={
            isNl
              ? `Eind-CGT: ${formatEur(result.buyHoldExitCgt)}`
              : `Exit CGT: ${formatEur(result.buyHoldExitCgt)}`
          }
        />
        <KpiStat
          label={isNl ? "Belastingvoordeel Harvesting" : "Harvesting Advantage"}
          value={`${result.harvestAdvantageEur >= 0 ? "+" : ""}${formatEur(
            result.harvestAdvantageEur
          )}`}
          tone={result.harvestAdvantageEur >= 0 ? "emerald" : "rose"}
          sub={
            result.breakEvenYear !== null
              ? isNl
                ? `Break-even in jaar ${result.breakEvenYear}`
                : `Break-even in year ${result.breakEvenYear}`
              : isNl
                ? "TOB weegt zwaarder dan CGT-besparing"
                : "TOB drag exceeds CGT savings"
          }
        />
        <KpiStat
          label={isNl ? "Extra TOB door Harvesting" : "Extra TOB from Harvesting"}
          value={formatEur(result.harvestTobPaid - result.buyHoldTobPaid)}
          tone="amber"
          sub={
            isNl
              ? `Totale inleg: ${formatEur(result.finalContributed)}`
              : `Contributed: ${formatEur(result.finalContributed)}`
          }
        />
      </div>

      <div className={CARD_CLS}>
        <h4 className="mb-3 text-sm font-semibold">
          {isNl
            ? "Netto vermogen: Tax-Gain Harvesting vs. Buy & Hold"
            : "After-Tax Net Wealth: Tax-Gain Harvesting vs. Buy & Hold"}
        </h4>
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={result.rows} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
              <XAxis dataKey="year" tick={{ fontSize: 11 }} />
              <YAxis tickFormatter={formatCompactEur} tick={{ fontSize: 11 }} width={64} />
              <Tooltip
                content={
                  <ChartTooltipBox labelPrefix={isNl ? "Jaar" : "Year"} />
                }
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Area
                type="monotone"
                dataKey="harvestNet"
                name={isNl ? "Netto (Harvesting)" : "Net (Harvesting)"}
                stroke="#10b981"
                fill="#10b981"
                fillOpacity={0.18}
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="buyHoldNet"
                name={isNl ? "Netto (Buy & Hold)" : "Net (Buy & Hold)"}
                stroke="#6366f1"
                fill="#6366f1"
                fillOpacity={0.12}
                strokeWidth={2}
              />
              <Line
                type="monotone"
                dataKey="contributed"
                name={isNl ? "Eigen inleg" : "Contributed"}
                stroke="#94a3b8"
                strokeDasharray="4 4"
                dot={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// Tab 2: Full Decumulation Phase (After-Tax SWR)
// ============================================================================

export function DecumulationTab({
  base,
  isNl,
}: {
  base: FireBaseParams;
  isNl: boolean;
}) {
  const [accumulationYears, setAccumulationYears] = useState(15);
  const [retirementYears, setRetirementYears] = useState(30);
  const [withdrawalMode, setWithdrawalMode] = useState<WithdrawalMode>("fixed_net");
  const [targetMonthlyNetEur, setTargetMonthlyNetEur] = useState(2500);
  const [swrPct, setSwrPct] = useState(4);
  const [monthlyPensionEur, setMonthlyPensionEur] = useState(1400);
  const [pensionStartYear, setPensionStartYear] = useState(25);

  const result = useMemo(
    () =>
      simulateDecumulation(base, {
        accumulationYears,
        retirementYears,
        withdrawalMode,
        targetMonthlyNetEur,
        swrPct,
        monthlyPensionEur,
        pensionStartYear,
      }),
    [
      base,
      accumulationYears,
      retirementYears,
      withdrawalMode,
      targetMonthlyNetEur,
      swrPct,
      monthlyPensionEur,
      pensionStartYear,
    ]
  );

  return (
    <div className="space-y-5">
      <div className={CARD_CLS}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <NumberField
            label={isNl ? "Opbouwfase (jaar)" : "Accumulation (years)"}
            value={accumulationYears}
            min={1}
            max={45}
            onChange={setAccumulationYears}
          />
          <NumberField
            label={isNl ? "Opnamefase (jaar)" : "Retirement (years)"}
            value={retirementYears}
            min={1}
            max={50}
            onChange={setRetirementYears}
          />
          <div>
            <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
              {isNl ? "Opnamestrategie" : "Withdrawal strategy"}
            </label>
            <select
              value={withdrawalMode}
              onChange={(e) => setWithdrawalMode(e.target.value as WithdrawalMode)}
              className={INPUT_CLS}
            >
              <option value="fixed_net">
                {isNl ? "Vast netto maandbudget" : "Fixed net monthly spend"}
              </option>
              <option value="swr_pct">
                {isNl ? "Percentage SWR (bijv. 4%)" : "Percentage SWR (e.g. 4%)"}
              </option>
            </select>
          </div>
          {withdrawalMode === "fixed_net" ? (
            <NumberField
              label={isNl ? "Gewenst netto / maand (€)" : "Target net / month (€)"}
              value={targetMonthlyNetEur}
              min={0}
              step={100}
              onChange={setTargetMonthlyNetEur}
            />
          ) : (
            <NumberField
              label={isNl ? "SWR-percentage (%)" : "SWR rate (%)"}
              value={swrPct}
              min={0.5}
              max={12}
              step={0.25}
              onChange={setSwrPct}
            />
          )}
          <NumberField
            label={isNl ? "Wettelijk pensioen (€/mnd)" : "State pension (€/mo)"}
            value={monthlyPensionEur}
            min={0}
            step={100}
            onChange={setMonthlyPensionEur}
          />
          <NumberField
            label={isNl ? "Pensioen start in jaar" : "Pension starts in year"}
            value={pensionStartYear}
            min={1}
            max={60}
            onChange={setPensionStartYear}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiStat
          label={isNl ? "Vermogen op FIRE-datum" : "Portfolio at FIRE date"}
          value={formatEur(result.fireDateBalance)}
          tone="emerald"
        />
        <KpiStat
          label={isNl ? "1e jaar netto / maand" : "Year 1 net / month"}
          value={formatEur(result.firstRetirementNetMonthly)}
        />
        <KpiStat
          label={isNl ? "Eindvermogen" : "Ending portfolio"}
          value={formatEur(result.endingBalance)}
          tone={result.depletionYear === null ? "emerald" : "rose"}
          sub={
            result.depletionYear !== null
              ? isNl
                ? `Uitgeput in jaar ${result.depletionYear}`
                : `Depleted in year ${result.depletionYear}`
              : isNl
                ? "Blijft solvabel over volledige horizon"
                : "Remains solvent across full horizon"
          }
        />
        <KpiStat
          label={isNl ? "Totaal betaalde CGT" : "Total CGT paid"}
          value={formatEur(result.totalCgtPaid)}
          tone="rose"
          sub={
            isNl
              ? `TOB betaald: ${formatEur(result.totalTobPaid)}`
              : `TOB paid: ${formatEur(result.totalTobPaid)}`
          }
        />
      </div>

      <div className={CARD_CLS}>
        <h4 className="mb-3 text-sm font-semibold">
          {isNl
            ? "Vermogensverloop (opbouw & opname) en jaarlijkse CGT"
            : "Portfolio Trajectory (Accumulation & Drawdown) & Annual CGT"}
        </h4>
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={result.rows} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
              <XAxis dataKey="year" tick={{ fontSize: 11 }} />
              <YAxis tickFormatter={formatCompactEur} tick={{ fontSize: 11 }} width={64} />
              <Tooltip
                content={
                  <ChartTooltipBox labelPrefix={isNl ? "Jaar" : "Year"} />
                }
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <ReferenceLine
                x={accumulationYears}
                stroke="#f59e0b"
                strokeDasharray="4 4"
                label={{ value: "FIRE", position: "top", fill: "#f59e0b", fontSize: 11 }}
              />
              <Area
                type="monotone"
                dataKey="portfolioBalance"
                name={isNl ? "Portefeuillewaarde" : "Portfolio balance"}
                stroke="#10b981"
                fill="#10b981"
                fillOpacity={0.18}
                strokeWidth={2}
              />
              <Line
                type="monotone"
                dataKey="cumulativeCgtPaid"
                name={isNl ? "Cumulatieve CGT" : "Cumulative CGT paid"}
                stroke="#f43f5e"
                dot={false}
                strokeWidth={1.8}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// Tab 3: Coast FIRE, Barista FIRE & Target Date Solver
// ============================================================================

export function CoastFireTab({
  base,
  isNl,
}: {
  base: FireBaseParams;
  isNl: boolean;
}) {
  const [currentAge, setCurrentAge] = useState(32);
  const [targetRetirementAge, setTargetRetirementAge] = useState(60);
  const [targetMonthlyNetEur, setTargetMonthlyNetEur] = useState(2500);
  const [swrPct, setSwrPct] = useState(4);
  const [baristaMonthlyContributionEur, setBaristaMonthlyContributionEur] = useState(200);

  const result = useMemo(
    () =>
      simulateCoastFire(base, {
        currentAge,
        targetRetirementAge,
        targetMonthlyNetEur,
        swrPct,
        baristaMonthlyContributionEur,
      }),
    [
      base,
      currentAge,
      targetRetirementAge,
      targetMonthlyNetEur,
      swrPct,
      baristaMonthlyContributionEur,
    ]
  );

  return (
    <div className="space-y-5">
      <div className={CARD_CLS}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <NumberField
            label={isNl ? "Huidige leeftijd" : "Current age"}
            value={currentAge}
            min={18}
            max={80}
            onChange={setCurrentAge}
          />
          <NumberField
            label={isNl ? "Doel-pensioenleeftijd" : "Target retirement age"}
            value={targetRetirementAge}
            min={currentAge + 1}
            max={90}
            onChange={setTargetRetirementAge}
          />
          <NumberField
            label={isNl ? "Doel netto / maand (€)" : "Target net / month (€)"}
            value={targetMonthlyNetEur}
            min={500}
            step={100}
            onChange={setTargetMonthlyNetEur}
          />
          <NumberField
            label={isNl ? "SWR (%)" : "SWR (%)"}
            value={swrPct}
            min={1}
            max={10}
            step={0.25}
            onChange={setSwrPct}
          />
          <NumberField
            label={isNl ? "Barista inleg (€/mnd)" : "Barista contrib (€/mo)"}
            value={baristaMonthlyContributionEur}
            min={0}
            step={50}
            onChange={setBaristaMonthlyContributionEur}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiStat
          label={isNl ? "FIRE-doelbedrag" : "Target FIRE capital"}
          value={formatEur(result.targetCapitalEur)}
        />
        <KpiStat
          label={isNl ? "Coast FIRE leeftijd" : "Coast FIRE age"}
          value={
            result.coastFireAge !== null
              ? `${result.coastFireAge} ${isNl ? "jaar" : "yrs"}`
              : isNl
                ? "Niet bereikt"
                : "Not reached"
          }
          tone={result.coastFireAge !== null ? "emerald" : "amber"}
          sub={
            isNl
              ? "Vanaf hier €0/mnd inleg nodig"
              : "Stop contributing from this age"
          }
        />
        <KpiStat
          label={isNl ? "Barista FIRE leeftijd" : "Barista FIRE age"}
          value={
            result.baristaFireAge !== null
              ? `${result.baristaFireAge} ${isNl ? "jaar" : "yrs"}`
              : isNl
                ? "Niet bereikt"
                : "Not reached"
          }
          tone={result.baristaFireAge !== null ? "emerald" : "amber"}
        />
        <KpiStat
          label={isNl ? "Volledige FIRE leeftijd" : "Full FIRE age"}
          value={
            result.fullFireAge !== null
              ? `${result.fullFireAge} ${isNl ? "jaar" : "yrs"}`
              : isNl
                ? `Na ${targetRetirementAge}`
                : `After ${targetRetirementAge}`
          }
          tone={result.fullFireAge !== null ? "emerald" : "default"}
        />
      </div>

      <div className={CARD_CLS}>
        <h4 className="mb-3 text-sm font-semibold">
          {isNl
            ? "Pad naar FIRE: Volledig vs. Coast vs. Barista"
            : "Path to FIRE: Full vs. Coast vs. Barista"}
        </h4>
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={result.rows} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
              <XAxis dataKey="age" tick={{ fontSize: 11 }} />
              <YAxis tickFormatter={formatCompactEur} tick={{ fontSize: 11 }} width={64} />
              <Tooltip
                content={
                  <ChartTooltipBox labelPrefix={isNl ? "Leeftijd" : "Age"} />
                }
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line
                type="monotone"
                dataKey="fullFireNet"
                name={isNl ? "Volledige inleg (netto)" : "Full contribution (net)"}
                stroke="#10b981"
                strokeWidth={2.2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="coastFireNet"
                name="Coast FIRE (€0/mnd)"
                stroke="#0ea5e9"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="baristaFireNet"
                name="Barista FIRE"
                stroke="#f59e0b"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="targetCapital"
                name={isNl ? "FIRE-doel" : "FIRE target"}
                stroke="#f43f5e"
                strokeDasharray="5 5"
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// Tab 4: Belgian Wrapper & Strategy Comparison
// ============================================================================

export function BelgianWrappersTab({
  base,
  isNl,
}: {
  base: FireBaseParams;
  isNl: boolean;
}) {
  const [horizonYears, setHorizonYears] = useState(20);
  const [dividendYieldPct, setDividendYieldPct] = useState(3);
  const [dividendExemptionEur, setDividendExemptionEur] = useState(800);

  const result = useMemo(
    () =>
      simulateBelgianWrappers(base, {
        horizonYears,
        dividendYieldPct,
        dividendExemptionEur,
      }),
    [base, horizonYears, dividendYieldPct, dividendExemptionEur]
  );

  const strategyLabel = (id: string) => {
    switch (id) {
      case "harvest_012":
        return isNl
          ? "Kapitaliserende ETF (0,12% TOB + Harvesting)"
          : "Accumulating ETF (0.12% TOB + Harvesting)";
      case "acc_012":
        return isNl
          ? "Kapitaliserende ETF (0,12% TOB, Buy & Hold)"
          : "Accumulating ETF (0.12% TOB, Buy & Hold)";
      case "acc_132":
        return isNl
          ? "Belgische ETF (1,32% TOB, Buy & Hold)"
          : "Belgian-reg. ETF (1.32% TOB, Buy & Hold)";
      default:
        return isNl
          ? "Uitkerende ETF / Dividendaandelen (30% RV)"
          : "Distributing ETF / Dividend Stocks (30% WHT)";
    }
  };

  return (
    <div className="space-y-5">
      <div className={CARD_CLS}>
        <div className="grid gap-3 sm:grid-cols-3">
          <NumberField
            label={isNl ? "Looptijd (jaar)" : "Horizon (years)"}
            value={horizonYears}
            min={1}
            max={50}
            onChange={setHorizonYears}
          />
          <NumberField
            label={isNl ? "Dividendrendement uitkerend (%)" : "Distributing dividend yield (%)"}
            value={dividendYieldPct}
            min={0}
            max={12}
            step={0.25}
            onChange={setDividendYieldPct}
          />
          <NumberField
            label={isNl ? "Dividendvrijstelling (€/jaar)" : "Dividend exemption (€/yr)"}
            value={dividendExemptionEur}
            min={0}
            step={100}
            onChange={setDividendExemptionEur}
          />
        </div>
      </div>

      <div className={CARD_CLS}>
        <h4 className="mb-3 text-sm font-semibold">
          {isNl
            ? "Netto eindvermogen per Belgisch beleggingsvehikel"
            : "After-Tax Net Wealth by Belgian Wrapper"}
        </h4>
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={result.rows} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
              <XAxis dataKey="year" tick={{ fontSize: 11 }} />
              <YAxis tickFormatter={formatCompactEur} tick={{ fontSize: 11 }} width={64} />
              <Tooltip
                content={
                  <ChartTooltipBox labelPrefix={isNl ? "Jaar" : "Year"} />
                }
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line
                type="monotone"
                dataKey="harvestLowTobNet"
                name={isNl ? "Acc. 0,12% + Harvesting" : "Acc. 0.12% + Harvesting"}
                stroke="#10b981"
                strokeWidth={2.2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="accLowTobNet"
                name={isNl ? "Acc. 0,12% TOB" : "Acc. 0.12% TOB"}
                stroke="#6366f1"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="accHighTobNet"
                name={isNl ? "Acc. 1,32% TOB" : "Acc. 1.32% TOB"}
                stroke="#f59e0b"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="distNet"
                name={isNl ? "Uitkerend (30% RV)" : "Distributing (30% RV)"}
                stroke="#f43f5e"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className={CARD_CLS}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-[var(--app-border)] dark:text-slate-400">
                <th className="py-2 pr-4 font-medium">{isNl ? "Strategie" : "Strategy"}</th>
                <th className="py-2 pr-4 font-medium">{isNl ? "Bruto eind" : "Gross end"}</th>
                <th className="py-2 pr-4 font-medium">TOB</th>
                <th className="py-2 pr-4 font-medium">{isNl ? "Roerende voorh." : "Dividend tax"}</th>
                <th className="py-2 pr-4 font-medium">{isNl ? "Eind-CGT" : "Exit CGT"}</th>
                <th className="py-2 font-medium">{isNl ? "Netto eind" : "Net end"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[var(--app-border)]">
              {result.breakdown.map((row) => (
                <tr key={row.id}>
                  <td className="py-2.5 pr-4 font-medium">{strategyLabel(row.id)}</td>
                  <td className="py-2.5 pr-4">{formatEur(row.grossEnd)}</td>
                  <td className="py-2.5 pr-4 text-amber-500">− {formatEur(row.tobPaid)}</td>
                  <td className="py-2.5 pr-4 text-rose-500">− {formatEur(row.dividendTaxPaid)}</td>
                  <td className="py-2.5 pr-4 text-rose-500">− {formatEur(row.exitCgt)}</td>
                  <td className="py-2.5 font-bold text-emerald-500">{formatEur(row.netEnd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// Tab 5: Monte Carlo & Sequence-of-Returns Risk
// ============================================================================

export function MonteCarloTab({
  base,
  isNl,
}: {
  base: FireBaseParams;
  isNl: boolean;
}) {
  const [accumulationYears, setAccumulationYears] = useState(15);
  const [retirementYears, setRetirementYears] = useState(30);
  const [volatilityPct, setVolatilityPct] = useState(15);
  const [targetMonthlyNetEur, setTargetMonthlyNetEur] = useState(2500);
  const [seed, setSeed] = useState(42);

  const result = useMemo(
    () =>
      simulateMonteCarlo(base, {
        accumulationYears,
        retirementYears,
        volatilityPct,
        targetMonthlyNetEur,
        simulations: 400,
        seed,
      }),
    [base, accumulationYears, retirementYears, volatilityPct, targetMonthlyNetEur, seed]
  );

  return (
    <div className="space-y-5">
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <NumberField
              label={isNl ? "Opbouwfase (jaar)" : "Accumulation (years)"}
              value={accumulationYears}
              min={1}
              max={40}
              onChange={setAccumulationYears}
            />
            <NumberField
              label={isNl ? "Opnamefase (jaar)" : "Retirement (years)"}
              value={retirementYears}
              min={1}
              max={45}
              onChange={setRetirementYears}
            />
            <NumberField
              label={isNl ? "Volatiliteit (% std dev)" : "Volatility (% std dev)"}
              value={volatilityPct}
              min={1}
              max={40}
              step={1}
              onChange={setVolatilityPct}
            />
            <NumberField
              label={isNl ? "Netto opname (€/mnd)" : "Net withdrawal (€/mo)"}
              value={targetMonthlyNetEur}
              min={0}
              step={100}
              onChange={setTargetMonthlyNetEur}
            />
          </div>
          <button
            type="button"
            onClick={() => setSeed((s) => s + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:text-slate-200"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{isNl ? "Nieuwe simulatie (400 paden)" : "Re-roll (400 paths)"}</span>
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiStat
          label={isNl ? "Slaagkans (niet op nul)" : "Success rate (solvent)"}
          value={`${result.successRatePct.toFixed(1)}%`}
          tone={
            result.successRatePct >= 90
              ? "emerald"
              : result.successRatePct >= 75
                ? "amber"
                : "rose"
          }
          sub={isNl ? "400 Monte Carlo-paden" : "400 Monte Carlo paths"}
        />
        <KpiStat
          label={isNl ? "Mediaan eindvermogen (P50)" : "Median ending (P50)"}
          value={formatEur(result.medianEndingBalance)}
          tone="emerald"
        />
        <KpiStat
          label={isNl ? "Pechscenario (P10)" : "Downside (P10)"}
          value={formatEur(result.p10EndingBalance)}
          tone={result.p10EndingBalance > 0 ? "amber" : "rose"}
        />
        <KpiStat
          label={isNl ? "Gunstig scenario (P90)" : "Upside (P90)"}
          value={formatEur(result.p90EndingBalance)}
        />
      </div>

      <div className={CARD_CLS}>
        <h4 className="mb-3 text-sm font-semibold">
          {isNl
            ? "Monte Carlo waaiergrafiek (P10 / P50 / P90)"
            : "Monte Carlo Fan Chart (P10 / P50 / P90)"}
        </h4>
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={result.rows} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
              <XAxis dataKey="year" tick={{ fontSize: 11 }} />
              <YAxis tickFormatter={formatCompactEur} tick={{ fontSize: 11 }} width={64} />
              <Tooltip
                content={
                  <ChartTooltipBox labelPrefix={isNl ? "Jaar" : "Year"} />
                }
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <ReferenceLine
                x={accumulationYears}
                stroke="#f59e0b"
                strokeDasharray="4 4"
                label={{ value: "FIRE", position: "top", fill: "#f59e0b", fontSize: 11 }}
              />
              <Area
                type="monotone"
                dataKey="p90"
                name={isNl ? "P90 (Gunstig)" : "P90 (Optimistic)"}
                stroke="#38bdf8"
                fill="#38bdf8"
                fillOpacity={0.12}
                strokeWidth={1.5}
              />
              <Area
                type="monotone"
                dataKey="p50"
                name={isNl ? "P50 (Mediaan)" : "P50 (Median)"}
                stroke="#10b981"
                fill="#10b981"
                fillOpacity={0.2}
                strokeWidth={2.2}
              />
              <Area
                type="monotone"
                dataKey="p10"
                name={isNl ? "P10 (Pech)" : "P10 (Downside)"}
                stroke="#f43f5e"
                fill="#f43f5e"
                fillOpacity={0.1}
                strokeWidth={1.8}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
