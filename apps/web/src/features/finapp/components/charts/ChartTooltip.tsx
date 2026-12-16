"use client";

import React from "react";
import {
  formatChartTooltipDateWithWeekday,
  formatEur,
} from "@product/contracts";
import type { ChartDisplayMode } from "@/features/finapp/lib/serviceTypes";

interface TooltipPayloadItem {
  name?: string | number;
  dataKey?: string | number;
  value?: number | string | null;
  color?: string;
  payload?: Record<string, unknown>;
}

interface PortfolioChartTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string | number;
  mode: ChartDisplayMode;
  locale: "nl" | "en";
  hideAmounts: boolean;
  investedLabel: string;
  profitLossLabel: string;
  returnLabel: string;
}

export function PortfolioChartTooltip({
  active,
  payload,
  label,
  mode,
  locale,
  hideAmounts,
  investedLabel,
  profitLossLabel,
  returnLabel,
}: PortfolioChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const row = payload[0]?.payload as
    | { date?: string; value?: number; baseline?: number }
    | undefined;
  const dateStr = String(row?.date ?? label ?? "");
  const valueEntry = payload.find((p) => p.dataKey === "value") ?? payload[0];
  const val = Number(row?.value ?? valueEntry?.value ?? 0);
  const baseline =
    row?.baseline !== undefined ? Number(row.baseline) : undefined;
  const diff = baseline !== undefined ? val - baseline : 0;

  return (
    <div className="min-w-[195px] rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 shadow-xl backdrop-blur-md dark:border-[var(--app-border)] dark:bg-[var(--app-surface-elevated)]/95">
      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
        {formatChartTooltipDateWithWeekday(dateStr, locale)}
      </div>

      {mode === "VALUE" && (
        <>
          <div className="mt-1 flex items-baseline gap-1.5 text-sm font-semibold text-blue-600 dark:text-[var(--app-accent-text)]">
            <span>Portfolio :</span>
            <span className="tabular-nums">
              {hideAmounts ? "€ ••••" : formatEur(val)}
            </span>
          </div>
          {baseline !== undefined && (
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span>
                {investedLabel} :{" "}
                <span className="tabular-nums text-slate-700 dark:text-slate-300">
                  {hideAmounts ? "€ ••••" : formatEur(baseline)}
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={`font-semibold tabular-nums ${
                  diff >= -0.005
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {hideAmounts ? "€ ••••" : formatEur(diff, { signed: true })}
              </span>
            </div>
          )}
        </>
      )}

      {mode === "PROFIT_LOSS" && (
        <div
          className={`mt-1 flex items-baseline gap-1.5 text-sm font-semibold ${
            val >= -0.005
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-rose-600 dark:text-rose-400"
          }`}
        >
          <span>{profitLossLabel} :</span>
          <span className="tabular-nums">
            {hideAmounts ? "€ ••••" : formatEur(val, { signed: true })}
          </span>
        </div>
      )}

      {mode === "RETURN_PCT" && (
        <div
          className={`mt-1 flex items-baseline gap-1.5 text-sm font-semibold ${
            val >= -0.005
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-rose-600 dark:text-rose-400"
          }`}
        >
          <span>{returnLabel} :</span>
          <span className="tabular-nums">
            {val >= 0 ? "+" : ""}
            {val.toFixed(2)}%
          </span>
        </div>
      )}
    </div>
  );
}

interface SeriesChartTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string | number;
  formatLabel?: (label: string) => string;
  formatValue: (value: number, item: TooltipPayloadItem) => string;
}

export function SeriesChartTooltip({
  active,
  payload,
  label,
  formatLabel,
  formatValue,
}: SeriesChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const labelText = formatLabel
    ? formatLabel(String(label ?? ""))
    : String(label ?? "");

  return (
    <div className="min-w-[165px] rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 shadow-xl backdrop-blur-md dark:border-[var(--app-border)] dark:bg-[var(--app-surface-elevated)]/95">
      {labelText && (
        <div className="mb-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {labelText}
        </div>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const val = Number(entry.value ?? 0);
          return (
            <div
              key={String(entry.dataKey ?? entry.name ?? idx)}
              className="flex items-center justify-between gap-3 text-xs"
            >
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: entry.color ?? "#60a5fa" }}
                />
                <span>{String(entry.name ?? "")}</span>
              </span>
              <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
                {formatValue(val, entry)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
