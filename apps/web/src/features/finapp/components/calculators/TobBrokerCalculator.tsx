"use client";

import React, { useMemo, useState } from "react";
import { estimateSingleLegFriction } from "@product/core";
import {
  DEFAULT_BROKER_FEE_SCHEDULES,
  formatEur,
  type BrokerType,
} from "@product/contracts";
import {
  CalculatorExplainLayout,
  type CalculatorExplanation,
} from "./CalculatorExplainPane";

const TOB_TIERS = [
  { id: "etf", rate: 0.0012, cap: 1300, nl: "0,12% — EU-geregistreerde ETF (max €1.300)", en: "0.12% — EU-registered ETF (cap €1,300)" },
  { id: "stock", rate: 0.0035, cap: 1600, nl: "0,35% — Aandelen & overige ETFs (max €1.600)", en: "0.35% — Stocks & other ETFs (cap €1,600)" },
  { id: "cap", rate: 0.0132, cap: 4000, nl: "1,32% — Kapitalisatiefonds in BE (max €4.000)", en: "1.32% — Accumulating fund registered in BE (cap €4,000)" },
] as const;

const BROKERS: Array<{ id: BrokerType; label: string }> = [
  { id: "DEGIRO", label: "DEGIRO" },
  { id: "BOLERO", label: "Bolero" },
  { id: "SAXO", label: "Saxo" },
  { id: "FIDELITY", label: "Fidelity" },
];

export function TobBrokerCalculator({ isNl }: { isNl: boolean }) {
  const [amount, setAmount] = useState("1000");
  const [tierId, setTierId] = useState<(typeof TOB_TIERS)[number]["id"]>("etf");
  const [currency, setCurrency] = useState<"EUR" | "USD">("EUR");
  const [tradesPerYear, setTradesPerYear] = useState("12");

  const rows = useMemo(() => {
    const tradeValueEur = Math.max(0, Number(amount) || 0);
    const tier = TOB_TIERS.find((t) => t.id === tierId) ?? TOB_TIERS[0];
    const trades = Math.max(1, Math.round(Number(tradesPerYear) || 1));

    return BROKERS.map((b) => {
      const leg = estimateSingleLegFriction({
        tradeValueEur,
        feeSchedule: DEFAULT_BROKER_FEE_SCHEDULES[b.id],
        tobRate: tier.rate,
        tobCapEur: tier.cap,
        currency,
      });
      const annualTotal = leg.totalEur * trades;
      const pct = tradeValueEur > 0 ? (leg.totalEur / tradeValueEur) * 100 : 0;
      return {
        ...b,
        ...leg,
        annualTotal,
        pct,
      };
    }).sort((a, b) => a.totalEur - b.totalEur);
  }, [amount, tierId, currency, tradesPerYear]);

  const inputCls =
    "w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm tabular-nums dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]";

  const activeTier = TOB_TIERS.find((t) => t.id === tierId) ?? TOB_TIERS[0];
  const cheapest = rows[0];
  const priciest = rows[rows.length - 1];
  const tradeValueEur = Math.max(0, Number(amount) || 0);
  const tradesCount = Math.max(1, Math.round(Number(tradesPerYear) || 1));

  const explanation: CalculatorExplanation = {
    summary: cheapest && priciest
      ? isNl
        ? `Voor een order van ${formatEur(tradeValueEur)} is ${cheapest.label} het voordeligst (${formatEur(cheapest.totalEur)} per order), ${formatEur(priciest.annualTotal - cheapest.annualTotal)}/jaar goedkoper dan ${priciest.label}.`
        : `For a ${formatEur(tradeValueEur)} order, ${cheapest.label} is cheapest (${formatEur(cheapest.totalEur)} per trade), saving ${formatEur(priciest.annualTotal - cheapest.annualTotal)}/year vs ${priciest.label}.`
      : "",
    inputs: [
      {
        label: isNl ? "Orderbedrag" : "Order size",
        value: formatEur(tradeValueEur),
        detail: `${tradesCount}× ${isNl ? "per jaar" : "per year"} (${currency})`,
      },
      {
        label: isNl ? "TOB-tarief" : "TOB rate",
        value: `${(activeTier.rate * 100).toFixed(2)}%`,
        detail: isNl
          ? `Plafond: ${formatEur(activeTier.cap)} per transactie`
          : `Cap: ${formatEur(activeTier.cap)} per transaction`,
      },
    ],
    calculations: rows.map((r) => ({
      label: r.label,
      value: formatEur(r.totalEur),
      detail: `${isNl ? "TOB" : "TOB"} ${formatEur(r.tobEur)} + ${isNl ? "loon" : "fee"} ${formatEur(r.brokerageEur)} + FX ${formatEur(r.fxFeeEur)} (${formatEur(r.annualTotal)}/${isNl ? "jr" : "yr"})`,
    })),
    note: isNl
      ? "Belgische beurstaks (TOB) is voor elke broker identiek; het verschil zit in het makelaarsloon en eventuele FX-kosten."
      : "Belgian TOB tax is identical across brokers; the cost difference comes from brokerage commissions and FX fees.",
  };

  return (
    <CalculatorExplainLayout isNl={isNl} explanation={explanation}>
      <div className="space-y-6">
      <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-4 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
        <div>
          <label className="mb-1 block text-xs text-slate-500">
            {isNl ? "Orderbedrag (€)" : "Order size (€)"}
          </label>
          <input
            type="number"
            min="0"
            step="50"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={inputCls}
          />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs text-slate-500">
            {isNl ? "TOB-tarief (Beurstaks)" : "TOB tier"}
          </label>
          <select
            value={tierId}
            onChange={(e) =>
              setTierId(e.target.value as (typeof TOB_TIERS)[number]["id"])
            }
            className={inputCls}
          >
            {TOB_TIERS.map((t) => (
              <option key={t.id} value={t.id}>
                {isNl ? t.nl : t.en}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-xs text-slate-500">
              {isNl ? "Valuta" : "Currency"}
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as "EUR" | "USD")}
              className={inputCls}
            >
              <option value="EUR">EUR</option>
              <option value="USD">USD</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">
              {isNl ? "Orders / jaar" : "Trades / yr"}
            </label>
            <input
              type="number"
              min="1"
              max="365"
              value={tradesPerYear}
              onChange={(e) => setTradesPerYear(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {rows.map((r, idx) => (
          <div
            key={r.id}
            className={`rounded-xl border p-5 space-y-3 ${
              idx === 0
                ? "border-emerald-500/40 bg-emerald-500/5"
                : "border-slate-200 bg-white dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">{r.label}</span>
              {idx === 0 && (
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-500">
                  {isNl ? "Goedkoopst" : "Lowest cost"}
                </span>
              )}
            </div>
            <div className="space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between text-slate-500">
                <span>TOB</span>
                <span>{formatEur(r.tobEur)}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>{isNl ? "Makelaarsloon" : "Brokerage"}</span>
                <span>{formatEur(r.brokerageEur)}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>{isNl ? "Wisselkoerskost" : "FX fee"}</span>
                <span>{formatEur(r.fxFeeEur)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 font-semibold dark:border-[var(--app-border)]">
                <span>{isNl ? "Per order" : "Per trade"}</span>
                <span>
                  {formatEur(r.totalEur)} ({r.pct.toFixed(2)}%)
                </span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>{isNl ? "Jaarlijks totaal" : "Annual total"}</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {formatEur(r.annualTotal)}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
      </div>
    </CalculatorExplainLayout>
  );
}
