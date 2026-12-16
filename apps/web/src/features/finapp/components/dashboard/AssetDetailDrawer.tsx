"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ExternalLink,
  Newspaper,
  Save,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import { formatChartTooltipDate, formatEur, formatPercent } from "@product/contracts";
import { SeriesChartTooltip } from "@/features/finapp/components/charts/ChartTooltip";
import type { InstrumentMetadataRecord } from "@/features/finapp/lib/serviceTypes";
import type { DailyPricePoint } from "@product/core";

interface AssetDetailResponse {
  instrument: {
    isin: string;
    ticker: string | null;
    name: string;
    assetType: string;
    currency: string;
    currentPriceEur: number | null;
    snapshotPrice2025Eur: number | null;
  };
  metadata: InstrumentMetadataRecord | null;
  history: DailyPricePoint[];
  transactions: Array<{
    id: string;
    date: string;
    type: string;
    quantity: number;
    unitPriceEur: number;
    feeEur: number;
    tobEur: number;
  }>;
  news: Array<{
    title: string;
    link: string;
    pubDate: string;
    source: string;
  }>;
}

interface AssetDetailDrawerProps {
  isin: string | null;
  onClose: () => void;
  onSellClick?: () => void;
}

export function AssetDetailDrawer({
  isin,
  onClose,
  onSellClick,
}: AssetDetailDrawerProps) {
  const { hideAmounts, locale } = useApp();
  const [data, setData] = useState<AssetDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [range, setRange] = useState<"1M" | "1J" | "MAX">("1J");
  const [editingMeta, setEditingMeta] = useState(false);
  const [sectorInput, setSectorInput] = useState("");
  const [regionInput, setRegionInput] = useState("");
  const [terInput, setTerInput] = useState("");
  const [isBondMixedInput, setIsBondMixedInput] = useState(false);
  const [savingMeta, setSavingMeta] = useState(false);

  useEffect(() => {
    if (!isin) return;
    setLoading(true);
    setEditingMeta(false);
    finappFetch(`/api/instruments/${encodeURIComponent(isin)}/detail`, {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: AssetDetailResponse | null) => {
        setData(json);
        if (json?.metadata) {
          setSectorInput(json.metadata.sector ?? "");
          setRegionInput(json.metadata.region ?? "");
          setTerInput(
            json.metadata.ter != null
              ? (json.metadata.ter * 100).toFixed(2)
              : ""
          );
          setIsBondMixedInput(json.metadata.isBondMixed);
        }
      })
      .finally(() => setLoading(false));
  }, [isin]);

  useEffect(() => {
    if (!isin) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isin, onClose]);

  const chartSeries = useMemo(() => {
    if (!data?.history.length) return [];
    const now = new Date();
    const cutoff = new Date(now);
    if (range === "1M") cutoff.setUTCMonth(cutoff.getUTCMonth() - 1);
    else if (range === "1J") cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 1);
    else cutoff.setUTCFullYear(1990);
    const cutoffIso = cutoff.toISOString().slice(0, 10);
    const filtered = data.history.filter((p) => p.date >= cutoffIso);
    return filtered.length > 0 ? filtered : data.history;
  }, [data, range]);

  const attribution = useMemo(() => {
    if (!data?.transactions?.length) return null;
    const sorted = [...data.transactions].sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    const lots: Array<{ qty: number; price: number }> = [];
    let gakQty = 0;
    let gakCost = 0;
    let realizedGainEur = 0;
    let totalFeesEur = 0;
    let totalTobEur = 0;
    let firstBuyDate: string | null = null;

    for (const tx of sorted) {
      totalFeesEur += tx.feeEur ?? 0;
      totalTobEur += tx.tobEur ?? 0;
      if (tx.type === "BUY" || tx.type === "TRANSFER_IN") {
        if (!firstBuyDate) firstBuyDate = tx.date;
        lots.push({ qty: tx.quantity, price: tx.unitPriceEur });
        gakQty += tx.quantity;
        gakCost += tx.quantity * tx.unitPriceEur;
      } else if (tx.type === "SELL" || tx.type === "TRANSFER_OUT") {
        let rem = tx.quantity;
        let fifoCostSold = 0;
        while (rem > 1e-9 && lots.length > 0) {
          const head = lots[0]!;
          const take = Math.min(rem, head.qty);
          fifoCostSold += take * head.price;
          head.qty -= take;
          rem -= take;
          if (head.qty <= 1e-9) lots.shift();
        }
        if (tx.type === "SELL") {
          realizedGainEur += tx.quantity * tx.unitPriceEur - fifoCostSold;
        }
        if (gakQty > 1e-9) {
          const avgGak = gakCost / gakQty;
          const takeGak = Math.min(tx.quantity, gakQty);
          gakCost -= takeGak * avgGak;
          gakQty -= takeGak;
        }
      }
    }

    const openQty = lots.reduce((s, l) => s + l.qty, 0);
    const fifoBasisEur = lots.reduce((s, l) => s + l.qty * l.price, 0);
    const fifoAvgEur = openQty > 1e-9 ? fifoBasisEur / openQty : null;
    const gakAvgEur = gakQty > 1e-9 ? gakCost / gakQty : null;
    const curPrice = data.instrument.currentPriceEur;
    const unrealizedGainEur =
      curPrice != null && openQty > 1e-9
        ? openQty * curPrice - fifoBasisEur
        : null;

    let holdingLabel: string | null = null;
    if (firstBuyDate) {
      const start = new Date(`${firstBuyDate}T00:00:00Z`);
      const now = new Date();
      const totalMonths =
        (now.getUTCFullYear() - start.getUTCFullYear()) * 12 +
        (now.getUTCMonth() - start.getUTCMonth());
      const yrs = Math.floor(Math.max(0, totalMonths) / 12);
      const mos = Math.max(0, totalMonths) % 12;
      holdingLabel =
        locale === "nl"
          ? `${yrs}j ${mos}m (sinds ${firstBuyDate})`
          : `${yrs}y ${mos}m (since ${firstBuyDate})`;
    }

    return {
      openQty,
      fifoAvgEur,
      gakAvgEur,
      unrealizedGainEur,
      realizedGainEur,
      totalFeesEur,
      totalTobEur,
      holdingLabel,
    };
  }, [data, locale]);

  async function handleSaveOverride(e: React.FormEvent) {
    e.preventDefault();
    if (!isin) return;
    setSavingMeta(true);
    try {
      const terVal = terInput.trim() ? Number(terInput) / 100 : null;
      const res = await finappFetch(`/api/instruments/${encodeURIComponent(isin)}/detail`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sector: sectorInput.trim() || null,
            region: regionInput.trim() || null,
            ter: Number.isFinite(terVal) ? terVal : null,
            isBondMixed: isBondMixedInput,
          }),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          metadata: InstrumentMetadataRecord;
        };
        setData((prev) => (prev ? { ...prev, metadata: json.metadata } : prev));
        setEditingMeta(false);
      }
    } finally {
      setSavingMeta(false);
    }
  }

  if (!isin) return null;

  const isNl = locale === "nl";

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-slate-200 bg-white p-6 shadow-2xl dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-[var(--app-border)]">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-slate-900 dark:text-white">
              {data?.instrument.name ?? isin}
            </h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono">{isin}</span>
              {data?.instrument.ticker && (
                <>
                  <span>·</span>
                  <span className="font-mono">{data.instrument.ticker}</span>
                </>
              )}
              {data?.metadata?.exchange && (
                <>
                  <span>·</span>
                  <span>{data.metadata.exchange}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onSellClick && (
              <button
                type="button"
                onClick={onSellClick}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
              >
                {isNl ? "Verkopen" : "Sell"}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[var(--app-surface-elevated)] dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {loading || !data ? (
          <div className="py-12 text-center text-sm text-slate-500">...</div>
        ) : (
          <div className="mt-5 space-y-6">
            {/* Price & Reynderstaks badge */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-2xl font-bold text-slate-900 dark:text-white">
                  {data.instrument.currentPriceEur != null
                    ? hideAmounts
                      ? "€ ••••"
                      : formatEur(data.instrument.currentPriceEur)
                    : "—"}
                </div>
                {data.instrument.snapshotPrice2025Eur != null && (
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    31/12/2025:{" "}
                    {hideAmounts
                      ? "€ ••••"
                      : formatEur(data.instrument.snapshotPrice2025Eur)}
                  </div>
                )}
              </div>

              {data.metadata?.isBondMixed && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Reynderstaks (obligatie/gemengd)
                </span>
              )}
            </div>

            {attribution && (
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    {isNl ? "FIFO vs. GAK aankoopprijs" : "FIFO vs. Avg (GAK)"}
                  </div>
                  <div className="mt-1 font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {attribution.fifoAvgEur != null
                      ? hideAmounts
                        ? "€ ••••"
                        : formatEur(attribution.fifoAvgEur)
                      : "—"}{" "}
                    <span className="text-[11px] font-normal text-slate-400">
                      /{" "}
                      {attribution.gakAvgEur != null
                        ? hideAmounts
                          ? "€ ••••"
                          : formatEur(attribution.gakAvgEur)
                        : "—"}
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    {isNl ? "Looptijd" : "Holding period"}
                  </div>
                  <div className="mt-1 font-medium text-slate-800 dark:text-slate-200">
                    {attribution.holdingLabel ?? "—"}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    {isNl ? "Ongerealiseerd / Gerealiseerd" : "Unrealized / Realized"}
                  </div>
                  <div className="mt-1 font-mono font-semibold">
                    <span
                      className={
                        (attribution.unrealizedGainEur ?? 0) >= 0
                          ? "text-emerald-400"
                          : "text-rose-400"
                      }
                    >
                      {attribution.unrealizedGainEur != null
                        ? hideAmounts
                          ? "€ ••••"
                          : formatEur(attribution.unrealizedGainEur, { signed: true })
                        : "—"}
                    </span>
                    <span className="mx-1 text-slate-500">/</span>
                    <span
                      className={
                        attribution.realizedGainEur >= 0
                          ? "text-emerald-400"
                          : "text-rose-400"
                      }
                    >
                      {hideAmounts
                        ? "€ ••••"
                        : formatEur(attribution.realizedGainEur, { signed: true })}
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    {isNl ? "Kosten & Beurstaks (TOB)" : "Fees & TOB"}
                  </div>
                  <div className="mt-1 font-mono text-rose-400">
                    {hideAmounts
                      ? "€ ••••"
                      : `${formatEur(attribution.totalFeesEur)} + ${formatEur(attribution.totalTobEur)} TOB`}
                  </div>
                </div>
              </div>
            )}

            {/* Price Chart */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {isNl ? "Koersverloop (EUR)" : "Price history (EUR)"}
                </span>
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
                  {(["1M", "1J", "MAX"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRange(r)}
                      className={`rounded-md px-2 py-0.5 font-medium ${
                        range === r
                          ? "bg-blue-600 text-white"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
              {chartSeries.length > 1 ? (
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartSeries}>
                      <XAxis dataKey="date" hide />
                      <YAxis domain={["auto", "auto"]} hide />
                      <Tooltip
                        cursor={{
                          stroke: "#94a3b8",
                          strokeOpacity: 0.45,
                          strokeWidth: 1,
                        }}
                        content={
                          <SeriesChartTooltip
                            formatLabel={(label) =>
                              formatChartTooltipDate(label, locale)
                            }
                            formatValue={(v) =>
                              hideAmounts ? "€ ••••" : formatEur(v)
                            }
                          />
                        }
                      />
                      <Area
                        type="monotone"
                        dataKey="closeEur"
                        stroke="#3b82f6"
                        fill="#3b82f6"
                        fillOpacity={0.15}
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="py-8 text-center text-xs text-slate-500">
                  {isNl
                    ? "Geen koershistoriek gecached. Klik op 'Vernieuwen' op het overzicht."
                    : "No cached price history yet. Click Refresh on Overview."}
                </div>
              )}
            </div>

            {/* Key Stats & Override */}
            <div className="rounded-xl border border-slate-200 p-4 dark:border-[var(--app-border)]">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {isNl ? "Kenmerken & ETF doorkijk" : "Fundamentals & ETF Look-Through"}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingMeta((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-[var(--app-accent-text)]"
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  <span>{isNl ? "Overschrijven" : "Override"}</span>
                </button>
              </div>

              {editingMeta ? (
                <form onSubmit={handleSaveOverride} className="mt-3 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-500">
                        {isNl ? "Sector" : "Sector"}
                      </label>
                      <input
                        type="text"
                        value={sectorInput}
                        onChange={(e) => setSectorInput(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500">
                        {isNl ? "Regio" : "Region"}
                      </label>
                      <input
                        type="text"
                        value={regionInput}
                        onChange={(e) => setRegionInput(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500">
                        TER (%)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={terInput}
                        onChange={(e) => setTerInput(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                      />
                    </div>
                    <label className="flex items-center gap-2 pt-4 text-xs text-slate-600 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={isBondMixedInput}
                        onChange={(e) => setIsBondMixedInput(e.target.checked)}
                      />
                      Reynderstaks (&gt;10% obligaties)
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={savingMeta}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{isNl ? "Opslaan" : "Save"}</span>
                  </button>
                </form>
              ) : (
                <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                  <div>
                    <div className="text-slate-400">Sector</div>
                    <div className="font-medium text-slate-800 dark:text-slate-200">
                      {data.metadata?.sector ?? "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">
                      {isNl ? "Regio" : "Region"}
                    </div>
                    <div className="font-medium text-slate-800 dark:text-slate-200">
                      {data.metadata?.region ?? "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">P/E</div>
                    <div className="font-medium text-slate-800 dark:text-slate-200">
                      {data.metadata?.peRatio != null
                        ? data.metadata.peRatio.toFixed(1)
                        : "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">TER</div>
                    <div className="font-medium text-slate-800 dark:text-slate-200">
                      {data.metadata?.ter != null
                        ? formatPercent(data.metadata.ter * 100, 2)
                        : "—"}
                    </div>
                  </div>
                </div>
              )}

              {data.metadata && data.metadata.holdings.length > 0 && (
                <div className="mt-4 border-t border-slate-200 pt-3 dark:border-[var(--app-border)]">
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Top {data.metadata.holdings.length}{" "}
                    {isNl ? "onderliggende posities" : "underlying holdings"}
                  </div>
                  <div className="space-y-1.5">
                    {data.metadata.holdings.map((h) => (
                      <div
                        key={h.name}
                        className="flex items-center justify-between text-xs"
                      >
                        <span className="truncate text-slate-700 dark:text-slate-300">
                          {h.name}
                        </span>
                        <span className="font-mono text-slate-500">
                          {h.weightPct.toFixed(2)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Transactions */}
            <div className="rounded-xl border border-slate-200 p-4 dark:border-[var(--app-border)]">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {isNl ? "Transacties" : "Transactions"} ({data.transactions.length})
              </h3>
              <div className="mt-2 divide-y divide-slate-200 text-xs dark:divide-slate-800">
                {data.transactions.slice(0, 8).map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between py-2"
                  >
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {tx.type}
                      </span>{" "}
                      <span className="text-slate-500">{tx.date}</span>
                    </div>
                    <div className="text-right font-mono text-slate-700 dark:text-slate-300">
                      {tx.quantity} ×{" "}
                      {hideAmounts ? "€ ••••" : formatEur(tx.unitPriceEur)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Related News */}
            {data.news.length > 0 && (
              <div className="rounded-xl border border-slate-200 p-4 dark:border-[var(--app-border)]">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <Newspaper className="h-3.5 w-3.5" />
                  <span>{isNl ? "Nieuws" : "News"}</span>
                </h3>
                <div className="mt-2 space-y-2">
                  {data.news.map((item) => (
                    <a
                      key={item.link}
                      href={item.link}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-start justify-between gap-2 rounded-lg p-1.5 text-xs transition hover:bg-slate-100 dark:hover:bg-[var(--app-surface-elevated)]"
                    >
                      <div>
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {item.source}
                        </div>
                      </div>
                      <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
