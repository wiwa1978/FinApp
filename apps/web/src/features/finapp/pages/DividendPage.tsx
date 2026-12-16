"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Coins, Plus, Trash2, X } from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import { formatEur, formatMonthShort, formatPercent } from "@product/contracts";
import { SeriesChartTooltip } from "@/features/finapp/components/charts/ChartTooltip";
import type { DividendSummaryResult } from "@product/core";
import type { InstrumentRecord } from "@/features/finapp/lib/serviceTypes";

export default function DividendPage() {
  const {
    activeTaxpayerId,
    activeAccountId,
    accounts,
    selectedTaxYear,
    setSelectedTaxYear,
    hideAmounts,
    locale,
  } = useApp();
  const isNl = locale === "nl";

  const [mode, setMode] = useState<"net" | "gross">("net");
  const [summary, setSummary] = useState<DividendSummaryResult | null>(null);
  const [instruments, setInstruments] = useState<InstrumentRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [addOpen, setAddOpen] = useState(false);
  const [accountId, setAccountId] = useState("");
  const [isin, setIsin] = useState("");
  const [payDate, setPayDate] = useState(`${selectedTaxYear}-05-15`);
  const [grossEur, setGrossEur] = useState("");
  const [foreignTaxEur, setForeignTaxEur] = useState("0");
  const [belgianRvEur, setBelgianRvEur] = useState("0");

  const loadData = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ year: String(selectedTaxYear) });
    if (activeTaxpayerId) params.set("taxpayerId", activeTaxpayerId);
    if (activeAccountId) params.set("accountId", activeAccountId);
    try {
      const [sumRes, instRes] = await Promise.all([
        finappFetch(`/api/dividends/summary?${params.toString()}`, {
          cache: "no-store",
        }),
        finappFetch("/api/instruments", { cache: "no-store" }),
      ]);
      if (sumRes.ok) {
        const json = (await sumRes.json()) as {
          summary: DividendSummaryResult;
        };
        setSummary(json.summary);
      }
      if (instRes.ok) {
        const json = (await instRes.json()) as {
          instruments: InstrumentRecord[];
        };
        setInstruments(json.instruments);
        if (!isin && json.instruments[0]) setIsin(json.instruments[0].isin);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedTaxYear, activeTaxpayerId, activeAccountId, isin]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!accountId && accounts[0]) setAccountId(accounts[0].id);
  }, [accounts, accountId]);

  async function handleAddDividend(e: React.FormEvent) {
    e.preventDefault();
    if (!accountId || !isin || !grossEur) return;
    const res = await finappFetch("/api/dividends", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        accountId,
        isin,
        payDate,
        grossEur: Number(grossEur) || 0,
        foreignWithholdingEur: Number(foreignTaxEur) || 0,
        belgianRvEur: Number(belgianRvEur) || 0,
        source: "MANUAL",
      }),
    });
    if (res.ok) {
      setAddOpen(false);
      setGrossEur("");
      await loadData();
    }
  }

  async function handleToggleEligible(id: string, current: boolean) {
    const res = await finappFetch(`/api/dividends/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isExemptEligible: !current }),
    });
    if (res.ok) await loadData();
  }

  async function handleDelete(id: string) {
    const res = await finappFetch(`/api/dividends/${id}`, { method: "DELETE" });
    if (res.ok) await loadData();
  }

  const fmtEur = (n: number) => (hideAmounts ? "€ ••••" : formatEur(n));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            <Coins className="h-6 w-6 text-blue-600 dark:text-[var(--app-accent-text)]" />
            <span>{isNl ? "Dividend" : "Dividends"}</span>
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {isNl
              ? "Bruto/netto dividendoverzicht, Belgische 30% RV-waterval en €833 vrijstelling"
              : "Gross/net dividend tracker, Belgian 30% RV waterfall, and €833 equity exemption"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-medium dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
            <button
              type="button"
              onClick={() => setMode("gross")}
              className={`rounded-md px-2.5 py-1 ${
                mode === "gross"
                  ? "bg-white text-slate-900 shadow-xs dark:bg-[var(--app-surface-elevated)] dark:text-white"
                  : "text-slate-500"
              }`}
            >
              {isNl ? "Bruto" : "Gross"}
            </button>
            <button
              type="button"
              onClick={() => setMode("net")}
              className={`rounded-md px-2.5 py-1 ${
                mode === "net"
                  ? "bg-white text-slate-900 shadow-xs dark:bg-[var(--app-surface-elevated)] dark:text-white"
                  : "text-slate-500"
              }`}
            >
              {isNl ? "Netto" : "Net"}
            </button>
          </div>

          <select
            value={selectedTaxYear}
            onChange={(e) => setSelectedTaxYear(Number(e.target.value))}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-200"
          >
            {[2026, 2027, 2028, 2029, 2030].map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 dark:bg-white dark:text-[#111211] dark:hover:bg-neutral-200"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{isNl ? "Dividend toevoegen" : "Add dividend"}</span>
          </button>
        </div>
      </div>

      {loading || !summary ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
          ...
        </div>
      ) : (
        <>
          {/* 4 KPI Cards */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {isNl
                  ? `Ontvangen in ${selectedTaxYear}`
                  : `Received in ${selectedTaxYear}`}
              </div>
              <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                {fmtEur(
                  mode === "net"
                    ? summary.totals.netEur
                    : summary.totals.grossEur
                )}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {mode === "net"
                  ? `${isNl ? "Bruto:" : "Gross:"} ${fmtEur(summary.totals.grossEur)}`
                  : `${isNl ? "Netto:" : "Net:"} ${fmtEur(summary.totals.netEur)}`}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {isNl ? "Nog verwacht" : "Expected remaining"}
              </div>
              <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                {fmtEur(summary.totals.expectedRemainingEur)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {isNl ? "Jaarprojectie:" : "Annual proj.:"}{" "}
                {fmtEur(summary.totals.expectedAnnualEur)}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {isNl ? "Dividendrendement" : "Dividend yield"}
              </div>
              <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                {formatPercent(summary.totals.dividendYieldPct, 2)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {isNl ? "Op huidige marktwaarde" : "On current market value"}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {isNl ? "Op aankoopwaarde" : "Yield on cost"}
              </div>
              <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                {formatPercent(summary.totals.yieldOnCostPct, 2)}
              </div>
              <div className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
                {isNl ? "Recupereerbaar (1437):" : "Reclaimable (1437):"}{" "}
                {fmtEur(summary.exemption.reclaimableRvEur)}
              </div>
            </div>
          </section>

          {/* Monthly Chart & Waterfall */}
          <div className="grid gap-6 lg:grid-cols-3">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] lg:col-span-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {isNl ? "Per maand" : "By month"} ({selectedTaxYear})
              </h2>
              <div className="mt-4 h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.monthly}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#334155"
                      strokeOpacity={0.2}
                    />
                    <XAxis
                      dataKey="month"
                      tickFormatter={(m) => formatMonthShort(Number(m), locale)}
                      tick={{ fontSize: 11, fill: "#64748b" }}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "#64748b" }}
                      width={48}
                    />
                    <Tooltip
                      cursor={{ fill: "rgba(148, 163, 184, 0.1)" }}
                      content={
                        <SeriesChartTooltip
                          formatLabel={(m) =>
                            formatMonthShort(Number(m), locale)
                          }
                          formatValue={(v) =>
                            hideAmounts ? "€ ••••" : formatEur(v)
                          }
                        />
                      }
                    />
                    <Bar
                      dataKey={mode === "net" ? "netEur" : "grossEur"}
                      fill="#3b82f6"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {isNl ? "Van bruto naar netto" : "Gross to net waterfall"}
              </h2>
              <div className="mt-4 space-y-3 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">
                    {isNl ? "Bruto ontvangen" : "Gross received"}
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {fmtEur(summary.totals.grossEur)}
                  </span>
                </div>
                <div className="flex justify-between text-rose-600 dark:text-rose-400">
                  <span>{isNl ? "Buitenlandse bronbelasting" : "Foreign withholding"}</span>
                  <span className="font-mono">
                    -{fmtEur(summary.totals.foreignWithholdingEur)}
                  </span>
                </div>
                <div className="flex justify-between text-rose-600 dark:text-rose-400">
                  <span>{isNl ? "Belgische RV (30%)" : "Belgian RV (30%)"}</span>
                  <span className="font-mono">
                    -{fmtEur(summary.totals.belgianRvEur)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2.5 font-semibold dark:border-[var(--app-border)]">
                  <span>{isNl ? "Netto op rekening" : "Net received"}</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400">
                    {fmtEur(summary.totals.netEur)}
                  </span>
                </div>
                <div className="rounded-xl bg-emerald-50 p-3 text-[11px] text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
                  {isNl
                    ? `Vrijstelling aandelen (€833): ${fmtEur(summary.exemption.reclaimableRvEur)} recupereerbaar via Tax-on-Web code 1437.`
                    : `Equity exemption (€833): ${fmtEur(summary.exemption.reclaimableRvEur)} reclaimable via Tax-on-Web code 1437.`}
                </div>
              </div>
            </section>
          </div>

          {/* Payout Ledger */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {isNl ? "Uitkeringen" : "Payout ledger"} ({summary.payouts.length})
            </h2>
            {summary.payouts.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                {isNl
                  ? "Nog geen dividenden geregistreerd voor dit jaar."
                  : "No dividends recorded for this year yet."}
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400 dark:border-[var(--app-border)]">
                      <th className="py-2 pr-3">{isNl ? "Datum" : "Date"}</th>
                      <th className="px-3 py-2">{isNl ? "Effect" : "Instrument"}</th>
                      <th className="px-3 py-2 text-right">{isNl ? "Bruto" : "Gross"}</th>
                      <th className="px-3 py-2 text-right">{isNl ? "Buitenl." : "Foreign"}</th>
                      <th className="px-3 py-2 text-right">BE RV</th>
                      <th className="px-3 py-2 text-right">{isNl ? "Netto" : "Net"}</th>
                      <th className="px-3 py-2 text-center">€833</th>
                      <th className="py-2 pl-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
                    {summary.payouts.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2 pr-3 font-mono text-slate-500">
                          {p.payDate}
                        </td>
                        <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">
                          {p.instrumentName}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          {fmtEur(p.attributedGrossEur)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-rose-500">
                          {fmtEur(p.attributedForeignWithholdingEur)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-rose-500">
                          {fmtEur(p.attributedBelgianRvEur)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                          {fmtEur(p.attributedNetEur)}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <input
                            type="checkbox"
                            checked={p.isExemptEligible}
                            onChange={() =>
                              void handleToggleEligible(p.id, p.isExemptEligible)
                            }
                            title="Eligible for €833 Belgian equity dividend exemption"
                          />
                        </td>
                        <td className="py-2 pl-2 text-right">
                          <button
                            type="button"
                            onClick={() => void handleDelete(p.id)}
                            className="rounded p-1 text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {/* Add Dividend Modal */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 px-4 backdrop-blur-xs"
          onClick={() => setAddOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {isNl ? "Dividend toevoegen" : "Add dividend"}
              </h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-[var(--app-surface-elevated)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddDividend} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {isNl ? "Rekening" : "Account"}
                </label>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {isNl ? "Effect" : "Instrument"}
                </label>
                <select
                  value={isin}
                  onChange={(e) => setIsin(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                >
                  {instruments.map((i) => (
                    <option key={i.isin} value={i.isin}>
                      {i.name} ({i.isin})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {isNl ? "Betaaldatum" : "Pay date"}
                </label>
                <input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {isNl ? "Bruto (€)" : "Gross (€)"}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={grossEur}
                    onChange={(e) => setGrossEur(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {isNl ? "Buitenl. (€)" : "Foreign (€)"}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={foreignTaxEur}
                    onChange={(e) => setForeignTaxEur(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    BE RV (€)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={belgianRvEur}
                    onChange={(e) => setBelgianRvEur(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs dark:border-[var(--app-border)]"
                >
                  {isNl ? "Annuleren" : "Cancel"}
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  {isNl ? "Opslaan" : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
