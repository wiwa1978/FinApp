"use client";

import { useApp } from "@/features/finapp/components/AppProvider";
import { formatEur } from "@product/contracts";
import type { DashboardKpiView } from "@/features/finapp/lib/serviceTypes";

interface KpiCardsProps {
  kpi: DashboardKpiView;
  taxDueTitle: string;
  remainingExemptionTitle: string;
}

export function KpiCards({
  kpi,
  taxDueTitle,
  remainingExemptionTitle,
}: KpiCardsProps) {
  const { locale } = useApp();
  const isNl = locale === "nl";

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {/* Card 1: Capital Gains Tax Due */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
        <div className="text-sm font-medium text-slate-500 dark:text-slate-400">
          {isNl
            ? `${taxDueTitle} in ${kpi.taxYear}`
            : `${taxDueTitle} (${kpi.taxYear})`}
        </div>
        <div
          className={`mt-3 text-3xl font-semibold tracking-tight ${
            kpi.taxDueEur > 0
              ? "text-amber-500 dark:text-amber-300"
              : "text-slate-900 dark:text-slate-50"
          }`}
        >
          {formatEur(kpi.taxDueEur)}
        </div>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          {isNl
            ? `10% op ${formatEur(kpi.taxableGainEur)} belastbare meerwaarde`
            : `10% of ${formatEur(kpi.taxableGainEur)} taxable gain`}
          {kpi.taxWithheldEur > 0 ? (
            <>
              {" · "}
              {isNl ? "Ingehouden:" : "Bank withheld"}{" "}
              {formatEur(kpi.taxWithheldEur)}
              {" · "}
              <span
                className={
                  kpi.netTaxPayableEur < 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-slate-700 dark:text-slate-300"
                }
              >
                {kpi.netTaxPayableEur < 0
                  ? `${isNl ? "Teruggave" : "Refund"} ${formatEur(Math.abs(kpi.netTaxPayableEur))}`
                  : `${isNl ? "Netto te betalen" : "Net payable"} ${formatEur(kpi.netTaxPayableEur)}`}
              </span>
            </>
          ) : null}
        </p>
      </div>

      {/* Card 2: Remaining Annual Exemption */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
        <div className="text-sm font-medium text-slate-500 dark:text-slate-400">
          {remainingExemptionTitle}
        </div>
        <div className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
          {formatEur(kpi.remainingExemptionEur)}
        </div>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          {isNl
            ? `Totale vrijstelling ${kpi.taxYear}: ${formatEur(kpi.totalExemptionEur)} per persoon`
            : `Total exemption ${kpi.taxYear}: ${formatEur(kpi.totalExemptionEur)} per person`}
          {kpi.carryForwardStartEur > 0
            ? isNl
              ? ` (incl. ${formatEur(kpi.carryForwardStartEur)} overgedragen)`
              : ` (incl. ${formatEur(kpi.carryForwardStartEur)} carried forward)`
            : ""}
        </p>
      </div>
    </div>
  );
}
