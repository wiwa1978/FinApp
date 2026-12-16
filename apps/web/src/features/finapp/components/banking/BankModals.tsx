"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useState } from "react";
import { X } from "lucide-react";
import type { BankAccountItem, BankCategoryItem } from "./types";

export function AddBankAccountModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => Promise<void> | void;
}) {
  const [name, setName] = useState("");
  const [institution, setInstitution] = useState("KBC");
  const [iban, setIban] = useState("");
  const [accountType, setAccountType] = useState<"CHECKING" | "SAVINGS" | "CARD">("CHECKING");
  const [balanceEur, setBalanceEur] = useState("0");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const res = await finappFetch("/api/banking/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          institution: institution.trim() || "Manual",
          iban: iban.trim() || null,
          accountType,
          balanceEur: Number(balanceEur) || 0,
        }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(d.error ?? "Failed to create account");
      }
      setName("");
      setIban("");
      setBalanceEur("0");
      await onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="app-card w-full max-w-md p-6 shadow-2xl">
        <div className="flex items-center justify-between pb-4">
          <h2 className="text-base font-semibold">Add bank account</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
              {error}
            </div>
          )}
          <div>
            <label className="block text-xs opacity-70">Account name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. KBC Current Account"
              className="mt-1 w-full rounded-xl border px-3 py-2 text-sm focus:outline-none"
              style={{
                backgroundColor: "var(--app-surface-alt)",
                borderColor: "var(--app-border)",
              }}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs opacity-70">Bank / Institution</label>
              <input
                type="text"
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="KBC"
                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm focus:outline-none"
                style={{
                  backgroundColor: "var(--app-surface-alt)",
                  borderColor: "var(--app-border)",
                }}
              />
            </div>
            <div>
              <label className="block text-xs opacity-70">Type</label>
              <select
                value={accountType}
                onChange={(e) =>
                  setAccountType(e.target.value as "CHECKING" | "SAVINGS" | "CARD")
                }
                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm focus:outline-none"
                style={{
                  backgroundColor: "var(--app-surface-alt)",
                  borderColor: "var(--app-border)",
                }}
              >
                <option value="CHECKING">Checking</option>
                <option value="SAVINGS">Savings</option>
                <option value="CARD">Card</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs opacity-70">IBAN (optional)</label>
              <input
                type="text"
                value={iban}
                onChange={(e) => setIban(e.target.value)}
                placeholder="BE68 ..."
                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm focus:outline-none"
                style={{
                  backgroundColor: "var(--app-surface-alt)",
                  borderColor: "var(--app-border)",
                }}
              />
            </div>
            <div>
              <label className="block text-xs opacity-70">Current balance (€)</label>
              <input
                type="number"
                step="0.01"
                value={balanceEur}
                onChange={(e) => setBalanceEur(e.target.value)}
                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm focus:outline-none"
                style={{
                  backgroundColor: "var(--app-surface-alt)",
                  borderColor: "var(--app-border)",
                }}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border px-4 py-1.5 text-xs font-medium"
              style={{ borderColor: "var(--app-border)" }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-full bg-neutral-900 px-4 py-1.5 text-xs font-semibold text-white dark:bg-white dark:text-[#111211]"
            >
              {saving ? "Saving..." : "Save account"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AddBankTransactionModal({
  open,
  onClose,
  accounts,
  categories,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  accounts: BankAccountItem[];
  categories: BankCategoryItem[];
  onCreated: () => Promise<void> | void;
}) {
  const [bankAccountId, setBankAccountId] = useState(accounts[0]?.id ?? "");
  const [kind, setKind] = useState<"EXPENSE" | "INCOME" | "TRANSFER">("EXPENSE");
  const [categoryId, setCategoryId] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState("");
  const [amountEur, setAmountEur] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const filteredCategories = categories.filter((c) => c.kind === kind);
  const effectiveAccountId = bankAccountId || accounts[0]?.id || "";
  const effectiveCategoryId =
    categoryId && filteredCategories.some((c) => c.id === categoryId)
      ? categoryId
      : filteredCategories[0]?.id ?? "";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!effectiveAccountId || !description.trim() || !amountEur) return;
    setSaving(true);
    setError(null);
    try {
      const res = await finappFetch("/api/banking/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bankAccountId: effectiveAccountId,
          categoryId: effectiveCategoryId || null,
          date,
          description: description.trim(),
          merchantName: description.trim(),
          amountEur: Math.abs(Number(amountEur)),
          kind,
        }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(d.error ?? "Failed to add transaction");
      }
      setDescription("");
      setAmountEur("");
      await onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="app-card w-full max-w-md p-6 shadow-2xl">
        <div className="flex items-center justify-between pb-4">
          <h2 className="text-base font-semibold">Add transaction</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
              {error}
            </div>
          )}

          <div className="grid grid-cols-3 gap-1 rounded-full border p-0.5" style={{ borderColor: "var(--app-border)", backgroundColor: "var(--app-surface-alt)" }}>
            {(["EXPENSE", "INCOME", "TRANSFER"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                className="rounded-full py-1.5 text-xs font-medium transition"
                style={
                  kind === k
                    ? { backgroundColor: "var(--app-surface-elevated)", color: "var(--app-text)" }
                    : { color: "var(--app-text-muted)" }
                }
              >
                {k === "EXPENSE" ? "Expense" : k === "INCOME" ? "Income" : "Transfer"}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs opacity-70">Account</label>
              <select
                value={effectiveAccountId}
                onChange={(e) => setBankAccountId(e.target.value)}
                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm focus:outline-none"
                style={{ backgroundColor: "var(--app-surface-alt)", borderColor: "var(--app-border)" }}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs opacity-70">Category</label>
              <select
                value={effectiveCategoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm focus:outline-none"
                style={{ backgroundColor: "var(--app-surface-alt)", borderColor: "var(--app-border)" }}
              >
                {filteredCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs opacity-70">Merchant / Description</label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Delhaize, Electricity, Salary"
              className="mt-1 w-full rounded-xl border px-3 py-2 text-sm focus:outline-none"
              style={{ backgroundColor: "var(--app-surface-alt)", borderColor: "var(--app-border)" }}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs opacity-70">Date</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm focus:outline-none"
                style={{ backgroundColor: "var(--app-surface-alt)", borderColor: "var(--app-border)" }}
              />
            </div>
            <div>
              <label className="block text-xs opacity-70">Amount (€)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amountEur}
                onChange={(e) => setAmountEur(e.target.value)}
                placeholder="0.00"
                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm focus:outline-none"
                style={{ backgroundColor: "var(--app-surface-alt)", borderColor: "var(--app-border)" }}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border px-4 py-1.5 text-xs font-medium"
              style={{ borderColor: "var(--app-border)" }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || accounts.length === 0}
              className="rounded-full bg-neutral-900 px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-[#111211]"
            >
              {saving ? "Saving..." : "Save transaction"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
