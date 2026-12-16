"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useCallback, useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { ArrowRight, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApp } from "@/features/finapp/components/AppProvider";
import { AddBankTransactionModal } from "@/features/finapp/components/banking/BankModals";
import {
  formatMonthTitle,
  shiftMonthStr,
  type BankAccountItem,
  type BankCategoryItem,
  type BankingSummary,
} from "@/features/finapp/components/banking/types";
import { formatEur } from "@product/contracts";

function getCurrentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export default function BankSpendingPage() {
  const { hideAmounts, locale } = useApp();
  const [month, setMonth] = useState(getCurrentMonth);
  const [summary, setSummary] = useState<BankingSummary | null>(null);
  const [accounts, setAccounts] = useState<BankAccountItem[]>([]);
  const [categories, setCategories] = useState<BankCategoryItem[]>([]);
  const [catTab, setCatTab] = useState<"EXPENSE" | "INCOME" | "TRANSFER">("EXPENSE");
  const [txModalOpen, setTxModalOpen] = useState(false);

  const load = useCallback(async () => {
    const res = await finappFetch(`/api/banking/summary?month=${encodeURIComponent(month)}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as {
        summary: BankingSummary;
        accounts: BankAccountItem[];
        categories: BankCategoryItem[];
      };
      setSummary(data.summary);
      setAccounts(data.accounts);
      setCategories(data.categories);
    }
  }, [month]);

  useEffect(() => {
    void load();
  }, [load]);

  const fmt = (val: number) => (hideAmounts ? "••••" : formatEur(val));
  const filteredCats = (summary?.byCategory ?? []).filter((c) => c.kind === catTab);

  return (
    <div className="space-y-6">
      {/* Header + Month Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight">Spending</h1>
          <div
            className="inline-flex items-center gap-2 rounded-full border px-2 py-1 text-xs font-medium"
            style={{
              backgroundColor: "var(--app-surface)",
              borderColor: "var(--app-border)",
            }}
          >
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonthStr(m, -1))}
              className="rounded-full p-1 hover:opacity-75"
              aria-label="Previous month"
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
              aria-label="Next month"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setTxModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-full bg-neutral-900 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 dark:bg-white dark:text-[#111211]"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add transaction</span>
        </button>
      </div>

      {/* Two-Column Finapp Dashboard Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column (7 cols) */}
        <div className="space-y-6 lg:col-span-7">
          {/* Month by month hero chart */}
          <div className="app-card-hero p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold">Month by month</h2>
                <p className="text-xs" style={{ color: "var(--app-text-muted)" }}>
                  Income and expenses · avg {fmt(summary?.averageExpensesEur ?? 0)}
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px]" style={{ color: "var(--app-text-muted)" }}>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full border" style={{ borderColor: "var(--app-accent)" }} />
                  Income
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: "var(--app-accent)" }} />
                  Expenses
                </span>
              </div>
            </div>

            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary?.monthByMonth ?? []} barGap={4}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--app-border)" />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "var(--app-text-muted)", fontSize: 11 }}
                  />
                  <YAxis hide />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--app-surface)",
                      borderColor: "var(--app-border)",
                      borderRadius: "0.75rem",
                      color: "var(--app-text)",
                      fontSize: "12px",
                    }}
                  />
                  {(summary?.averageExpensesEur ?? 0) > 0 && (
                    <ReferenceLine
                      y={summary!.averageExpensesEur}
                      stroke="var(--app-text-muted)"
                      strokeDasharray="4 4"
                    />
                  )}
                  <Bar
                    dataKey="incomeEur"
                    name="Income"
                    fill="transparent"
                    stroke="var(--app-text-muted)"
                    strokeWidth={1}
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="expensesEur"
                    name="Expenses"
                    fill="var(--app-accent)"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* By category table */}
          <div className="app-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
              <div>
                <h2 className="text-base font-semibold">By category</h2>
                <p className="text-xs" style={{ color: "var(--app-text-muted)" }}>
                  {filteredCats.length} categories · compared with previous month
                </p>
              </div>
              <div
                className="inline-flex rounded-full border p-0.5 text-xs"
                style={{
                  backgroundColor: "var(--app-surface-alt)",
                  borderColor: "var(--app-border)",
                }}
              >
                {(
                  [
                    { id: "EXPENSE", label: "Expenses" },
                    { id: "INCOME", label: "Income" },
                    { id: "TRANSFER", label: "Transfers" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCatTab(tab.id)}
                    className="rounded-full px-3 py-1 font-medium transition"
                    style={
                      catTab === tab.id
                        ? { backgroundColor: "var(--app-surface-elevated)", color: "var(--app-text)" }
                        : { color: "var(--app-text-muted)" }
                    }
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {filteredCats.map((cat) => (
                <div
                  key={cat.categoryId}
                  className="grid grid-cols-12 items-center gap-3 text-xs"
                >
                  <div className="col-span-5 flex items-center gap-2.5 truncate">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="truncate font-medium">{cat.name}</span>
                  </div>
                  <div className="col-span-3 flex items-center gap-2">
                    <div
                      className="h-1.5 flex-1 overflow-hidden rounded-full"
                      style={{ backgroundColor: "var(--app-surface-elevated)" }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, cat.sharePct)}%`,
                          backgroundColor: cat.color,
                        }}
                      />
                    </div>
                    <span className="w-8 text-right font-mono" style={{ color: "var(--app-text-muted)" }}>
                      {cat.sharePct}%
                    </span>
                  </div>
                  <div className="col-span-2 text-right font-mono font-semibold">
                    {fmt(cat.amountEur)}
                  </div>
                  <div className="col-span-2 text-right">
                    <span
                      className="inline-block rounded-full px-2 py-0.5 font-mono text-[10px] font-medium"
                      style={{
                        backgroundColor: "var(--app-surface-elevated)",
                        color: "var(--app-text-muted)",
                      }}
                    >
                      {cat.deltaPct > 0 ? `+${cat.deltaPct}%` : `${cat.deltaPct}%`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column (5 cols) */}
        <div className="space-y-6 lg:col-span-5">
          {/* Spent burn-rate card */}
          <div className="app-card p-6">
            <div className="flex items-center justify-between text-xs" style={{ color: "var(--app-text-muted)" }}>
              <span>Spent · {formatMonthTitle(month, locale)}</span>
              <span>
                Day {summary?.dayOfMonth ?? 1} of {summary?.daysInMonth ?? 30}
              </span>
            </div>
            <div className="mt-2 font-mono text-3xl font-bold tracking-tight">
              {fmt(summary?.monthExpensesEur ?? 0)}
            </div>
            <div className="mt-2 flex items-center gap-2 text-xs">
              <span
                className="rounded-full px-2 py-0.5 font-medium"
                style={{
                  backgroundColor: "var(--app-accent-soft)",
                  color: "var(--app-accent-text)",
                }}
              >
                {(summary?.deltaVsPrevDayEur ?? 0) <= 0 ? "↓" : "↑"}{" "}
                {fmt(Math.abs(summary?.deltaVsPrevDayEur ?? 0))}
              </span>
              <span style={{ color: "var(--app-text-muted)" }}>
                vs previous month by day {summary?.dayOfMonth ?? 1}
              </span>
            </div>

            <div className="mt-4 h-36 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={summary?.burnRateSeries ?? []}>
                  <XAxis dataKey="day" hide />
                  <YAxis hide />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--app-surface)",
                      borderColor: "var(--app-border)",
                      borderRadius: "0.75rem",
                      color: "var(--app-text)",
                      fontSize: "12px",
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="previousEur"
                    name="Previous month"
                    stroke="var(--app-text-muted)"
                    strokeDasharray="4 4"
                    dot={false}
                    strokeWidth={1.5}
                  />
                  <Line
                    type="monotone"
                    dataKey="currentEur"
                    name="Current month"
                    stroke="var(--app-text)"
                    dot={false}
                    strokeWidth={2}
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div
              className="mt-4 grid grid-cols-2 gap-4 border-t pt-4"
              style={{ borderColor: "var(--app-border)" }}
            >
              <div>
                <div className="text-xs" style={{ color: "var(--app-text-muted)" }}>
                  Daily average
                </div>
                <div className="mt-1 font-mono text-lg font-bold">
                  {fmt(summary?.dailyAverageEur ?? 0)}
                </div>
              </div>
              <div>
                <div className="text-xs" style={{ color: "var(--app-text-muted)" }}>
                  Projected month-end
                </div>
                <div className="mt-1 font-mono text-lg font-bold">
                  {fmt(summary?.projectedMonthEndEur ?? 0)}
                </div>
              </div>
            </div>
          </div>

          {/* Cash flow card */}
          <div className="app-card p-6">
            <div className="flex items-center justify-between pb-3">
              <h3 className="text-sm font-semibold">Cash flow</h3>
              <Link
                href="/extensions/bank/insights"
                className="inline-flex items-center gap-1 text-xs font-medium hover:opacity-80"
                style={{ color: "var(--app-text-muted)" }}
              >
                <span>Details</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span style={{ color: "var(--app-text-muted)" }}>In</span>
                <span className="font-mono font-semibold" style={{ color: "var(--app-accent-text)" }}>
                  +{fmt(summary?.monthIncomeEur ?? 0)}
                </span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: "var(--app-text-muted)" }}>Out</span>
                <span className="font-mono font-semibold">
                  −{fmt(summary?.monthExpensesEur ?? 0)}
                </span>
              </div>
              <div
                className="flex justify-between border-t pt-2 font-semibold"
                style={{ borderColor: "var(--app-border)" }}
              >
                <span>Net so far</span>
                <span className="font-mono">{fmt(summary?.monthNetEur ?? 0)}</span>
              </div>
            </div>
          </div>

          {/* Top merchants */}
          <div className="app-card p-6">
            <h3 className="pb-3 text-sm font-semibold">Top merchants</h3>
            {(summary?.topMerchants ?? []).length === 0 ? (
              <p className="text-xs" style={{ color: "var(--app-text-muted)" }}>
                No expenses recorded in this month yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {summary!.topMerchants.map((m) => (
                  <div key={m.name} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2.5 truncate">
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold"
                        style={{ backgroundColor: "var(--app-surface-elevated)" }}
                      >
                        {m.name.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="truncate">
                        <div className="truncate font-medium">{m.name}</div>
                        <div className="text-[11px]" style={{ color: "var(--app-text-muted)" }}>
                          {m.count} transaction{m.count === 1 ? "" : "s"}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono font-semibold">{fmt(m.totalEur)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <AddBankTransactionModal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        accounts={accounts}
        categories={categories}
        onCreated={load}
      />
    </div>
  );
}
