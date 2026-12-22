"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useCallback, useEffect, useState } from "react";
import { Building2, Edit2, PiggyBank, Plus, Trash2, Wallet, X } from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import { formatEur } from "@product/contracts";
import type { OtherWealthRecord } from "@/features/finapp/lib/serviceTypes";
import type { OtherWealthCategory } from "@/features/finapp/lib/serviceTypes";

const CATEGORIES: Array<{
  id: OtherWealthCategory;
  nl: string;
  en: string;
}> = [
  { id: "PENSION_SAVINGS", nl: "Pensioensparen", en: "Pension savings" },
  { id: "SAVINGS_ACCOUNT", nl: "Spaarrekening", en: "Savings account" },
  { id: "BONDS", nl: "Obligaties / Staatsbon", en: "Bonds / Gov. notes" },
  { id: "COMMODITIES", nl: "Grondstoffen / Edelmetalen", en: "Commodities / Precious metals" },
  { id: "REAL_ESTATE", nl: "Vastgoed", en: "Real estate" },
  { id: "OTHER", nl: "Iets anders", en: "Other" },
];

export function OtherWealthSection() {
  const { activeTaxpayerId, hideAmounts, locale } = useApp();
  const isNl = locale === "nl";
  const [items, setItems] = useState<OtherWealthRecord[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [category, setCategory] = useState<OtherWealthCategory>("SAVINGS_ACCOUNT");
  const [name, setName] = useState("");
  const [currentValueEur, setCurrentValueEur] = useState("");
  const [totalContributedEur, setTotalContributedEur] = useState("");
  const [ownershipSharePct, setOwnershipSharePct] = useState("100");

  const loadItems = useCallback(async () => {
    if (!activeTaxpayerId) return;
    const res = await finappFetch(`/api/other-wealth?taxpayerId=${encodeURIComponent(activeTaxpayerId)}`,
      { cache: "no-store" }
    );
    if (res.ok) {
      const json = (await res.json()) as { items: OtherWealthRecord[] };
      setItems(json.items);
    }
  }, [activeTaxpayerId]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  const openAdd = () => {
    setEditingId(null);
    setCategory("SAVINGS_ACCOUNT");
    setName("");
    setCurrentValueEur("");
    setTotalContributedEur("");
    setOwnershipSharePct("100");
    setModalOpen(true);
  };

  const openEdit = (item: OtherWealthRecord) => {
    setEditingId(item.id);
    setCategory(item.category);
    setName(item.name);
    setCurrentValueEur(String(item.currentValueEur));
    setTotalContributedEur(
      item.totalContributedEur != null ? String(item.totalContributedEur) : ""
    );
    setOwnershipSharePct(String(Math.round(item.ownershipShare * 100)));
    setModalOpen(true);
  };

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTaxpayerId || !name.trim()) return;
    const payload = {
      taxpayerId: activeTaxpayerId,
      category,
      name: name.trim(),
      currentValueEur: Number(currentValueEur) || 0,
      totalContributedEur: totalContributedEur.trim()
        ? Number(totalContributedEur)
        : null,
      ownershipShare: Math.min(1, Math.max(0.01, Number(ownershipSharePct) / 100)),
    };

    const res = editingId
      ? await finappFetch(`/api/other-wealth/${editingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
      : await finappFetch("/api/other-wealth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

    if (res.ok) {
      setModalOpen(false);
      await loadItems();
    }
  }

  async function handleDelete(id: string) {
    const res = await finappFetch(`/api/other-wealth/${id}`, { method: "DELETE" });
    if (res.ok) {
      await loadItems();
    }
  }

  const totalEur = items.reduce(
    (sum, i) => sum + i.currentValueEur * i.ownershipShare,
    0
  );

  const categoryLabel = (cat: OtherWealthCategory) => {
    const found = CATEGORIES.find((c) => c.id === cat);
    return found ? (isNl ? found.nl : found.en) : cat;
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-[var(--app-accent-soft)] dark:text-[var(--app-accent-text)]">
            <PiggyBank className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {isNl ? "Ander vermogen" : "Other wealth"}
              {items.length > 0 && (
                <span className="ml-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                  {hideAmounts ? "€ ••••" : formatEur(totalEur)}
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isNl
                ? "Pensioensparen, spaarrekeningen of vastgoed — uitgesloten van meerwaardebelasting."
                : "Pension savings, savings accounts, or real estate — excluded from capital gains tax."}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{isNl ? "Toevoegen" : "Add"}</span>
        </button>
      </div>

      {items.length > 0 && (
        <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800/80">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs"
            >
              <div className="flex items-center gap-2.5">
                {item.category === "REAL_ESTATE" ? (
                  <Building2 className="h-4 w-4 text-slate-400" />
                ) : (
                  <Wallet className="h-4 w-4 text-slate-400" />
                )}
                <div>
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    {item.name}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {categoryLabel(item.category)}
                    {item.ownershipShare < 1
                      ? ` · ${Math.round(item.ownershipShare * 100)}%`
                      : ""}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {hideAmounts
                      ? "€ ••••"
                      : formatEur(item.currentValueEur * item.ownershipShare)}
                  </div>
                  {item.totalContributedEur != null && (
                    <div className="text-[11px] text-slate-400">
                      {isNl ? "Gestort:" : "Contributed:"}{" "}
                      {hideAmounts
                        ? "€ ••••"
                        : formatEur(
                            item.totalContributedEur * item.ownershipShare
                          )}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[var(--app-surface-elevated)] dark:hover:text-slate-200"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(item.id)}
                  className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 px-4 backdrop-blur-xs"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {editingId
                  ? isNl
                    ? "Ander vermogen bewerken"
                    : "Edit other wealth"
                  : isNl
                    ? "Ander vermogen toevoegen"
                    : "Add other wealth"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-[var(--app-surface-elevated)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {isNl ? "Categorie" : "Category"}
                </label>
                <select
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as OtherWealthCategory)
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {isNl ? c.nl : c.en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {isNl ? "Naam" : "Name"}
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={isNl ? "bv. Argenta Pensioensparen" : "e.g. Pension Savings"}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {isNl ? "Huidige waarde (€)" : "Current value (€)"}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={currentValueEur}
                    onChange={(e) => setCurrentValueEur(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {isNl ? "Totaal gestort (€)" : "Total contributed (€)"}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={totalContributedEur}
                    onChange={(e) => setTotalContributedEur(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {isNl ? "Eigendomsaandeel (%)" : "Ownership share (%)"}
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={ownershipSharePct}
                  onChange={(e) => setOwnershipSharePct(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 dark:border-[var(--app-border)] dark:text-slate-300"
                >
                  {isNl ? "Annuleren" : "Cancel"}
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  {isNl ? "Opslaan" : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
