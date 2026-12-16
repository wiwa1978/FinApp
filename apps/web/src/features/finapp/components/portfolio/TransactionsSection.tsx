"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useState } from "react";
import { ArrowLeftRight, Pencil, Plus, Trash2, X } from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import type { TransactionType } from "@product/contracts";
import { formatDate, formatEur } from "@product/contracts";
import type {
  InstrumentRecord,
  TransactionRecord,
} from "@/features/finapp/lib/serviceTypes";

const TX_TYPES: TransactionType[] = [
  "BUY",
  "SELL",
  "SPLIT",
  "TRANSFER_IN",
  "TRANSFER_OUT",
];

interface TransactionsSectionProps {
  instruments: InstrumentRecord[];
  transactions: TransactionRecord[];
  onChanged: () => Promise<void>;
}

interface TxFormState {
  accountId: string;
  isin: string;
  type: TransactionType;
  date: string;
  quantity: string;
  unitPriceEur: string;
  feeEur: string;
  tobEur: string;
  fxFeeEur: string;
  taxWithheldEur: string;
  splitRatio: string;
  transferGroupId: string;
  notes: string;
}

export function TransactionsSection({
  instruments,
  transactions,
  onChanged,
}: TransactionsSectionProps) {
  const { messages, accounts, locale, hideAmounts } = useApp();
  const isNl = locale === "nl";
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [filterAccountId, setFilterAccountId] = useState<string>("");
  const [filterType, setFilterType] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<TxFormState>({
    accountId: "",
    isin: "",
    type: "BUY",
    date: "2026-01-15",
    quantity: "",
    unitPriceEur: "",
    feeEur: "0",
    tobEur: "0",
    fxFeeEur: "0",
    taxWithheldEur: "",
    splitRatio: "",
    transferGroupId: "",
    notes: "",
  });

  const accountNameById = new Map(accounts.map((a) => [a.id, a.name]));
  const instrumentByIsin = new Map(instruments.map((i) => [i.isin, i]));
  const formatShortDate = (iso: string) => {
    const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return formatDate(iso);
    return new Intl.DateTimeFormat(isNl ? "nl-BE" : "en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(d);
  };

  function openNew() {
    setEditingId(null);
    setForm({
      accountId: accounts[0]?.id ?? "",
      isin: instruments[0]?.isin ?? "",
      type: "BUY",
      date: new Date().toISOString().slice(0, 10),
      quantity: "",
      unitPriceEur: "",
      feeEur: "0",
      tobEur: "0",
      fxFeeEur: "0",
      taxWithheldEur: "",
      splitRatio: "",
      transferGroupId: "",
      notes: "",
    });
    setError(null);
    setFormOpen(true);
  }

  function openEdit(tx: TransactionRecord) {
    setEditingId(tx.id);
    setForm({
      accountId: tx.accountId,
      isin: tx.isin,
      type: tx.type,
      date: tx.date.slice(0, 10),
      quantity: String(tx.quantity),
      unitPriceEur: String(tx.unitPriceEur),
      feeEur: String(tx.feeEur),
      tobEur: String(tx.tobEur),
      fxFeeEur: String(tx.fxFeeEur),
      taxWithheldEur:
        tx.taxWithheldEur !== null ? String(tx.taxWithheldEur) : "",
      splitRatio: tx.splitRatio !== null ? String(tx.splitRatio) : "",
      transferGroupId: tx.transferGroupId ?? "",
      notes: tx.notes ?? "",
    });
    setError(null);
    setFormOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const isSplit = form.type === "SPLIT";
      const payload = {
        accountId: form.accountId,
        isin: form.isin,
        type: form.type,
        date: form.date,
        quantity: isSplit ? 0 : Number(form.quantity),
        unitPriceEur: isSplit ? 0 : Number(form.unitPriceEur || 0),
        feeEur: Number(form.feeEur || 0),
        tobEur: Number(form.tobEur || 0),
        fxFeeEur: Number(form.fxFeeEur || 0),
        taxWithheldEur:
          form.type === "SELL" && form.taxWithheldEur.trim() !== ""
            ? Number(form.taxWithheldEur)
            : null,
        splitRatio: isSplit ? Number(form.splitRatio) : null,
        transferGroupId:
          form.type === "TRANSFER_IN" || form.type === "TRANSFER_OUT"
            ? form.transferGroupId.trim() || null
            : null,
        notes: form.notes.trim() || null,
      };

      const url = editingId
        ? `/api/transactions/${encodeURIComponent(editingId)}`
        : "/api/transactions";
      const method = editingId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to save Transaction");
      }

      setFormOpen(false);
      setEditingId(null);
      await onChanged();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save Transaction"
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    try {
      const res = await finappFetch(`/api/transactions/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to delete Transaction");
      }
      await onChanged();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete Transaction"
      );
    }
  }

  const filtered = transactions.filter((tx) => {
    if (filterAccountId && tx.accountId !== filterAccountId) return false;
    if (filterType && tx.type !== filterType) return false;
    return true;
  });

  const canAdd = accounts.length > 0 && instruments.length > 0;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {isNl ? "Transactiegeschiedenis" : "Transaction history"}
          </h2>
          <p className="text-[11px] text-slate-500">
            {filtered.length} {isNl ? "transacties" : "transactions"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {accounts.length > 1 && (
            <select
              value={filterAccountId}
              onChange={(e) => setFilterAccountId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:text-slate-200"
            >
              <option value="">
                {isNl ? "Alle rekeningen" : "All accounts"}
              </option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:text-slate-200"
          >
            <option value="">{isNl ? "Alle types" : "All types"}</option>
            {TX_TYPES.map((t) => (
              <option key={t} value={t}>
                {messages.portfolio.txTypes[t]}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={!canAdd}
            onClick={openNew}
            title={
              canAdd
                ? messages.portfolio.addTransactionButton
                : isNl
                  ? "Voeg eerst een rekening en effect toe"
                  : "Add an Account and Instrument first"
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 dark:bg-white dark:text-[#111211] disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{messages.portfolio.addTransactionButton}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          {error}
        </div>
      )}

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="mt-4 rounded-lg border border-slate-700 bg-slate-950/80 p-4 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-slate-100">
              {editingId
                ? messages.portfolio.editTransactionTitle
                : messages.portfolio.newTransactionTitle}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="text-slate-400 hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block text-xs text-slate-300">
              Account *
              <select
                required
                value={form.accountId}
                onChange={(e) =>
                  setForm({ ...form, accountId: e.target.value })
                }
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({messages.settings.brokers[a.broker]})
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs text-slate-300">
              Instrument (ISIN) *
              <select
                required
                value={form.isin}
                onChange={(e) => setForm({ ...form, isin: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100"
              >
                {instruments.map((i) => (
                  <option key={i.isin} value={i.isin}>
                    {i.isin} — {i.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs text-slate-300">
              Type *
              <select
                required
                value={form.type}
                onChange={(e) =>
                  setForm({ ...form, type: e.target.value as TransactionType })
                }
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100"
              >
                {TX_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {messages.portfolio.txTypes[t]}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs text-slate-300">
              Date *
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100"
              />
            </label>

            {form.type === "SPLIT" ? (
              <label className="block text-xs text-slate-300">
                Split Ratio (e.g. 4 for 4:1) *
                <input
                  type="number"
                  step="any"
                  min="0.0001"
                  required
                  value={form.splitRatio}
                  onChange={(e) =>
                    setForm({ ...form, splitRatio: e.target.value })
                  }
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100"
                />
              </label>
            ) : (
              <>
                <label className="block text-xs text-slate-300">
                  Quantity *
                  <input
                    type="number"
                    step="any"
                    min="0.000001"
                    required
                    value={form.quantity}
                    onChange={(e) =>
                      setForm({ ...form, quantity: e.target.value })
                    }
                    className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100"
                  />
                </label>

                <label className="block text-xs text-slate-300">
                  Unit Price EUR (excl. fees/TOB) *
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={form.unitPriceEur}
                    onChange={(e) =>
                      setForm({ ...form, unitPriceEur: e.target.value })
                    }
                    className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100"
                  />
                </label>
              </>
            )}

            {(form.type === "TRANSFER_IN" || form.type === "TRANSFER_OUT") && (
              <label className="block text-xs text-slate-300">
                Transfer Group ID (links own accounts; blank for gift/inheritance)
                <input
                  type="text"
                  value={form.transferGroupId}
                  onChange={(e) =>
                    setForm({ ...form, transferGroupId: e.target.value })
                  }
                  placeholder="e.g. transfer-2026-01"
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100"
                />
              </label>
            )}

            {form.type === "SELL" && (
              <label className="block text-xs text-slate-300">
                Bank Tax Withheld (€, optional override)
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={form.taxWithheldEur}
                  onChange={(e) =>
                    setForm({ ...form, taxWithheldEur: e.target.value })
                  }
                  placeholder="Auto-estimated if blank"
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100"
                />
              </label>
            )}

            {(form.type === "BUY" || form.type === "SELL") && (
              <>
                <label className="block text-xs text-slate-300">
                  Brokerage Fee (€, non-deductible)
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={form.feeEur}
                    onChange={(e) =>
                      setForm({ ...form, feeEur: e.target.value })
                    }
                    className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100"
                  />
                </label>

                <label className="block text-xs text-slate-300">
                  TOB (€, non-deductible)
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={form.tobEur}
                    onChange={(e) =>
                      setForm({ ...form, tobEur: e.target.value })
                    }
                    className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100"
                  />
                </label>
              </>
            )}

            <label className="block text-xs text-slate-300 sm:col-span-2 lg:col-span-3">
              Notes (optional)
              <input
                type="text"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="e.g. Gift from parents, broker transfer, etc."
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              {messages.settings.cancelButton}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {messages.settings.saveButton}
            </button>
          </div>
        </form>
      )}

      {filtered.length === 0 ? (
        <p className="mt-4 text-sm text-slate-400">
          {messages.portfolio.noTransactionsYet}
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400 dark:border-[var(--app-border)]">
                <th className="py-2 pr-3 font-medium">
                  {isNl ? "Instrument" : "Instrument"}
                </th>
                <th className="px-3 py-2 font-medium">Type</th>
                <th className="px-3 py-2 font-medium">
                  {isNl ? "Datum" : "Date"}
                </th>
                <th className="px-3 py-2 text-right font-medium">
                  {isNl ? "Aantal" : "Quantity"}
                </th>
                <th className="px-3 py-2 text-right font-medium">
                  {isNl ? "Koers" : "Price"}
                </th>
                <th className="px-3 py-2 text-right font-medium">
                  {isNl ? "Totaal" : "Total"}
                </th>
                <th className="py-2 pl-2 text-right font-medium" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
              {filtered.map((tx) => {
                const inst = instrumentByIsin.get(tx.isin);
                const isSell = tx.type === "SELL" || tx.type === "TRANSFER_OUT";
                const isBuy = tx.type === "BUY" || tx.type === "TRANSFER_IN";
                const totalEur = tx.quantity * tx.unitPriceEur;
                const badgeClass = isBuy
                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                  : isSell
                    ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                    : "bg-slate-200 text-slate-700 dark:bg-[var(--app-surface-elevated)] dark:text-slate-300";
                const badgePrefix = isBuy ? "+ " : isSell ? "- " : "";

                return (
                  <tr
                    key={tx.id}
                    className="transition hover:bg-slate-50 dark:hover:bg-[var(--app-surface-elevated)]"
                  >
                    <td className="py-3 pr-3">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {inst?.name ?? tx.isin}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {inst?.ticker ?? tx.isin}
                        {accounts.length > 1
                          ? ` · ${accountNameById.get(tx.accountId) ?? tx.accountId}`
                          : ""}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${badgeClass}`}
                      >
                        {badgePrefix}
                        {messages.portfolio.txTypes[tx.type]}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-slate-600 dark:text-slate-400">
                      {formatShortDate(tx.date)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-slate-800 dark:text-slate-200">
                      {tx.type === "SPLIT"
                        ? `${tx.splitRatio ?? 1}:1`
                        : tx.quantity}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-slate-700 dark:text-slate-300">
                      {tx.type === "SPLIT"
                        ? "—"
                        : hideAmounts
                          ? "€ ••••"
                          : formatEur(tx.unitPriceEur)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {tx.type === "SPLIT"
                        ? "—"
                        : hideAmounts
                          ? "€ ••••"
                          : `${isSell ? "+" : isBuy ? "-" : ""}${formatEur(totalEur)}`}
                    </td>
                    <td className="py-3 pl-2 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(tx)}
                          title={messages.settings.editButton}
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[var(--app-surface-elevated)] dark:hover:text-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(tx.id)}
                          title={messages.settings.deleteButton}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-[var(--app-surface-elevated)] dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
