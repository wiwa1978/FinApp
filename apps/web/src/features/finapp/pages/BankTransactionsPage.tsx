"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";
import { Plus, Search, Trash2, X } from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import { AddBankTransactionModal } from "@/features/finapp/components/banking/BankModals";
import type {
  BankAccountItem,
  BankCategoryItem,
  BankTransactionItem,
} from "@/features/finapp/components/banking/types";
import { formatEur } from "@product/contracts";

function TransactionsContent() {
  const searchParams = useSearchParams();
  const accountFilter = searchParams.get("account") || "";
  const { hideAmounts } = useApp();

  const [transactions, setTransactions] = useState<BankTransactionItem[]>([]);
  const [accounts, setAccounts] = useState<BankAccountItem[]>([]);
  const [categories, setCategories] = useState<BankCategoryItem[]>([]);
  const [search, setSearch] = useState("");
  const [txModalOpen, setTxModalOpen] = useState(false);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (accountFilter) params.set("accountId", accountFilter);
    if (search.trim()) params.set("search", search.trim());

    const [txRes, sumRes] = await Promise.all([
      finappFetch(`/api/banking/transactions?${params.toString()}`, { cache: "no-store" }),
      finappFetch("/api/banking/summary", { cache: "no-store" }),
    ]);

    if (txRes.ok) {
      const d = (await txRes.json()) as { transactions: BankTransactionItem[] };
      setTransactions(d.transactions);
    }
    if (sumRes.ok) {
      const d = (await sumRes.json()) as {
        accounts: BankAccountItem[];
        categories: BankCategoryItem[];
      };
      setAccounts(d.accounts);
      setCategories(d.categories);
    }
  }, [accountFilter, search]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleDelete(id: string) {
    const res = await finappFetch(`/api/banking/transactions/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) await load();
  }

  const activeAccount = accounts.find((a) => a.id === accountFilter);
  const fmt = (val: number) => (hideAmounts ? "••••" : formatEur(val));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {activeAccount ? activeAccount.name : "All transactions"}
          </h1>
          <p className="text-xs" style={{ color: "var(--app-text-muted)" }}>
            {transactions.length} transaction{transactions.length === 1 ? "" : "s"}
            {activeAccount ? " in this account" : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {accountFilter && (
            <Link
              href="/extensions/bank/transactions"
              className="inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium"
              style={{ borderColor: "var(--app-border)" }}
            >
              <X className="h-3 w-3" />
              <span>Show all accounts</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setTxModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-neutral-900 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 dark:bg-white dark:text-[#111211]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add transaction</span>
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative max-w-sm">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
          style={{ color: "var(--app-text-muted)" }}
        />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search merchant or description..."
          className="w-full rounded-full border py-2 pl-9 pr-4 text-xs focus:outline-none"
          style={{
            backgroundColor: "var(--app-surface)",
            borderColor: "var(--app-border)",
          }}
        />
      </div>

      {/* Transactions List */}
      <div className="app-card divide-y" style={{ borderColor: "var(--app-border)" }}>
        {transactions.length === 0 ? (
          <div className="p-8 text-center text-xs" style={{ color: "var(--app-text-muted)" }}>
            No transactions yet. Add one manually or sync a bank account.
          </div>
        ) : (
          transactions.map((tx) => (
            <div
              key={tx.id}
              className="flex items-center justify-between gap-4 p-4"
              style={{ borderColor: "var(--app-border)" }}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: tx.categoryColor || "var(--app-accent)" }}
                />
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{tx.description}</div>
                  <div className="text-xs" style={{ color: "var(--app-text-muted)" }}>
                    {tx.date} · {tx.categoryName || "Uncategorized"} ·{" "}
                    {tx.accountName || "Account"}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span
                  className="font-mono text-sm font-semibold"
                  style={
                    tx.amountEur > 0
                      ? { color: "var(--app-accent-text)" }
                      : undefined
                  }
                >
                  {tx.amountEur > 0 ? `+${fmt(tx.amountEur)}` : fmt(tx.amountEur)}
                </span>
                <button
                  type="button"
                  onClick={() => void handleDelete(tx.id)}
                  title="Delete transaction"
                  className="rounded-lg p-1.5 opacity-60 transition hover:text-rose-400 hover:opacity-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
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

export default function BankTransactionsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs opacity-60">Loading transactions...</div>}>
      <TransactionsContent />
    </Suspense>
  );
}
