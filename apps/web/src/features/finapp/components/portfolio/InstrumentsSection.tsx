"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useState } from "react";
import { Coins, Pencil, Plus, Trash2, X } from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import {
  TOB_DEFAULTS,
  type AssetType,
} from "@product/contracts";
import { formatEur, formatPercent } from "@product/contracts";
import type { InstrumentRecord } from "@/features/finapp/lib/serviceTypes";

const ASSET_TYPES: AssetType[] = [
  "STOCK",
  "ETF_DIST",
  "ETF_ACC_NON_BE",
  "ETF_ACC_BE",
  "BOND",
  "COMMODITY",
  "FUND",
  "CRYPTO",
  "OTHER",
];

interface InstrumentsSectionProps {
  instruments: InstrumentRecord[];
  onChanged: () => Promise<void>;
}

interface InstrumentFormState {
  isin: string;
  name: string;
  ticker: string;
  assetType: AssetType;
  currency: string;
  tobRatePercent: string;
  tobCapEur: string;
  snapshotPrice2025Eur: string;
  currentPriceEur: string;
}

function defaultForm(): InstrumentFormState {
  const def = TOB_DEFAULTS.STOCK;
  return {
    isin: "",
    name: "",
    ticker: "",
    assetType: "STOCK",
    currency: "EUR",
    tobRatePercent: String(def.rate * 100),
    tobCapEur: String(def.capEur),
    snapshotPrice2025Eur: "",
    currentPriceEur: "",
  };
}

