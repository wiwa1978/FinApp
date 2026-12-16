"use client";

import { Link } from "@/i18n/navigation";
import { AlertTriangle, ArrowDownRight } from "lucide-react";
import type { InstrumentMarketView } from "@/features/finapp/lib/serviceTypes";

interface MissingMarketDataBannerProps {
  instruments: InstrumentMarketView[];
  onFocusInstrument?: (isin: string, field: "ticker" | "snapshot") => void;
  resolveHref?: string;
}

export function MissingMarketDataBanner({
  instruments,
  onFocusInstrument,
  resolveHref = "/portfolio",
}: MissingMarketDataBannerProps) {
  const flagged = instruments.filter(
    (inst) => inst.missingSnapshot || inst.missingTicker
  );

  if (flagged.length === 0) {
    return null;
  }

  const missingSnapshotsCount = flagged.filter((i) => i.missingSnapshot).length;
  const missingTickersCount = flagged.filter((i) => i.missingTicker).length;

  return (
    <div
      role="alert"
      className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-4 text-amber-100"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="text-sm font-semibold text-amber-200">
            Action required: Missing market data for{" "}
            {missingSnapshotsCount > 0 &&
              `${missingSnapshotsCount} pre-2026 Snapshot Price${missingSnapshotsCount === 1 ? "" : "s"}`}
            {missingSnapshotsCount > 0 && missingTickersCount > 0 && " and "}
            {missingTickersCount > 0 &&
              `${missingTickersCount} unresolved ticker${missingTickersCount === 1 ? "" : "s"}`}
          </div>
          <p className="text-xs text-amber-200/80">
            Pre-2026 Instruments require a 2025-12-31 Snapshot Price in EUR
            (fotomoment) for Belgian capital gains tax calculations.{" "}
            {onFocusInstrument
              ? "Click an Instrument below to enter or override its ticker or Snapshot Price inline."
              : "Click an Instrument below to resolve its ticker or Snapshot Price on the Portfolio page."}
          </p>

          <ul className="flex flex-wrap gap-2 pt-1">
            {flagged.map((inst) => {
              const targetField: "ticker" | "snapshot" = inst.missingSnapshot
                ? "snapshot"
                : "ticker";
              const reasons: string[] = [];
              if (inst.missingSnapshot) reasons.push("Missing 2025-12-31 Snapshot Price");
              if (inst.missingTicker) reasons.push("Unresolved ticker");

              const chipContent = (
                <>
                  <span className="font-mono text-amber-300">{inst.isin}</span>
                  <span className="max-w-[180px] truncate text-amber-100/90">
                    {inst.name}
                  </span>
                  <span className="text-amber-300/80">
                    ({reasons.join(" · ")})
                  </span>
                  <ArrowDownRight className="h-3.5 w-3.5 text-amber-300" />
                </>
              );

              const chipClassName =
                "inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-900/40 px-2.5 py-1.5 text-xs font-medium text-amber-100 transition hover:bg-amber-900/70";

              return (
                <li key={inst.isin}>
                  {onFocusInstrument ? (
                    <button
                      type="button"
                      onClick={() => onFocusInstrument(inst.isin, targetField)}
                      className={chipClassName}
                    >
                      {chipContent}
                    </button>
                  ) : (
                    <Link href={resolveHref} className={chipClassName}>
                      {chipContent}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
