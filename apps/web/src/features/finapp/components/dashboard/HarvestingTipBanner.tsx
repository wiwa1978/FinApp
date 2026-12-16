"use client";

import { Link } from "@/i18n/navigation";
import { useApp } from "@/features/finapp/components/AppProvider";
import { formatEur } from "@product/contracts";
import type { DashboardHarvestingTip } from "@/features/finapp/lib/serviceTypes";

interface HarvestingTipBannerProps {
  tip: DashboardHarvestingTip;
  taxYear: number;
  title?: string;
  ctaLabel?: string;
}

export function HarvestingTipBanner({
  tip,
  taxYear,
}: HarvestingTipBannerProps) {
  const { locale } = useApp();
  const isNl = locale === "nl";

  if (!tip.visible) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 border-l-4 border-emerald-500 bg-emerald-50/80 px-5 py-3.5 dark:bg-emerald-950/35">
      <div className="space-y-0.5">
        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {isNl
            ? `Tip: benut je vrijstelling vóór 31 december · nog ${tip.daysRemaining} ${tip.daysRemaining === 1 ? "dag" : "dagen"}`
            : `Tip: use your ${taxYear} exemption before Dec 31 · ${tip.daysRemaining} ${tip.daysRemaining === 1 ? "day" : "days"} left`}
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          {isNl ? (
            <>
              Verkoop en koop meteen terug: later tot{" "}
              <strong className="font-semibold text-slate-900 dark:text-white">
                {formatEur(tip.estimatedTaxSavingsEur)}
              </strong>{" "}
              minder belasting, voor ongeveer{" "}
              <strong className="font-semibold text-slate-900 dark:text-white">
                {formatEur(tip.estimatedRoundTripFrictionEur)}
              </strong>{" "}
              beurstaks.
            </>
          ) : (
            <>
              Sell and immediately rebuy: save up to{" "}
              <strong className="font-semibold text-slate-900 dark:text-white">
                {formatEur(tip.estimatedTaxSavingsEur)}
              </strong>{" "}
              in future tax, for approx.{" "}
              <strong className="font-semibold text-slate-900 dark:text-white">
                {formatEur(tip.estimatedRoundTripFrictionEur)}
              </strong>{" "}
              in TOB &amp; friction.
            </>
          )}
        </p>
      </div>

      <Link
        href="/extensions/simuleren?tab=TAX"
        className="inline-flex shrink-0 items-center rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
      >
        {isNl ? "Toon hoe" : "Show how"}
      </Link>
    </div>
  );
}
