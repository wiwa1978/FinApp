"use client";

import React, { useMemo, useState } from "react";
import { evaluatePre2026BlockGain } from "@product/core";
import { formatEur } from "@product/contracts";
import {
  CalculatorExplainLayout,
  type CalculatorExplanation,
} from "./CalculatorExplainPane";

export function CgtCalculator({ isNl }: { isNl: boolean }) {
  const [quantity, setQuantity] = useState("100");
  const [origPrice, setOrigPrice] = useState("85");
  const [isPre2026, setIsPre2026] = useState(true);
  const [snapshotPrice, setSnapshotPrice] = useState("100");
  const [salePrice, setSalePrice] = useState("130");
  const [saleYear, setSaleYear] = useState("2026");
  const [priorNetGain, setPriorNetGain] = useState("0");
  const [carryForward, setCarryForward] = useState("0");

  const result = useMemo(() => {
    const qty = Math.max(0, Number(quantity) || 0);
    const vOrig = Math.max(0, Number(origPrice) || 0);
    const vSnap = Math.max(0, Number(snapshotPrice) || 0);
    const pSale = Math.max(0, Number(salePrice) || 0);
    const year = Math.max(2026, Math.round(Number(saleYear) || 2026));
    const prior = Number(priorNetGain) || 0;
    const cf = Math.min(5000, Math.max(0, Number(carryForward) || 0));

    let realizedGainEur = 0;
    let basisUnitPriceEur = vOrig;
    let rule: string = "FIFO_LOT";

    if (isPre2026) {
      const evalRes = evaluatePre2026BlockGain({
        quantity: qty,
        saleUnitPriceEur: pSale,
        weightedAvgOrigPriceEur: vOrig,
        snapshotPrice2025Eur: vSnap,
        saleYear: year,
      });
      realizedGainEur = evalRes.realizedGainEur;
      basisUnitPriceEur = evalRes.basisUnitPriceEur;
      rule = evalRes.costBasisType;
    } else {
      realizedGainEur = (pSale - vOrig) * qty;
    }

    const totalExemption = 10_000 + cf;
    const netGainTotal = prior + realizedGainEur;
    const taxableBefore = Math.max(0, prior - totalExemption);
    const taxableAfter = Math.max(0, netGainTotal - totalExemption);
    const additionalTaxDue = Math.max(0, taxableAfter - taxableBefore) * 0.1;
    const exemptionUsed = Math.min(
      Math.max(0, totalExemption - Math.max(0, prior)),
      Math.max(0, realizedGainEur)
    );
    const cliffExposure =
      isPre2026 && year <= 2030 && vOrig > vSnap
        ? (vOrig - vSnap) * qty * 0.1
        : 0;

    return {
      proceeds: qty * pSale,
      basisUnitPriceEur,
      realizedGainEur,
      rule,
      totalExemption,
      exemptionUsed,
      additionalTaxDue,
      cliffExposure,
    };
  }, [
    quantity,
    origPrice,
    isPre2026,
    snapshotPrice,
    salePrice,
    saleYear,
    priorNetGain,
    carryForward,
  ]);

  const inputCls =
    "w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm tabular-nums dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]";

  const explanation: CalculatorExplanation = {
    summary: isNl
      ? `Bij verkoop van ${Number(quantity) || 0} stuks aan ${formatEur(Number(salePrice) || 0)} realiseer je ${formatEur(result.realizedGainEur, { signed: true })} meerwaarde en betaal je ${formatEur(result.additionalTaxDue)} belasting.`
      : `Selling ${Number(quantity) || 0} shares at ${formatEur(Number(salePrice) || 0)} realizes ${formatEur(result.realizedGainEur, { signed: true })} capital gain with ${formatEur(result.additionalTaxDue)} tax due.`,
    inputs: [
      {
        label: isNl ? "Verkoopopbrengst" : "Sale proceeds",
        value: formatEur(result.proceeds),
        detail: `${Number(quantity) || 0} × ${formatEur(Number(salePrice) || 0)}`,
      },
      {
        label: isNl ? "Fiscale basisprijs" : "Tax cost basis",
        value: formatEur(result.basisUnitPriceEur),
        detail: isPre2026
          ? isNl
            ? `Regel: ${result.rule} (fotomoment 31/12/2025: ${formatEur(Number(snapshotPrice) || 0)})`
            : `Rule: ${result.rule} (2025-12-31 snapshot: ${formatEur(Number(snapshotPrice) || 0)})`
          : isNl
            ? "Aangekocht vanaf 2026 (aankoopprijs geldt)"
            : "Acquired from 2026 onward (purchase price applies)",
      },
      {
        label: isNl ? "Totale vrijstelling" : "Total exemption",
        value: formatEur(result.totalExemption),
        detail: isNl
          ? `€10.000 basis + ${formatEur(Math.min(5000, Math.max(0, Number(carryForward) || 0)))} overdracht`
          : `€10,000 base + ${formatEur(Math.min(5000, Math.max(0, Number(carryForward) || 0)))} carry-forward`,
      },
    ],
    calculations: [
      {
        label: isNl ? "Gerealiseerde meerwaarde" : "Realized gain",
        value: formatEur(result.realizedGainEur, { signed: true }),
        detail: `(${formatEur(Number(salePrice) || 0)} − ${formatEur(result.basisUnitPriceEur)}) × ${Number(quantity) || 0}`,
      },
      {
        label: isNl ? "Benutte vrijstelling" : "Exemption applied",
        value: formatEur(result.exemptionUsed),
        detail: isNl
          ? `Rekening houdend met ${formatEur(Number(priorNetGain) || 0)} eerdere meerwaarde`
          : `Accounting for ${formatEur(Number(priorNetGain) || 0)} prior net gain`,
      },
      {
        label: isNl ? "10% meerwaardebelasting" : "10% tax due",
        value: formatEur(result.additionalTaxDue),
        detail: isNl
          ? "10% op het belastbaar gedeelte boven de vrijstelling"
          : "10% on the taxable gain above the exemption",
      },
    ],
    note: isNl
      ? "Aandelen aangekocht vóór 2026 gebruiken tot 31/12/2030 de hoogste van je aankoopprijs of het fotomoment (31/12/2025)."
      : "Shares acquired before 2026 use the higher of your original cost or the 2025-12-31 snapshot through 2030.",
  };

  return (
    <CalculatorExplainLayout isNl={isNl} explanation={explanation}>
      <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
        <h3 className="text-sm font-semibold">
          {isNl
            ? "10% Meerwaardebelasting Simulator"
            : "10% Capital Gains Tax Estimator"}
        </h3>

        <label className="flex items-center gap-2 text-xs font-medium">
          <input
            type="checkbox"
            checked={isPre2026}
            onChange={(e) => setIsPre2026(e.target.checked)}
            className="rounded border-slate-300"
          />
          <span>
            {isNl
              ? "Aangekocht vóór 01/01/2026 (31/12/2025 fotomoment actief)"
              : "Acquired before 2026-01-01 (2025-12-31 snapshot applies)"}
          </span>
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-slate-500">
              {isNl ? "Aantal stuks" : "Quantity"}
            </label>
            <input
              type="number"
              min="0"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">
              {isNl ? "Verkoopjaar" : "Sale year"}
            </label>
            <input
              type="number"
              min="2026"
              max="2040"
              value={saleYear}
              onChange={(e) => setSaleYear(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">
              {isNl ? "Oorspr. aankoopkoers (€)" : "Original purchase price (€)"}
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={origPrice}
              onChange={(e) => setOrigPrice(e.target.value)}
              className={inputCls}
            />
          </div>
          {isPre2026 && (
            <div>
              <label className="mb-1 block text-xs text-slate-500">
                {isNl ? "Fotomoment 31/12/2025 (€)" : "2025-12-31 Snapshot (€)"}
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={snapshotPrice}
                onChange={(e) => setSnapshotPrice(e.target.value)}
                className={inputCls}
              />
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs text-slate-500">
              {isNl ? "Verkoopkoers (€)" : "Sale price (€)"}
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={salePrice}
              onChange={(e) => setSalePrice(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">
              {isNl ? "Al gerealiseerd dit jaar (€)" : "Prior net gain this year (€)"}
            </label>
            <input
              type="number"
              step="100"
              value={priorNetGain}
              onChange={(e) => setPriorNetGain(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">
              {isNl ? "Overgedragen vrijstelling (€)" : "Carry-forward exemption (€)"}
            </label>
            <input
              type="number"
              min="0"
              max="5000"
              step="100"
              value={carryForward}
              onChange={(e) => setCarryForward(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
        <h3 className="text-sm font-semibold">
          {isNl ? "Fiscaal resultaat" : "Tax Result"}
        </h3>
        <div className="space-y-2 text-sm tabular-nums">
          <div className="flex justify-between text-slate-500">
            <span>{isNl ? "Verkoopopbrengst" : "Gross proceeds"}</span>
            <span className="font-medium text-slate-900 dark:text-white">
              {formatEur(result.proceeds)}
            </span>
          </div>
          <div className="flex justify-between text-slate-500">
            <span>{isNl ? "Toegepaste regel" : "Cost basis rule"}</span>
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs dark:bg-[var(--app-surface-alt)]">
              {result.rule}
            </span>
          </div>
          <div className="flex justify-between text-slate-500">
            <span>{isNl ? "Fiscale basis / stuk" : "Tax basis / share"}</span>
            <span className="font-medium text-slate-900 dark:text-white">
              {formatEur(result.basisUnitPriceEur)}
            </span>
          </div>
          <div className="flex justify-between text-slate-500">
            <span>{isNl ? "Gerealiseerde meerwaarde" : "Realized capital gain"}</span>
            <span
              className={`font-semibold ${
                result.realizedGainEur >= 0 ? "text-emerald-500" : "text-rose-500"
              }`}
            >
              {formatEur(result.realizedGainEur, { signed: true })}
            </span>
          </div>
          <div className="flex justify-between text-slate-500">
            <span>{isNl ? "Benutte vrijstelling" : "Exemption used"}</span>
            <span>{formatEur(result.exemptionUsed)}</span>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold dark:border-[var(--app-border)]">
            <span>{isNl ? "Te betalen belasting (10%)" : "Capital gains tax due (10%)"}</span>
            <span className="text-amber-500">{formatEur(result.additionalTaxDue)}</span>
          </div>
        </div>

        {result.cliffExposure > 0 && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-200">
            {isNl
              ? `2030-klif waarschuwing: je historische aankoopprijs ligt boven het fotomoment. Na 31/12/2030 vervalt die bescherming (+${formatEur(result.cliffExposure)} max. extra belasting).`
              : `2030 cliff warning: your original cost exceeds the 2025 snapshot. After 2030-12-31 that exception expires (+${formatEur(result.cliffExposure)} max extra tax).`}
          </div>
        )}
      </div>
      </div>
    </CalculatorExplainLayout>
  );
}
