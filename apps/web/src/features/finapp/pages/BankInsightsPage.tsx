"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useEffect, useState } from "react";
import { useApp } from "@/features/finapp/components/AppProvider";
import type { BankingSummary } from "@/features/finapp/components/banking/types";
import { formatEur } from "@product/contracts";

export default function BankInsightsPage() {
  const { hideAmounts } = useApp();
  const [summary, setSummary] = useState<BankingSummary | null>(null);

  useEffect(() => {
    finappFetch("/api/banking/summary", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((d: { summary?: BankingSummary } | null) => {
        if (d?.summary) setSummary(d.summary);
      })
      .catch(() => {});
  }, []);

  const fmt = (val: number) => (hideAmounts ? "••••" : formatEur(val));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Insights</h1>
        <p className="text-xs" style={{ color: "var(--app-text-muted)" }}>
          Monthly savings history across all connected and manual bank accounts
        </p>
      </div>

      <div className="app-card overflow-hidden">
        <div className="border-b px-6 py-4" style={{ borderColor: "var(--app-border)" }}>
          <h2 className="text-base font-semibold">Monthly savings history</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr
                className="border-b text-[11px] uppercase tracking-wider"
                style={{
                  borderColor: "var(--app-border)",
                  color: "var(--app-text-muted)",
                }}
              >
                <th className="px-6 py-3 font-medium">Month</th>
                <th className="px-6 py-3 text-right font-medium">Income</th>
                <th className="px-6 py-3 text-right font-medium">Expenses</th>
                <th className="px-6 py-3 text-right font-medium">Net savings</th>
                <th className="px-6 py-3 text-right font-medium">Savings rate</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--app-border)" }}>
              {(summary?.monthlyInsights ?? []).map((row) => (
                <tr key={row.month} style={{ borderColor: "var(--app-border)" }}>
                  <td className="px-6 py-3.5 font-mono font-medium">{row.month}</td>
                  <td
                    className="px-6 py-3.5 text-right font-mono"
                    style={{ color: "var(--app-accent-text)" }}
                  >
                    +{fmt(row.incomeEur)}
                  </td>
                  <td className="px-6 py-3.5 text-right font-mono">
                    −{fmt(row.expensesEur)}
                  </td>
                  <td
                    className="px-6 py-3.5 text-right font-mono font-semibold"
                    style={
                      row.netSavingsEur >= 0
                        ? { color: "var(--app-accent-text)" }
                        : undefined
                    }
                  >
                    {row.netSavingsEur >= 0
                      ? `+${fmt(row.netSavingsEur)}`
                      : fmt(row.netSavingsEur)}
                  </td>
                  <td className="px-6 py-3.5 text-right font-mono">
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                      style={{ backgroundColor: "var(--app-surface-elevated)" }}
                    >
                      {row.savingsRatePct}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
