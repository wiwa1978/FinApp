"use client";

import React, { useState } from "react";
import type { GenericColumnMapping } from "@product/core";

interface GenericColumnMapperProps {
  headers: string[];
  sampleRows: Record<string, string>[];
  onApply: (mapping: GenericColumnMapping) => void;
  loading?: boolean;
}

const REQUIRED_FIELDS: Array<{
  key: keyof Pick<
    GenericColumnMapping,
    "date" | "isin" | "type" | "quantity" | "unitPrice"
  >;
  label: string;
}> = [
  { key: "date", label: "Date *" },
  { key: "isin", label: "ISIN *" },
  { key: "type", label: "Type (BUY/SELL) *" },
  { key: "quantity", label: "Quantity *" },
  { key: "unitPrice", label: "Unit Price (excl. fees) *" },
];

const OPTIONAL_FIELDS: Array<{
  key: keyof Omit<
    GenericColumnMapping,
    "date" | "isin" | "type" | "quantity" | "unitPrice"
  >;
  label: string;
}> = [
  { key: "instrumentName", label: "Instrument Name" },
  { key: "currency", label: "Currency (default EUR)" },
  { key: "fxRate", label: "FX Rate to EUR" },
  { key: "fee", label: "Brokerage Fee (EUR)" },
  { key: "tob", label: "TOB / Stock Tax (EUR)" },
  { key: "fxFee", label: "FX Fee (EUR)" },
  { key: "externalId", label: "External Order/Trade ID" },
  { key: "assetType", label: "Asset Type" },
];

export function GenericColumnMapper({
  headers,
  sampleRows,
  onApply,
  loading = false,
}: GenericColumnMapperProps) {
  const nonEmptyHeaders = headers.filter((h) => h.trim() !== "");

  const [mapping, setMapping] = useState<Partial<GenericColumnMapping>>({});
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSelect = (
    key: keyof GenericColumnMapping,
    value: string
  ): void => {
    setMapping((prev) => ({
      ...prev,
      [key]: value || undefined,
    }));
    setValidationError(null);
  };

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    if (
      !mapping.date ||
      !mapping.isin ||
      !mapping.type ||
      !mapping.quantity ||
      !mapping.unitPrice
    ) {
      setValidationError(
        "Please map all required columns: Date, ISIN, Type, Quantity, and Unit Price."
      );
      return;
    }

    onApply({
      date: mapping.date,
      isin: mapping.isin,
      type: mapping.type,
      quantity: mapping.quantity,
      unitPrice: mapping.unitPrice,
      instrumentName: mapping.instrumentName,
      currency: mapping.currency,
      fxRate: mapping.fxRate,
      fee: mapping.fee,
      tob: mapping.tob,
      fxFee: mapping.fxFee,
      externalId: mapping.externalId,
      assetType: mapping.assetType,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-xl border border-amber-500/30 bg-amber-950/20 p-5"
    >
      <div>
        <h3 className="text-sm font-semibold text-amber-200">
          Unrecognized CSV Format — Manual Column Mapping
        </h3>
        <p className="mt-1 text-xs text-slate-400">
          Map your CSV columns to Meerwaardebelasting fields. Fees, TOB, and FX
          fees are recorded for reference and strictly excluded from{" "}
          <code className="text-slate-300">unitPriceEur</code>.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {REQUIRED_FIELDS.map((field) => (
          <label key={field.key} className="block space-y-1">
            <span className="text-xs font-medium text-slate-200">
              {field.label}
            </span>
            <select
              value={mapping[field.key] ?? ""}
              onChange={(e) => handleSelect(field.key, e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            >
              <option value="">-- Select column --</option>
              {nonEmptyHeaders.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </label>
        ))}

        {OPTIONAL_FIELDS.map((field) => (
          <label key={field.key} className="block space-y-1">
            <span className="text-xs font-medium text-slate-400">
              {field.label}
            </span>
            <select
              value={mapping[field.key] ?? ""}
              onChange={(e) => handleSelect(field.key, e.target.value)}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none"
            >
              <option value="">-- Optional --</option>
              {nonEmptyHeaders.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>

      {sampleRows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950/60">
          <table className="min-w-full divide-y divide-slate-800 text-xs">
            <thead className="bg-slate-900/80 text-left text-slate-400">
              <tr>
                {nonEmptyHeaders.map((h) => (
                  <th key={h} className="whitespace-nowrap px-3 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-slate-300">
              {sampleRows.slice(0, 3).map((row, idx) => (
                <tr key={idx}>
                  {nonEmptyHeaders.map((h) => (
                    <td key={h} className="whitespace-nowrap px-3 py-1.5">
                      {row[h] ?? ""}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {validationError && (
        <p className="text-xs font-medium text-rose-400">{validationError}</p>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
        >
          {loading ? "Parsing..." : "Apply Column Mapping"}
        </button>
      </div>
    </form>
  );
}
