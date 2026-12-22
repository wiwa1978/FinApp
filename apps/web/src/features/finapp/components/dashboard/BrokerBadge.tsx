"use client";

import type { BrokerType } from "@product/contracts";

const BROKER_STYLES: Record<BrokerType, { label: string; className: string }> = {
  DEGIRO: {
    label: "DEGIRO",
    className:
      "border-sky-500/30 bg-sky-500/10 text-sky-300",
  },
  SAXO: {
    label: "Saxo Bank",
    className:
      "border-indigo-500/30 bg-indigo-500/10 text-indigo-300",
  },
  BOLERO: {
    label: "Bolero",
    className:
      "border-amber-500/30 bg-amber-500/10 text-amber-300",
  },
  FIDELITY: {
    label: "Fidelity",
    className:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  },
  MANUAL: {
    label: "Manual",
    className:
      "border-slate-600/50 bg-slate-800 text-slate-300",
  },
};

export function BrokerBadge({ broker }: { broker: BrokerType }) {
  const style = BROKER_STYLES[broker] ?? BROKER_STYLES.MANUAL;
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${style.className}`}
    >
      {style.label}
    </span>
  );
}
