"use client";

import React, { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ScreenerStockDetail } from "@product/contracts";

type StatementTab = "income" | "cashflow" | "balance";

function currencySymbol(currency: string): string {
  switch (currency) {
    case "EUR":
      return "€";
    case "USD":
      return "$";
    case "GBP":
      return "£";
    default:
      return `${currency} `;
  }
}

function formatCompact(value: number | null, currency?: string): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  const prefix = currency ? currencySymbol(currency) : "";
  if (abs >= 1e12) return `${sign}${prefix}${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}${prefix}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${prefix}${(abs / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${sign}${prefix}${(abs / 1e3).toFixed(1)}K`;
  return `${sign}${prefix}${abs.toFixed(0)}`;
}

function formatPrice(value: number | null, currency: string, isNl: boolean): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const formatted = new Intl.NumberFormat(isNl ? "nl-BE" : "en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
  return `${currencySymbol(currency)}${formatted}`;
}

function badgeTone(tone: "good" | "warn" | "bad" | "neutral"): string {
  switch (tone) {
    case "good":
      return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
    case "warn":
      return "bg-amber-500/15 text-amber-700 dark:text-amber-300";
    case "bad":
      return "bg-rose-500/15 text-rose-700 dark:text-rose-300";
    case "neutral":
      return "bg-slate-500/15 text-slate-600 dark:text-slate-300";
  }
}

