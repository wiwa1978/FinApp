"use client";

import React from "react";
import { TOB_DEFAULTS, type AssetType } from "@product/contracts";
import type { InstrumentPreviewDefault } from "@product/core";

interface InstrumentTobTableProps {
  instruments: InstrumentPreviewDefault[];
  onChange: (updated: InstrumentPreviewDefault[]) => void;
}

const ASSET_TYPE_LABELS: Record<AssetType, string> = {
  STOCK: "Stock (0.35%, cap €1,600)",
  ETF_DIST: "Distributing ETF (0.12%, cap €1,300)",
  ETF_ACC_NON_BE: "Non-BE Accumulating ETF (0.12%, cap €1,300)",
  ETF_ACC_BE: "BE-Registered Acc. ETF (1.32%, cap €4,000)",
  BOND: "Bond / ETN (0.12%, cap €1,300)",
  COMMODITY: "Commodity / ETC (0.12%, cap €1,300)",
  FUND: "Fund (0.12%, cap €1,300)",
  CRYPTO: "Crypto (0%)",
  OTHER: "Other (0.35%, cap €1,600)",
};

export function InstrumentTobTable({
  instruments,
  onChange,
}: InstrumentTobTableProps) {
  if (instruments.length === 0) return null;

  const updateInstrument = (
    isin: string,
    patch: Partial<InstrumentPreviewDefault>
  ): void => {
    onChange(
      instruments.map((inst) =>
        inst.isin === isin ? { ...inst, ...patch } : inst
      )
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-200">
          Detected Instruments &amp; Belgian TOB Defaults (Editable)
        </h3>
        <span className="text-xs text-slate-400">
          {instruments.length} instrument{instruments.length === 1 ? "" : "s"}
        </span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950/60">
        <table className="min-w-full divide-y divide-slate-800 text-xs">
          <thead className="bg-slate-900/80 text-left text-slate-400">
            <tr>
              <th className="px-3 py-2 font-medium">ISIN</th>
              <th className="px-3 py-2 font-medium">Instrument</th>
              <th className="px-3 py-2 font-medium">Asset Type</th>
              <th className="px-3 py-2 font-medium">TOB Rate (%)</th>
              <th className="px-3 py-2 font-medium">TOB Cap (€)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70 text-slate-200">
            {instruments.map((inst) => (
              <tr key={inst.isin}>
                <td className="whitespace-nowrap px-3 py-2 font-mono text-slate-300">
                  {inst.isin}
                </td>
                <td className="px-3 py-2">{inst.name}</td>
                <td className="px-3 py-2">
                  <select
                    value={inst.assetType}
                    onChange={(e) => {
                      const nextType = e.target.value as AssetType;
                      const defaults = TOB_DEFAULTS[nextType];
                      updateInstrument(inst.isin, {
                        assetType: nextType,
                        tobRate: defaults.rate,
                        tobCapEur: defaults.capEur,
                      });
                    }}
                    className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                  >
                    {(Object.keys(ASSET_TYPE_LABELS) as AssetType[]).map(
                      (assetType) => (
                        <option key={assetType} value={assetType}>
                          {ASSET_TYPE_LABELS[assetType]}
                        </option>
                      )
                    )}
                  </select>
                </td>
                <td className="px-3 py-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    value={Number((inst.tobRate * 100).toFixed(4))}
                    onChange={(e) => {
                      const pct = Number(e.target.value);
                      if (Number.isFinite(pct) && pct >= 0) {
                        updateInstrument(inst.isin, { tobRate: pct / 100 });
                      }
                    }}
                    className="w-20 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-right text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </td>
                <td className="px-3 py-2">
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={inst.tobCapEur}
                    onChange={(e) => {
                      const cap = Number(e.target.value);
                      if (Number.isFinite(cap) && cap >= 0) {
                        updateInstrument(inst.isin, { tobCapEur: cap });
                      }
                    }}
                    className="w-24 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-right text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
