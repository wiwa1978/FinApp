"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useCallback, useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { ArrowRight, Plus, Trash2 } from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import { AddBankAccountModal } from "@/features/finapp/components/banking/BankModals";
import {
  maskIban,
  type BankAccountItem,
  type BankingSummary,
} from "@/features/finapp/components/banking/types";
import { formatEur } from "@product/contracts";

export default function BankHomePage() {
  const { hideAmounts, locale } = useApp();
  const [summary, setSummary] = useState<BankingSummary | null>(null);
  const [accounts, setAccounts] = useState<BankAccountItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await finappFetch("/api/banking/summary", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          summary: BankingSummary;
          accounts: BankAccountItem[];
        };
        setSummary(data.summary);
        setAccounts(data.accounts);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleDeleteAccount(id: string) {
    const res = await finappFetch(`/api/banking/accounts/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) await load();
  }

  const fmt = (val: number) => (hideAmounts ? "••••" : formatEur(val));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Home</h1>
          <p className="text-xs" style={{ color: "var(--app-text-muted)" }}>
            {locale === "nl"
              ? "Overzicht van je gekoppelde en handmatige bankrekeningen"
              : "Overview of your connected and manual bank accounts"}
          </p>
        </div>
      </div>

      {/* Top 3 KPI Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="app-card-hero p-5">
          <div className="text-xs font-medium" style={{ color: "var(--app-text-muted)" }}>
            Total balance
          </div>
          <div className="mt-2 font-mono text-3xl font-bold tracking-tight">
            {loading ? "—" : fmt(summary?.totalBalanceEur ?? 0)}
          </div>
          <div className="mt-2 text-xs" style={{ color: "var(--app-text-muted)" }}>
            Across {accounts.length} account{accounts.length === 1 ? "" : "s"}
          </div>
        </div>

        <div className="app-card p-5">
          <div className="text-xs font-medium" style={{ color: "var(--app-text-muted)" }}>
            Spent this month
          </div>
          <div className="mt-2 font-mono text-3xl font-bold tracking-tight">
            {loading ? "—" : fmt(summary?.monthExpensesEur ?? 0)}
          </div>
          <Link
            href="/extensions/bank/spending"
            className="mt-2 inline-flex items-center gap-1 text-xs font-medium transition hover:opacity-80"
            style={{ color: "var(--app-text-muted)" }}
          >
            <span>View detailed breakdown</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="app-card p-5">
          <div className="text-xs font-medium" style={{ color: "var(--app-text-muted)" }}>
            Net cash flow
          </div>
          <div className="mt-2 font-mono text-3xl font-bold tracking-tight">
            {loading ? "—" : fmt(summary?.monthNetEur ?? 0)}
          </div>
          <div className="mt-2 text-xs" style={{ color: "var(--app-text-muted)" }}>
            {(summary?.monthIncomeEur ?? 0) === 0
              ? "Awaiting monthly income"
              : `Income ${fmt(summary?.monthIncomeEur ?? 0)}`}
          </div>
        </div>
      </div>

      {/* Your accounts */}
      <div className="app-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
          <div>
            <h2 className="text-base font-semibold">Your accounts</h2>
            <p className="text-xs" style={{ color: "var(--app-text-muted)" }}>
              {accounts.length} account{accounts.length === 1 ? "" : "s"} ·{" "}
              {summary?.syncedAccountCount ?? 0} synced via Enable Banking
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition hover:opacity-80"
            style={{
              backgroundColor: "var(--app-surface-alt)",
              borderColor: "var(--app-border)",
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add account</span>
          </button>
        </div>

        {accounts.length === 0 ? (
          <div
            className="rounded-2xl border border-dashed p-8 text-center"
            style={{ borderColor: "var(--app-border)" }}
          >
            <p className="text-sm font-medium">No bank accounts yet</p>
            <p className="mt-1 text-xs" style={{ color: "var(--app-text-muted)" }}>
              Add a manual account or connect your bank via Enable Banking (PSD2) in Settings.
            </p>
            <div className="mt-4 flex justify-center gap-2">
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="rounded-full bg-neutral-900 px-4 py-1.5 text-xs font-semibold text-white dark:bg-white dark:text-[#111211]"
              >
                + Add account
              </button>
              <Link
                href="/extensions/settings#banking"
                className="rounded-full border px-4 py-1.5 text-xs font-medium"
                style={{ borderColor: "var(--app-border)" }}
              >
                Connect bank
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {accounts.map((acc) => (
              <div
                key={acc.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 transition"
                style={{
                  backgroundColor: "var(--app-surface-alt)",
                  borderColor: "var(--app-border)",
                }}
              >
                <Link
                  href={`/extensions/bank/transactions?account=${encodeURIComponent(acc.id)}`}
                  className="flex min-w-0 flex-1 items-center gap-3.5"
                >
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold"
                    style={{
                      backgroundColor: "var(--app-accent-soft)",
                      color: "var(--app-accent-text)",
                    }}
                  >
                    {(acc.institution || acc.name).slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{acc.name}</div>
                    <div className="text-xs" style={{ color: "var(--app-text-muted)" }}>
                      {acc.isSynced ? "Synced via Enable Banking" : "Manual account"} ·{" "}
                      {maskIban(acc.iban)}
                    </div>
                  </div>
                </Link>

                <div className="flex items-center gap-3">
                  <div className="font-mono text-sm font-semibold">
                    {fmt(acc.balanceEur)}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteAccount(acc.id)}
                    title="Delete account"
                    className="rounded-lg p-1.5 opacity-60 transition hover:text-rose-400 hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <AddBankAccountModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onCreated={load}
      />
    </div>
  );
}