export function InstrumentsSection({
  instruments,
  onChanged,
}: InstrumentsSectionProps) {
  const { messages } = useApp();
  const [formOpen, setFormOpen] = useState(false);
  const [editingIsin, setEditingIsin] = useState<string | null>(null);
  const [form, setForm] = useState<InstrumentFormState>(defaultForm);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function openNew() {
    setEditingIsin(null);
    setForm(defaultForm());
    setError(null);
    setFormOpen(true);
  }

  function openEdit(inst: InstrumentRecord) {
    setEditingIsin(inst.isin);
    setForm({
      isin: inst.isin,
      name: inst.name,
      ticker: inst.ticker ?? "",
      assetType: inst.assetType,
      currency: inst.currency,
      tobRatePercent: String(Number((inst.tobRate * 100).toFixed(4))),
      tobCapEur: String(inst.tobCapEur),
      snapshotPrice2025Eur:
        inst.snapshotPrice2025Eur !== null
          ? String(inst.snapshotPrice2025Eur)
          : "",
      currentPriceEur:
        inst.currentPriceEur !== null ? String(inst.currentPriceEur) : "",
    });
    setError(null);
    setFormOpen(true);
  }

  function handleAssetTypeChange(nextType: AssetType) {
    const preset = TOB_DEFAULTS[nextType];
    setForm((prev) => ({
      ...prev,
      assetType: nextType,
      tobRatePercent: String(Number((preset.rate * 100).toFixed(4))),
      tobCapEur: String(preset.capEur),
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const payload = {
        isin: form.isin.trim().toUpperCase(),
        name: form.name.trim(),
        ticker: form.ticker.trim() || null,
        assetType: form.assetType,
        currency: form.currency.trim().toUpperCase() || "EUR",
        tobRate: Number(form.tobRatePercent) / 100,
        tobCapEur: Number(form.tobCapEur),
        snapshotPrice2025Eur:
          form.snapshotPrice2025Eur.trim() === ""
            ? null
            : Number(form.snapshotPrice2025Eur),
        currentPriceEur:
          form.currentPriceEur.trim() === ""
            ? null
            : Number(form.currentPriceEur),
      };

      const url = editingIsin
        ? `/api/instruments/${encodeURIComponent(editingIsin)}`
        : "/api/instruments";
      const method = editingIsin ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to save Instrument");
      }

      setFormOpen(false);
      setEditingIsin(null);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save Instrument");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(isin: string) {
    setError(null);
    try {
      const res = await finappFetch(`/api/instruments/${encodeURIComponent(isin)}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to delete Instrument");
      }
      await onChanged();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete Instrument"
      );
    }
  }

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <Coins className="h-4 w-4 text-emerald-400" />
          <span>{messages.portfolio.instrumentsSection}</span>
          <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-400">
            {instruments.length}
          </span>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{messages.portfolio.addInstrumentButton}</span>
        </button>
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
              {editingIsin
                ? messages.portfolio.editInstrumentTitle
                : messages.portfolio.newInstrumentTitle}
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
              ISIN *
              <input
                type="text"
                required
                disabled={editingIsin !== null}
                value={form.isin}
                onChange={(e) => setForm({ ...form, isin: e.target.value })}
                placeholder="IE00B4L5Y983"
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100 disabled:opacity-60"
              />
            </label>

            <label className="block text-xs text-slate-300">
              Name *
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="iShares Core MSCI World"
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100"
              />
            </label>

            <label className="block text-xs text-slate-300">
              Ticker (optional)
              <input
                type="text"
                value={form.ticker}
                onChange={(e) => setForm({ ...form, ticker: e.target.value })}
                placeholder="IWDA.AS"
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100"
              />
            </label>

            <label className="block text-xs text-slate-300">
              Asset Type &amp; Belgian TOB Preset
              <select
                value={form.assetType}
                onChange={(e) =>
                  handleAssetTypeChange(e.target.value as AssetType)
                }
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100"
              >
                {ASSET_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {messages.portfolio.assetTypes[t]}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs text-slate-300">
              TOB Rate (%)
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={form.tobRatePercent}
                onChange={(e) =>
                  setForm({ ...form, tobRatePercent: e.target.value })
                }
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100"
              />
            </label>

            <label className="block text-xs text-slate-300">
              TOB Cap (€)
              <input
                type="number"
                step="1"
                min="0"
                required
                value={form.tobCapEur}
                onChange={(e) =>
                  setForm({ ...form, tobCapEur: e.target.value })
                }
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100"
              />
            </label>

            <label className="block text-xs text-slate-300">
              Trading Currency
              <input
                type="text"
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value })}
                placeholder="EUR"
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100"
              />
            </label>

            <label className="block text-xs text-slate-300">
              31/12/2025 Snapshot Price (€)
              <input
                type="number"
                step="any"
                min="0"
                value={form.snapshotPrice2025Eur}
                onChange={(e) =>
                  setForm({ ...form, snapshotPrice2025Eur: e.target.value })
                }
                placeholder="Optional"
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100"
              />
            </label>

            <label className="block text-xs text-slate-300">
              Current Market Price (€)
              <input
                type="number"
                step="any"
                min="0"
                value={form.currentPriceEur}
                onChange={(e) =>
                  setForm({ ...form, currentPriceEur: e.target.value })
                }
                placeholder="Optional"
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

      {instruments.length === 0 ? (
        <p className="mt-4 text-sm text-slate-400">
          {messages.portfolio.noInstrumentsYet}
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 pr-3 font-medium">ISIN</th>
                <th className="py-2 pr-3 font-medium">Name</th>
                <th className="py-2 pr-3 font-medium">Ticker</th>
                <th className="py-2 pr-3 font-medium">TOB</th>
                <th className="py-2 pr-3 text-right font-medium">
                  31/12/2025 Snapshot
                </th>
                <th className="py-2 pr-3 text-right font-medium">
                  Current Price
                </th>
                <th className="py-2 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-slate-200">
              {instruments.map((inst) => (
                <tr key={inst.isin}>
                  <td className="py-2.5 pr-3 font-mono text-slate-300">
                    {inst.isin}
                  </td>
                  <td className="py-2.5 pr-3 font-medium">{inst.name}</td>
                  <td className="py-2.5 pr-3 text-slate-400">
                    {inst.ticker ?? "—"}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-400">
                    {formatPercent(inst.tobRate)} (cap {formatEur(inst.tobCapEur, { decimals: 0 })})
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono">
                    {inst.snapshotPrice2025Eur !== null
                      ? formatEur(inst.snapshotPrice2025Eur)
                      : "—"}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono">
                    {inst.currentPriceEur !== null
                      ? formatEur(inst.currentPriceEur)
                      : "—"}
                  </td>
                  <td className="py-2.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(inst)}
                        title={messages.settings.editButton}
                        className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(inst.isin)}
                        title={messages.settings.deleteButton}
                        className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