export function StockFundamentalsSection({
  detail,
  isNl,
}: {
  detail: ScreenerStockDetail;
  isNl: boolean;
}) {
  const [statementTab, setStatementTab] = useState<StatementTab>("income");
  const currency = detail.currency;

  // Plain-English health cards
  const healthCards: Array<{
    title: string;
    value: string;
    badge?: { label: string; tone: "good" | "warn" | "bad" | "neutral" };
    explanation: string;
  }> = [
    {
      title: isNl ? "Netto winstmarge" : "Net Profit Margin",
      value:
        detail.profitMarginsPct !== null ? `${detail.profitMarginsPct.toFixed(1)}%` : "—",
      badge:
        detail.profitMarginsPct === null
          ? undefined
          : detail.profitMarginsPct >= 15
            ? { label: isNl ? "Sterk" : "Strong", tone: "good" }
            : detail.profitMarginsPct >= 5
              ? { label: isNl ? "Gezond" : "Healthy", tone: "neutral" }
              : { label: isNl ? "Krap" : "Thin", tone: "warn" },
      explanation: isNl
        ? "Hoeveel procent van elke euro omzet als nettowinst overblijft."
        : "How much of every dollar in sales the company keeps as net profit.",
    },
    {
      title: isNl ? "Operationele marge" : "Operating Margin",
      value:
        detail.operatingMarginsPct !== null
          ? `${detail.operatingMarginsPct.toFixed(1)}%`
          : "—",
      badge:
        detail.operatingMarginsPct === null
          ? undefined
          : detail.operatingMarginsPct >= 20
            ? { label: isNl ? "Hoog" : "High", tone: "good" }
            : detail.operatingMarginsPct >= 8
              ? { label: isNl ? "Stabiel" : "Solid", tone: "neutral" }
              : { label: isNl ? "Laag" : "Low", tone: "warn" },
      explanation: isNl
        ? "Winstgevendheid uit kernactiviteiten vóór rente en belastingen."
        : "Core business profitability before interest and taxes.",
    },
    {
      title: "Return on Equity (ROE)",
      value:
        detail.returnOnEquityPct !== null
          ? `${detail.returnOnEquityPct.toFixed(1)}%`
          : "—",
      badge:
        detail.returnOnEquityPct === null
          ? undefined
          : detail.returnOnEquityPct >= 15
            ? { label: isNl ? "Efficiënt" : "Efficient", tone: "good" }
            : detail.returnOnEquityPct >= 8
              ? { label: isNl ? "Gemiddeld" : "Moderate", tone: "neutral" }
              : { label: isNl ? "Zwak" : "Weak", tone: "warn" },
      explanation: isNl
        ? "Hoeveel rendement het bedrijf genereert op het eigen vermogen van aandeelhouders."
        : "How effectively management generates profit from shareholders' equity.",
    },
    {
      title: isNl ? "Schuld / Eigen vermogen" : "Debt to Equity",
      value: detail.debtToEquity !== null ? `${detail.debtToEquity.toFixed(1)}%` : "—",
      badge:
        detail.debtToEquity === null
          ? undefined
          : detail.debtToEquity <= 60
            ? { label: isNl ? "Laag risico" : "Conservative", tone: "good" }
            : detail.debtToEquity <= 150
              ? { label: isNl ? "Beheersbaar" : "Moderate", tone: "neutral" }
              : { label: isNl ? "Hoge schuld" : "High Debt", tone: "bad" },
      explanation: isNl
        ? "Verhouding tussen totale schulden en het eigen vermogen."
        : "Compares total debt against shareholders' equity to gauge financial leverage.",
    },
    {
      title: "Current Ratio",
      value: detail.currentRatio !== null ? `${detail.currentRatio.toFixed(2)}x` : "—",
      badge:
        detail.currentRatio === null
          ? undefined
          : detail.currentRatio >= 1.5
            ? { label: isNl ? "Liquide" : "Healthy", tone: "good" }
            : detail.currentRatio >= 1.0
              ? { label: isNl ? "Voldoende" : "Adequate", tone: "neutral" }
              : { label: isNl ? "Krap" : "Tight", tone: "warn" },
      explanation: isNl
        ? "Kortetermijnactiva gedeeld door kortetermijnschulden (>1 betekent voldoende buffer)."
        : "Short-term assets divided by short-term liabilities (>1x covers near-term bills).",
    },
    {
      title: isNl ? "Omzetgroei (YoY)" : "Revenue Growth (YoY)",
      value:
        detail.revenueGrowthPct !== null
          ? `${detail.revenueGrowthPct >= 0 ? "+" : ""}${detail.revenueGrowthPct.toFixed(1)}%`
          : "—",
      badge:
        detail.revenueGrowthPct === null
          ? undefined
          : detail.revenueGrowthPct >= 10
            ? { label: isNl ? "Groeiend" : "Growing", tone: "good" }
            : detail.revenueGrowthPct >= 0
              ? { label: isNl ? "Stabiel" : "Steady", tone: "neutral" }
              : { label: isNl ? "Krimp" : "Declining", tone: "bad" },
      explanation: isNl
        ? "Jaar-op-jaar verandering van de totale omzet."
        : "Year-over-year pace at which top-line sales are expanding or contracting.",
    },
  ];

  // Analyst consensus breakdown
  const ac = detail.analystConsensus;
  const totalRatings = ac
    ? ac.strongBuy + ac.buy + ac.hold + ac.sell + ac.strongSell
    : 0;

  const upsidePct =
    ac?.targetMean && detail.price && detail.price > 0
      ? ((ac.targetMean - detail.price) / detail.price) * 100
      : null;

  return (
    <div className="space-y-6">
      {/* Plain-English Financial Health */}
      <div
        className="rounded-xl border p-5 space-y-4"
        style={{
          backgroundColor: "var(--app-surface)",
          borderColor: "var(--app-border)",
        }}
      >
        <div>
          <h2 className="text-sm font-semibold" style={{ color: "var(--app-text)" }}>
            {isNl
              ? "Financiële gezondheid in gewone taal"
              : "Plain-English Financial Health"}
          </h2>
          <p className="mt-0.5 text-xs" style={{ color: "var(--app-text-muted)" }}>
            {isNl
              ? "Winstgevendheid, schuldenlast en groei met directe duiding."
              : "Profitability, balance-sheet strength, and growth with clear context."}
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {healthCards.map((card) => (
            <div
              key={card.title}
              className="rounded-lg border p-3.5 space-y-1.5"
              style={{
                borderColor: "var(--app-border)",
                backgroundColor: "var(--app-bg)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium" style={{ color: "var(--app-text-muted)" }}>
                  {card.title}
                </span>
                {card.badge && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${badgeTone(card.badge.tone)}`}
                  >
                    {card.badge.label}
                  </span>
                )}
              </div>
              <div
                className="text-xl font-bold tabular-nums"
                style={{ color: "var(--app-text)" }}
              >
                {card.value}
              </div>
              <p className="text-[11px] leading-relaxed" style={{ color: "var(--app-text-muted)" }}>
                {card.explanation}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Multi-Year Financial Statements Charts */}
      {detail.annualFinancials.length > 0 && (
        <div
          className="rounded-xl border p-5 space-y-4"
          style={{
            backgroundColor: "var(--app-surface)",
            borderColor: "var(--app-border)",
          }}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold" style={{ color: "var(--app-text)" }}>
                {isNl ? "Jaarlijkse financiële resultaten" : "Annual Financial Statements"}
              </h2>
              <p className="text-xs" style={{ color: "var(--app-text-muted)" }}>
                {isNl
                  ? "Meerjarige evolutie van omzet, winst, kasstroom en balans."
                  : "Multi-year trend across Income Statement, Cash Flow, and Balance Sheet."}
              </p>
            </div>

            <div
              className="inline-flex overflow-hidden rounded-lg border"
              style={{ borderColor: "var(--app-border)" }}
            >
              {(
                [
                  { id: "income", label: isNl ? "Resultaten" : "Income Statement" },
                  { id: "cashflow", label: isNl ? "Kasstroom" : "Cash Flow" },
                  { id: "balance", label: isNl ? "Balans" : "Balance Sheet" },
                ] as const
              ).map((tab) => {
                const active = statementTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatementTab(tab.id)}
                    className={`px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                        : "hover:bg-black/5 dark:hover:bg-white/5"
                    }`}
                    style={active ? undefined : { color: "var(--app-text)" }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={detail.annualFinancials}>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.14} vertical={false} />
                <XAxis
                  dataKey="year"
                  tick={{ fontSize: 11, fill: "currentColor", opacity: 0.7 }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v: number) => formatCompact(v, currency)}
                  tick={{ fontSize: 11, fill: "currentColor", opacity: 0.7 }}
                  tickLine={false}
                  width={68}
                />
                <Tooltip
                  formatter={(value, name) => [
                    formatCompact(typeof value === "number" ? value : Number(value), currency),
                    String(name),
                  ]}
                  contentStyle={{
                    backgroundColor: "var(--app-surface)",
                    borderColor: "var(--app-border)",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />

                {statementTab === "income" && (
                  <>
                    <Bar
                      dataKey="revenue"
                      name={isNl ? "Omzet" : "Revenue"}
                      fill="#3b82f6"
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="operatingIncome"
                      name={isNl ? "Operationele winst" : "Operating Income"}
                      fill="#8b5cf6"
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="netIncome"
                      name={isNl ? "Nettowinst" : "Net Income"}
                      fill="#10b981"
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    />
                  </>
                )}

                {statementTab === "cashflow" && (
                  <>
                    <Bar
                      dataKey="operatingCashFlow"
                      name={isNl ? "Operationele kasstroom" : "Operating Cash Flow"}
                      fill="#3b82f6"
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="freeCashFlow"
                      name="Free Cash Flow"
                      fill="#10b981"
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    />
                  </>
                )}

                {statementTab === "balance" && (
                  <>
                    <Bar
                      dataKey="cash"
                      name={isNl ? "Cash & equivalenten" : "Cash & Equivalents"}
                      fill="#10b981"
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="debt"
                      name={isNl ? "Totale schuld" : "Total Debt"}
                      fill="#f59e0b"
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    />
                  </>
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Analyst Consensus & Ownership */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Analyst Consensus & Price Targets */}
        {ac && (
          <div
            className="rounded-xl border p-5 space-y-4"
            style={{
              backgroundColor: "var(--app-surface)",
              borderColor: "var(--app-border)",
            }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold" style={{ color: "var(--app-text)" }}>
                {isNl ? "Analistenconsensus & Koersdoelen" : "Analyst Consensus & Price Targets"}
              </h2>
              {ac.recommendationKey && (
                <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-bold uppercase text-emerald-700 dark:text-emerald-300">
                  {ac.recommendationKey.replace(/_/g, " ")}
                </span>
              )}
            </div>

            {totalRatings > 0 && (
              <div className="space-y-2">
                <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="bg-emerald-600"
                    style={{ width: `${(ac.strongBuy / totalRatings) * 100}%` }}
                    title={`Strong Buy: ${ac.strongBuy}`}
                  />
                  <div
                    className="bg-emerald-400"
                    style={{ width: `${(ac.buy / totalRatings) * 100}%` }}
                    title={`Buy: ${ac.buy}`}
                  />
                  <div
                    className="bg-amber-400"
                    style={{ width: `${(ac.hold / totalRatings) * 100}%` }}
                    title={`Hold: ${ac.hold}`}
                  />
                  <div
                    className="bg-rose-400"
                    style={{ width: `${(ac.sell / totalRatings) * 100}%` }}
                    title={`Sell: ${ac.sell}`}
                  />
                  <div
                    className="bg-rose-600"
                    style={{ width: `${(ac.strongSell / totalRatings) * 100}%` }}
                    title={`Strong Sell: ${ac.strongSell}`}
                  />
                </div>
                <div
                  className="flex flex-wrap justify-between gap-2 text-[11px]"
                  style={{ color: "var(--app-text-muted)" }}
                >
                  <span>Strong Buy: {ac.strongBuy}</span>
                  <span>Buy: {ac.buy}</span>
                  <span>Hold: {ac.hold}</span>
                  <span>Sell: {ac.sell + ac.strongSell}</span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-3 pt-1">
              <div
                className="rounded-lg border p-3"
                style={{ borderColor: "var(--app-border)", backgroundColor: "var(--app-bg)" }}
              >
                <div className="text-[11px]" style={{ color: "var(--app-text-muted)" }}>
                  {isNl ? "Laagste doel" : "Low Target"}
                </div>
                <div className="mt-1 text-sm font-semibold tabular-nums" style={{ color: "var(--app-text)" }}>
                  {formatPrice(ac.targetLow, currency, isNl)}
                </div>
              </div>
              <div
                className="rounded-lg border p-3"
                style={{ borderColor: "var(--app-border)", backgroundColor: "var(--app-bg)" }}
              >
                <div className="text-[11px]" style={{ color: "var(--app-text-muted)" }}>
                  {isNl ? "Gem. koersdoel" : "Mean Target"}
                </div>
                <div className="mt-1 text-sm font-bold tabular-nums" style={{ color: "var(--app-text)" }}>
                  {formatPrice(ac.targetMean, currency, isNl)}
                </div>
                {upsidePct !== null && (
                  <div
                    className={`text-[11px] font-semibold ${
                      upsidePct >= 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {upsidePct >= 0 ? "+" : ""}
                    {upsidePct.toFixed(1)}%
                  </div>
                )}
              </div>
              <div
                className="rounded-lg border p-3"
                style={{ borderColor: "var(--app-border)", backgroundColor: "var(--app-bg)" }}
              >
                <div className="text-[11px]" style={{ color: "var(--app-text-muted)" }}>
                  {isNl ? "Hoogste doel" : "High Target"}
                </div>
                <div className="mt-1 text-sm font-semibold tabular-nums" style={{ color: "var(--app-text)" }}>
                  {formatPrice(ac.targetHigh, currency, isNl)}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Ownership & Insider Activity */}
        <div
          className="rounded-xl border p-5 space-y-4"
          style={{
            backgroundColor: "var(--app-surface)",
            borderColor: "var(--app-border)",
          }}
        >
          <h2 className="text-sm font-semibold" style={{ color: "var(--app-text)" }}>
            {isNl ? "Eigendom & Insider-transacties" : "Ownership & Insider Activity"}
          </h2>

          {detail.ownership && (
            <div className="grid grid-cols-2 gap-3">
              <div
                className="rounded-lg border p-3"
                style={{ borderColor: "var(--app-border)", backgroundColor: "var(--app-bg)" }}
              >
                <div className="text-xs" style={{ color: "var(--app-text-muted)" }}>
                  {isNl ? "Institutioneel" : "Institutional Ownership"}
                </div>
                <div className="mt-1 text-lg font-bold tabular-nums" style={{ color: "var(--app-text)" }}>
                  {detail.ownership.institutionsPct !== null
                    ? `${detail.ownership.institutionsPct.toFixed(1)}%`
                    : "—"}
                </div>
                {detail.ownership.institutionsCount !== null && (
                  <div className="text-[11px]" style={{ color: "var(--app-text-muted)" }}>
                    {detail.ownership.institutionsCount.toLocaleString()}{" "}
                    {isNl ? "instellingen" : "institutions"}
                  </div>
                )}
              </div>
              <div
                className="rounded-lg border p-3"
                style={{ borderColor: "var(--app-border)", backgroundColor: "var(--app-bg)" }}
              >
                <div className="text-xs" style={{ color: "var(--app-text-muted)" }}>
                  {isNl ? "Insiders" : "Insider Ownership"}
                </div>
                <div className="mt-1 text-lg font-bold tabular-nums" style={{ color: "var(--app-text)" }}>
                  {detail.ownership.insidersPct !== null
                    ? `${detail.ownership.insidersPct.toFixed(2)}%`
                    : "—"}
                </div>
              </div>
            </div>
          )}

          {detail.insiderTransactions.length > 0 ? (
            <div className="max-h-52 overflow-y-auto rounded-lg border" style={{ borderColor: "var(--app-border)" }}>
              <table className="w-full text-xs">
                <thead>
                  <tr
                    className="border-b text-left"
                    style={{
                      borderColor: "var(--app-border)",
                      backgroundColor: "var(--app-bg)",
                      color: "var(--app-text-muted)",
                    }}
                  >
                    <th className="px-3 py-2">{isNl ? "Naam" : "Insider"}</th>
                    <th className="px-3 py-2">{isNl ? "Datum" : "Date"}</th>
                    <th className="px-3 py-2 text-right">{isNl ? "Waarde" : "Value"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: "var(--app-border)" }}>
                  {detail.insiderTransactions.slice(0, 6).map((tx, idx) => (
                    <tr key={`${tx.filerName}-${tx.date}-${idx}`}>
                      <td className="px-3 py-2">
                        <div className="font-medium" style={{ color: "var(--app-text)" }}>
                          {tx.filerName}
                        </div>
                        <div className="text-[10px]" style={{ color: "var(--app-text-muted)" }}>
                          {tx.filerRelation ?? tx.transactionText}
                        </div>
                      </td>
                      <td className="px-3 py-2 tabular-nums" style={{ color: "var(--app-text-muted)" }}>
                        {tx.date ?? "—"}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums font-medium" style={{ color: "var(--app-text)" }}>
                        {formatCompact(tx.value, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-xs" style={{ color: "var(--app-text-muted)" }}>
              {isNl
                ? "Geen recente insider-transacties gerapporteerd."
                : "No recent insider transactions reported."}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
