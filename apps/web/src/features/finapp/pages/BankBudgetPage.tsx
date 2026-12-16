"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Edit2, Check, X } from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import {
  formatMonthTitle,
  shiftMonthStr,
  type BankingSummary,
} from "@/features/finapp/components/banking/types";
import { formatEur } from "@product/contracts";

function getCurrentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export default function BankBudgetPage() {
  const { hideAmounts, locale } = useApp();
  const [month, setMonth] = useState(getCurrentMonth);
  const [summary, setSummary] = useState<BankingSummary | null>(null);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [budgetInput, setBudgetInput] = useState("");

  const load = useCallback(async () => {
    const res = await finappFetch(`/api/banking/summary?month=${encodeURIComponent(month)}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as { summary: BankingSummary };
      setSummary(data.summary);
    }
  }, [month]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveBudget(categoryId: string) {
    const val = Number(budgetInput);
    const res = await finappFetch(`/api/banking/categories/${encodeURIComponent(categoryId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        monthlyBudgetEur: Number.isFinite(val) && val >= 0 ? val : null,
      }),
    });
    if (res.ok) {
      setEditingCatId(null);
      await load();
    }
  }

  const fmt = (val: number) => (hideAmounts ? "••••" : formatEur(val));
  const expenseCats = (summary?.byCategory ?? []).filter((c) => c.kind === "EXPENSE");
  const totalBudget = summary?.totalBudgetEur ?? 0;
  const totalSpent = summary?.totalBudgetSpentEur ?? 0;
  const totalPct = totalBudget > 0 ? Math.min(100, Math.round((totalSpent / totalBudget) * 100)) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight">Budget</h1>
          <div
            className="inline-flex items-center gap-2 rounded-full border px-2 py-1 text-xs font-medium"
            style={{ backgroundColor: "var(--app-surface)", borderColor: "var(--app-border)" }}
          >
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonthStr(m, -1))}
              className="rounded-full p-1 hover:opacity-75"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-28 text-center capitalize">
              {formatMonthTitle(month, locale)}
            </span>
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonthStr(m, 1))}
              className="rounded-full p-1 hover:opacity-75"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Overall Monthly Budget Header Card */}
      <div className="app-card-hero p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <div className="text-xs font-medium" style={{ color: "var(--app-text-muted)" }}>
              Monthly budget usage
            </div>
            <div className="mt-1 font-mono text-2xl font-bold">
              {fmt(totalSpent)}{" "}
              <span className="text-base font-normal" style={{ color: "var(--app-text-muted)" }}>
                / {fmt(totalBudget)}
              </span>
            </div>
          </div>
          <span
            className="rounded-full px-3 py-1 font-mono text-xs font-semibold"
            style={{
              backgroundColor: "var(--app-accent-soft)",
              color: "var(--app-accent-text)",
            }}
          >
            {totalPct}% used
          </span>
        </div>
        <div
          className="mt-4 h-2 w-full overflow-hidden rounded-full"
          style={{ backgroundColor: "var(--app-surface-elevated)" }}
        >
          <div
            className="h-full rounded-full transition-all"
            style={{ width: `${totalPct}%`, backgroundColor: "var(--app-accent)" }}
          />
        </div>
      </div>

      {/* Category Budget Rows */}
      <div className="app-card divide-y" style={{ borderColor: "var(--app-border)" }}>
        {expenseCats.map((cat) => {
          const limit = cat.monthlyBudgetEur ?? 0;
          const pct = limit > 0 ? Math.min(100, Math.round((cat.amountEur / limit) * 100)) : 0;
          const over = limit > 0 && cat.amountEur > limit;
          const isEditing = editingCatId === cat.categoryId;

          return (
            <div
              key={cat.categoryId}
              className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
              style={{ borderColor: "var(--app-border)" }}
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: cat.color }}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium">{cat.name}</span>
                    <span className="font-mono text-xs">
                      <span className={over ? "font-semibold text-rose-400" : "font-semibold"}>
                        {fmt(cat.amountEur)}
                      </span>{" "}
                      <span style={{ color: "var(--app-text-muted)" }}>
                        / {limit > 0 ? fmt(limit) : "No limit"}
                      </span>
                    </span>
                  </div>
                  <div
                    className="mt-2 h-1.5 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: "var(--app-surface-elevated)" }}
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: over ? "#f43f5e" : cat.color,
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 sm:pl-4">
                {isEditing ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="0"
                      step="10"
                      value={budgetInput}
                      onChange={(e) => setBudgetInput(e.target.value)}
                      className="w-24 rounded-lg border px-2 py-1 text-xs focus:outline-none"
                      style={{
                        backgroundColor: "var(--app-surface-alt)",
                        borderColor: "var(--app-border)",
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => void saveBudget(cat.categoryId)}
                      className="rounded-lg p-1 text-emerald-400 hover:opacity-80"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingCatId(null)}
                      className="rounded-lg p-1 opacity-60 hover:opacity-100"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCatId(cat.categoryId);
                      setBudgetInput(String(cat.monthlyBudgetEur ?? 0));
                    }}
                    className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium opacity-80 hover:opacity-100"
                    style={{ borderColor: "var(--app-border)" }}
                  >
                    <Edit2 className="h-3 w-3" />
                    <span>Edit limit</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
