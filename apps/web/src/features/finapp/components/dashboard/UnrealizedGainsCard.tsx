"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import { formatEur } from "@product/contracts";
import type { DashboardUnrealizedHoldingRow } from "@/features/finapp/lib/serviceTypes";

interface UnrealizedGainsCardProps {
  heading: string;
  subtitle: string;
  emptyText: string;
  snapshotFootnote: string;
  totalCurrentValueEur: number;
  totalUnrealizedGainEur: number;
  gainAboveRemainingExemptionEur: number;
  estimatedTaxEur: number;
  hasMissingPrices: boolean;
  hasAnySnapshotBasis: boolean;
  holdings: DashboardUnrealizedHoldingRow[];
  banner?: React.ReactNode;
}

export function UnrealizedGainsCard({
  heading,
  subtitle,
  emptyText,
  snapshotFootnote,
  totalCurrentValueEur,
  totalUnrealizedGainEur,
  gainAboveRemainingExemptionEur,
  estimatedTaxEur,
  hasMissingPrices,
  hasAnySnapshotBasis,
  holdings,
  banner,
}: UnrealizedGainsCardProps) {
  const { locale } = useApp();
  const isNl = locale === "nl";
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const todayLabel = new Intl.DateTimeFormat(isNl ? "nl-BE" : "en-CA", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date());
  const totalBasisSumEur = holdings.reduce(
    (sum, h) => sum + h.attributedQuantity * h.basisUnitPriceEur,
    0
  );

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
      <div className="px-6 pt-5 pb-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          {heading}
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          {subtitle}
        </p>

        {/* Clean 3-column summary metrics strip */}
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {isNl ? "Openstaande meerwaarde" : "Unrealized Gain"}
            </div>
            <div
              className={`mt-1 text-xl font-semibold ${
                totalUnrealizedGainEur > 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : totalUnrealizedGainEur < 0
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-slate-900 dark:text-slate-100"
              }`}
            >
              {formatEur(totalUnrealizedGainEur, { signed: true })}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {isNl
                ? "Na je resterende vrijstelling"
                : "Above Remaining Exemption"}
            </div>
            <div className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
              {formatEur(gainAboveRemainingExemptionEur)}{" "}
              <span className="text-sm font-medium text-slate-500 dark:text-slate-300">
                {isNl ? "belastbaar" : "taxable"}
              </span>
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {isNl ? "Meerwaardebelasting" : "Estimated 10% Tax"}
            </div>
            <div
              className={`mt-1 text-lg font-semibold ${
                estimatedTaxEur > 0
                  ? "text-amber-500 dark:text-amber-300"
                  : "text-slate-900 dark:text-slate-100"
              }`}
            >
              {formatEur(estimatedTaxEur)}
            </div>
          </div>
        </div>
      </div>

      {holdings.length === 0 ? (
        <div className="px-6 py-10 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {emptyText}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto px-6 pb-4 pt-2">
          <table className="w-full min-w-[540px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/80 text-[11px] font-medium text-slate-400 dark:border-[var(--app-border)]">
                <th className="py-2.5 pr-4 text-left">
                  {isNl ? "Positie" : "Position"}
                </th>
                <th className="py-2.5 px-3 text-right">
                  {isNl ? "Basis (31/12/2025)" : "Basis (2025-12-31)"}
                </th>
                <th className="py-2.5 px-3 text-right">
                  {isNl
                    ? `Huidige waarde (${todayLabel})`
                    : `Current value (${todayLabel})`}
                </th>
                <th className="py-2.5 pl-3 text-right">
                  {isNl ? "Meerwaarde" : "Unrealized Gain"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
              {holdings.map((h) => {
                const rowKey = `${h.accountId}::${h.isin}`;
                const totalBasisEur = h.attributedQuantity * h.basisUnitPriceEur;
                const isExpanded = expandedKey === rowKey;
                const snapVal = h.pre2026SnapshotTotalEur ?? totalBasisEur;
                const origVal = h.attributedHistoricalCostEur;
                const curVal = h.attributedCurrentValueEur;

                return (
                  <React.Fragment key={rowKey}>
                    <tr
                      onClick={() =>
                        setExpandedKey(isExpanded ? null : rowKey)
                      }
                      className="cursor-pointer transition-colors hover:bg-slate-50/70 dark:hover:bg-[var(--app-surface-elevated)]"
                    >
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-1.5 font-semibold uppercase tracking-wide text-slate-900 dark:text-slate-100">
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          )}
                          <span>{h.instrumentName}</span>
                        </div>
                        {h.pre2026OrigAboveSnapshot && (
                          <div className="mt-1 pl-5">
                            <span className="inline-flex items-center rounded border border-violet-500/30 bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-medium text-violet-300">
                              {isNl
                                ? "Aankoop > 31/12/2025 · 2030-uitzondering"
                                : "Paid > 2025-12-31 · 2030 exception"}
                            </span>
                          </div>
                        )}
                        {h.missingSnapshotPrice && (
                          <div className="mt-0.5 pl-5 text-[11px] text-amber-500">
                            {isNl
                              ? "Slotkoers 31/12/2025 ontbreekt"
                              : "Missing 2025 Snapshot"}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatEur(totalBasisEur)}
                        <span
                          className={`ml-0.5 inline-block w-2 text-left font-semibold ${
                            h.usesSnapshotPrice
                              ? "text-amber-400"
                              : "text-transparent"
                          }`}
                          title={
                            h.usesSnapshotPrice
                              ? isNl
                                ? "Slotkoers op 31/12/2025"
                                : "2025-12-31 Snapshot Price"
                              : undefined
                          }
                        >
                          *
                        </span>
                      </td>
                      <td className="whitespace-nowrap py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {curVal !== null ? (
                          formatEur(curVal)
                        ) : (
                          <span className="text-amber-400">
                            {isNl ? "Koers ontbreekt" : "Missing price"}
                          </span>
                        )}
                      </td>
                      <td
                        className={`whitespace-nowrap py-3 pl-3 text-right font-mono font-semibold tabular-nums ${
                          h.attributedUnrealizedGainEur === null
                            ? "text-slate-500"
                            : h.attributedUnrealizedGainEur > 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : h.attributedUnrealizedGainEur < 0
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-slate-500"
                        }`}
                      >
                        {h.attributedUnrealizedGainEur !== null
                          ? formatEur(h.attributedUnrealizedGainEur, {
                              signed: true,
                            })
                          : "—"}
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-slate-50/70 dark:bg-[var(--app-surface-alt)]">
                        <td colSpan={4} className="px-5 py-3.5">
                          <div className="grid gap-3 sm:grid-cols-3 text-xs tabular-nums">
                            <div className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
                              <div className="text-[11px] text-slate-400">
                                {isNl
                                  ? "Echt betaald (aankoopprijs)"
                                  : "Actually paid (historical)"}
                              </div>
                              <div className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-slate-100">
                                {formatEur(origVal)}
                              </div>
                            </div>
                            <div className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
                              <div className="text-[11px] text-slate-400">
                                {isNl
                                  ? "Fotomoment 31/12/2025"
                                  : "Snapshot 2025-12-31"}
                              </div>
                              <div className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-slate-100">
                                {formatEur(snapVal)}
                              </div>
                            </div>
                            <div className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
                              <div className="text-[11px] text-slate-400">
                                {isNl ? "Huidige waarde" : "Current value"}
                              </div>
                              <div className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-slate-100">
                                {curVal !== null ? formatEur(curVal) : "—"}
                              </div>
                            </div>
                          </div>

                          {curVal !== null && (
                            <div className="mt-2.5 grid gap-3 sm:grid-cols-3 text-xs tabular-nums">
                              <div className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
                                <div className="text-[11px] text-slate-400">
                                  {isNl
                                    ? "Winst t.e.m. 2025 (belastingvrij)"
                                    : "Gain through 2025 (tax-free)"}
                                </div>
                                <div
                                  className={`mt-0.5 font-mono font-semibold ${
                                    snapVal - origVal >= 0
                                      ? "text-emerald-600 dark:text-emerald-400"
                                      : "text-rose-600 dark:text-rose-400"
                                  }`}
                                >
                                  {formatEur(snapVal - origVal, {
                                    signed: true,
                                  })}
                                </div>
                              </div>
                              <div className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
                                <div className="text-[11px] text-slate-400">
                                  {isNl
                                    ? "Meerwaarde vanaf 2026"
                                    : "Taxable gain (2026+)"}
                                </div>
                                <div
                                  className={`mt-0.5 font-mono font-semibold ${
                                    (h.attributedUnrealizedGainEur ?? 0) >= 0
                                      ? "text-emerald-600 dark:text-emerald-400"
                                      : "text-rose-600 dark:text-rose-400"
                                  }`}
                                >
                                  {h.attributedUnrealizedGainEur !== null
                                    ? formatEur(h.attributedUnrealizedGainEur, {
                                        signed: true,
                                      })
                                    : "—"}
                                </div>
                              </div>
                              <div className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
                                <div className="text-[11px] text-slate-400">
                                  {isNl
                                    ? "Totale winst sinds aankoop"
                                    : "Total gain since purchase"}
                                </div>
                                <div
                                  className={`mt-0.5 font-mono font-semibold ${
                                    curVal - origVal >= 0
                                      ? "text-emerald-600 dark:text-emerald-400"
                                      : "text-rose-600 dark:text-rose-400"
                                  }`}
                                >
                                  {formatEur(curVal - origVal, {
                                    signed: true,
                                  })}
                                </div>
                              </div>
                            </div>
                          )}
                          <p className="mt-2.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                            {h.pre2026OrigAboveSnapshot
                              ? curVal !== null && curVal < snapVal
                                ? isNl
                                  ? `Je aankoopprijs (${formatEur(origVal)}) lag hoger dan 31/12/2025 (${formatEur(snapVal)}). Omdat de koers nu onder 31/12/2025 staat, is enkel het verlies onder ${formatEur(snapVal)} aftrekbaar. Herstelt de koers, dan betaal je t.e.m. 2030 geen belasting tot je weer boven ${formatEur(origVal)} uitkomt.`
                                  : `Your historical cost (${formatEur(origVal)}) was above 2025-12-31 (${formatEur(snapVal)}). Since current value is below 2025-12-31, only the drop below ${formatEur(snapVal)} is deductible. If it recovers, you pay €0 tax through 2030 up to ${formatEur(origVal)}.`
                                : isNl
                                  ? `Historische uitzondering (t.e.m. 2030): omdat je vóór 2026 meer betaalde (${formatEur(origVal)}) dan op 31/12/2025 (${formatEur(snapVal)}), telt ${formatEur(origVal)} als ondergrens — geen belasting op herstel richting ${formatEur(origVal)} (vervalt na 2030).`
                                  : `Historical Cost Exception (through 2030): because you paid more before 2026 (${formatEur(origVal)}) than on 2025-12-31 (${formatEur(snapVal)}), ${formatEur(origVal)} protects you from tax on recovery through 2030 (expires 2031).`
                              : isNl
                                ? `Normale regel: je betaalde vóór 2026 minder (${formatEur(origVal)}) dan de waarde op 31/12/2025 (${formatEur(snapVal)}). De hogere waarde op 31/12/2025 beschermt al je winst tot eind 2025 belastingvrij.`
                                : `Standard rule: you paid less before 2026 (${formatEur(origVal)}) than the 2025-12-31 value (${formatEur(snapVal)}). All gains up to 2025-12-31 are permanently tax-free.`}
                          </p>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
              <tr className="border-t border-slate-200 font-semibold text-slate-900 dark:border-[var(--app-border)] dark:text-slate-100">
                <td className="py-3 pr-4 pl-5 text-left">
                  {isNl ? "Totaal" : "Total"}
                </td>
                <td className="whitespace-nowrap py-3 px-3 text-right font-mono tabular-nums">
                  {formatEur(totalBasisSumEur)}
                  <span className="ml-0.5 inline-block w-2" aria-hidden="true" />
                </td>
                <td className="whitespace-nowrap py-3 px-3 text-right font-mono tabular-nums">
                  {formatEur(totalCurrentValueEur)}
                </td>
                <td
                  className={`whitespace-nowrap py-3 pl-3 text-right font-mono tabular-nums ${
                    totalUnrealizedGainEur > 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : totalUnrealizedGainEur < 0
                        ? "text-rose-600 dark:text-rose-400"
                        : ""
                  }`}
                >
                  {formatEur(totalUnrealizedGainEur, { signed: true })}
                </td>
              </tr>
            </tbody>
          </table>

          {(hasAnySnapshotBasis || hasMissingPrices) && (
            <div className="mt-2 space-y-1 border-t border-slate-200/70 pt-3 text-[11px] text-slate-400 dark:border-[var(--app-border)]">
              {hasAnySnapshotBasis && (
                <div>
                  <span className="font-semibold text-amber-400">*</span>{" "}
                  {snapshotFootnote.replace(/^\*\s*/, "")}{" "}
                  <span className="text-slate-500">
                    {isNl
                      ? "(Klik op een positie om aankoopprijs vs. 31/12/2025 te vergelijken.)"
                      : "(Click any row to compare historical cost vs. 2025-12-31.)"}
                  </span>
                </div>
              )}
              {hasMissingPrices && (
                <div className="text-amber-500 dark:text-amber-300/90">
                  {isNl
                    ? "Voor sommige posities ontbreekt een actuele EUR-koers. Vernieuw de marktdata of vul handmatig aan."
                    : "Some holdings are missing a current EUR price. Refresh market data or enter manual prices for complete totals."}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Optional recommendation banner below the table */}
      {banner}
    </section>
  );
}
