"use client";

import React from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { BrokerType } from "@product/contracts";
import type { AllocationRow } from "@product/core";

export const ALLOCATION_PALETTE = [
  "#5b7bf0",
  "#22c55e",
  "#f59e0b",
  "#ec4899",
  "#8b5cf6",
  "#06b6d4",
  "#ef4444",
  "#14b8a6",
  "#f97316",
  "#64748b",
  "#a855f7",
  "#84cc16",
];

export const CURRENCY_COLORS: Record<string, string> = {
  USD: "#5b7bf0",
  EUR: "#e67e22",
  JPY: "#16a085",
  GBP: "#dc2626",
  CHF: "#3b82f6",
  CAD: "#7c3aed",
  AUD: "#ea580c",
  HKD: "#0d9488",
  Overige: "#94a3b8",
};

export function getCurrencyColor(code: string, idx: number): string {
  return CURRENCY_COLORS[code] ?? ALLOCATION_PALETTE[idx % ALLOCATION_PALETTE.length]!;
}

export function InstrumentAvatar({
  name,
  ticker,
}: {
  name: string;
  ticker?: string | null;
}) {
  const upper = name.toUpperCase();
  const sym = (ticker ?? "").toUpperCase();

  if (upper.includes("ISHARES")) {
    return (
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#00a9e0] text-[9px] font-bold tracking-tight text-white shadow-xs">
        iShares
      </div>
    );
  }
  if (upper.includes("VANECK")) {
    return (
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1d4ed8] text-[9px] font-bold tracking-tight text-white shadow-xs">
        VanEck
      </div>
    );
  }
  if (upper.includes("VANGUARD")) {
    return (
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#b91c1c] text-xs font-bold text-white shadow-xs">
        V
      </div>
    );
  }
  if (upper.includes("AMUNDI")) {
    return (
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0369a1] text-[10px] font-bold text-white shadow-xs">
        AM
      </div>
    );
  }
  if (upper.includes("XTRACKERS") || upper.includes("DB X")) {
    return (
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0f766e] text-xs font-bold text-white shadow-xs">
        X
      </div>
    );
  }

  const initials = (sym.split(".")[0] || name.slice(0, 2)).slice(0, 3);
  return (
    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-[10px] font-bold text-slate-700 dark:bg-[var(--app-surface-elevated)] dark:text-slate-200">
      {initials}
    </div>
  );
}

const COMPANY_BRANDS: Record<
  string,
  { bg: string; text: string; label: string }
> = {
  AAPL: { bg: "bg-zinc-900 border border-zinc-700", text: "text-white", label: "AP" },
  NVDA: { bg: "bg-[#76b900]", text: "text-white", label: "NV" },
  MSFT: { bg: "bg-sky-600", text: "text-white", label: "MS" },
  AMZN: { bg: "bg-zinc-900 border border-amber-500/40", text: "text-amber-400", label: "a" },
  AVGO: { bg: "bg-[#cc092f]", text: "text-white", label: "AV" },
  GOOGL: { bg: "bg-white border border-slate-200", text: "text-blue-600", label: "G" },
  GOOG: { bg: "bg-white border border-slate-200", text: "text-blue-600", label: "G" },
  META: { bg: "bg-white border border-slate-200", text: "text-blue-600", label: "∞" },
  TSLA: { bg: "bg-[#e31937]", text: "text-white", label: "T" },
  LLY: { bg: "bg-[#d52b1e]", text: "text-white", label: "LLY" },
  TSM: { bg: "bg-red-700", text: "text-white", label: "TSM" },
  ASML: { bg: "bg-blue-700", text: "text-white", label: "AS" },
  AMD: { bg: "bg-zinc-900 border border-zinc-700", text: "text-white", label: "AMD" },
};

export function CompanyAvatar({
  name,
  symbol,
}: {
  name: string;
  symbol?: string | null;
}) {
  const sym = (symbol ?? "").toUpperCase();
  const brand = COMPANY_BRANDS[sym];
  if (brand) {
    return (
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold shadow-xs ${brand.bg} ${brand.text}`}
      >
        {brand.label}
      </div>
    );
  }
  const fallback = (sym || name.slice(0, 2)).slice(0, 3).toUpperCase();
  return (
    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-[10px] font-bold text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300">
      {fallback}
    </div>
  );
}

export function BrokerIcon({ broker }: { broker: BrokerType }) {
  if (broker === "DEGIRO") {
    return (
      <span
        title="DEGIRO"
        className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-sky-500/10"
      >
        <svg viewBox="0 0 20 14" className="h-3.5 w-4" aria-label="DEGIRO">
          <rect x="2" y="2" width="16" height="3.5" rx="1" fill="#009fdf" />
          <rect x="2" y="8.5" width="16" height="3.5" rx="1" fill="#009fdf" />
        </svg>
      </span>
    );
  }
  if (broker === "SAXO") {
    return (
      <span
        title="Saxo Bank"
        className="inline-flex rounded-md border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-600 dark:text-indigo-300"
      >
        SAXO
      </span>
    );
  }
  if (broker === "BOLERO") {
    return (
      <span
        title="Bolero"
        className="inline-flex rounded-md border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300"
      >
        BOLERO
      </span>
    );
  }
  if (broker === "FIDELITY") {
    return (
      <span
        title="Fidelity (US)"
        className="inline-flex rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
      >
        FIDELITY
      </span>
    );
  }
  return (
    <span
      title="Manual"
      className="inline-flex rounded-md border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-elevated)] dark:text-slate-300"
    >
      MAN
    </span>
  );
}

export function AllocationDonut({
  rows,
  colors,
  fmtEur,
  size = 180,
}: {
  rows: AllocationRow[];
  colors: string[];
  fmtEur: (n: number) => string;
  size?: number;
}) {
  const positiveRows = rows.filter((r) => r.weightPct > 0);
  const data =
    positiveRows.length > 0
      ? positiveRows
      : [{ name: "—", valueEur: 0, weightPct: 100 }];

  return (
    <div style={{ width: size, height: size }} className="mx-auto shrink-0">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="weightPct"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius={Math.round(size * 0.27)}
            outerRadius={Math.round(size * 0.46)}
            paddingAngle={positiveRows.length > 1 ? 1.5 : 0}
            stroke="none"
            isAnimationActive={false}
          >
            {data.map((entry, idx) => (
              <Cell
                key={entry.name}
                fill={
                  positiveRows.length > 0
                    ? colors[idx % colors.length]
                    : "#334155"
                }
              />
            ))}
          </Pie>
          {positiveRows.length > 0 && (
            <Tooltip
              formatter={(value, _name, item) => {
                const payload = item?.payload as AllocationRow | undefined;
                const pctStr = `${Number(value ?? 0).toFixed(2)}%`;
                return payload
                  ? [`${fmtEur(payload.valueEur)} (${pctStr})`, payload.name]
                  : [pctStr, ""];
              }}
              contentStyle={{
                backgroundColor: "#0f172a",
                borderColor: "#1e293b",
                borderRadius: "0.75rem",
                fontSize: "12px",
                color: "#f8fafc",
              }}
              itemStyle={{ color: "#f8fafc" }}
            />
          )}
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
