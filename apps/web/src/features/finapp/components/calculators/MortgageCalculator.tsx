"use client";

import React, { useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatEur } from "@product/contracts";
import {
  CalculatorExplainLayout,
  type CalculatorExplanation,
} from "./CalculatorExplainPane";

type BelgianRegion = "flanders" | "brussels" | "wallonia";
type PurchasePurpose = "sole_home" | "investment";
type RateType = "fixed" | "variable";
type RepaymentType = "annuity" | "degressive";
type TenantType = "private" | "professional";

interface AmortizationYearRow {
  year: number;
  annualRatePct: number;
  avgMonthlyPayment: number;
  realMonthlyPayment: number;
  principalPaid: number;
  interestPaid: number;
  endingBalance: number;
  indexedMonthlyNetRent: number;
}

interface LoanTrancheConfig {
  id: string;
  label: string;
  amountEur: string;
  termYears: string;
  rateType: RateType;
  repaymentType: RepaymentType;
  fixedRatePct: string;
  variableStartRatePct: string;
  rateCapPct: string;
  annualRateStepPct: string;
}

function simulateTranche(params: {
  principal: number;
  years: number;
  rateType: RateType;
  repaymentType: RepaymentType;
  fixedRatePct: number;
  variableStartRatePct: number;
  rateCapPct: number;
  annualRateStepPct: number;
}) {
  const totalMonths = params.years * 12;
  const isVariable = params.rateType === "variable";
  const startRate =
    Math.max(
      0,
      isVariable ? params.variableStartRatePct : params.fixedRatePct,
    ) / 100;
  const cap = isVariable ? Math.max(0, params.rateCapPct) / 100 : 0;
  const step = isVariable ? params.annualRateStepPct / 100 : 0;

  let balance = Math.max(0, params.principal);
  let totalInterest = 0;
  const monthlyPayments: number[] = [];
  const yearly: Array<{
    year: number;
    annualRatePct: number;
    monthlyAvg: number;
    principalPaid: number;
    interestPaid: number;
    endingBalance: number;
  }> = [];

  for (let y = 1; y <= params.years; y += 1) {
    const uncapped = startRate + (y - 1) * step;
    const annualRate =
      isVariable && cap > 0
        ? Math.min(startRate + cap, Math.max(Math.max(0, startRate - cap), uncapped))
        : startRate;
    const monthlyRate = annualRate / 12;

    let yearPrincipal = 0;
    let yearInterest = 0;
    let yearPayments = 0;

    for (let m = 0; m < 12; m += 1) {
      const monthIndex = (y - 1) * 12 + m;
      const remainingMonths = totalMonths - monthIndex;
      if (balance <= 1e-6 || remainingMonths <= 0) {
        monthlyPayments.push(0);
        continue;
      }

      let payment = 0;
      let principal = 0;
      const interest = balance * monthlyRate;
      if (params.repaymentType === "degressive") {
        principal = Math.min(balance, balance / remainingMonths);
        payment = principal + interest;
      } else {
        if (monthlyRate === 0) {
          payment = balance / remainingMonths;
        } else {
          const factor = Math.pow(1 + monthlyRate, remainingMonths);
          payment = (balance * (monthlyRate * factor)) / (factor - 1);
        }
        principal = Math.min(balance, payment - interest);
      }
      balance = Math.max(0, balance - principal);

      yearPrincipal += principal;
      yearInterest += interest;
      yearPayments += payment;
      totalInterest += interest;
      monthlyPayments.push(payment);
    }

    yearly.push({
      year: y,
      annualRatePct: annualRate * 100,
      monthlyAvg: yearPayments / 12,
      principalPaid: yearPrincipal,
      interestPaid: yearInterest,
      endingBalance: balance,
    });
  }

  return { totalInterest, monthlyPayments, yearly };
}

function computeBelgianRegistrationDuty(
  price: number,
  region: BelgianRegion,
  purpose: PurchasePurpose,
): {
  dutyEur: number;
  effectiveRatePct: number;
  noteNl: string;
  noteEn: string;
} {
  if (region === "flanders") {
    if (purpose === "sole_home") {
      return {
        dutyEur: price * 0.02,
        effectiveRatePct: 2,
        noteNl: "Vlaanderen · 2% tarief enige eigen woning (sinds 2025, geen abattement).",
        noteEn: "Flanders · 2% sole primary residence rate (since 2025, no abatement).",
      };
    }
    return {
      dutyEur: price * 0.12,
      effectiveRatePct: 12,
      noteNl: "Vlaanderen · 12% standaardtarief (tweede verblijf / investering).",
      noteEn: "Flanders · 12% standard rate (second home / investment).",
    };
  }

  if (region === "brussels") {
    if (purpose === "sole_home") {
      if (price <= 600_000) {
        const taxableBase = Math.max(0, price - 200_000);
        const dutyEur = taxableBase * 0.125;
        return {
          dutyEur,
          effectiveRatePct: price > 0 ? (dutyEur / price) * 100 : 0,
          noteNl:
            "Brussel · 12,5% met €200.000 abattement (tot €25.000 korting bij prijs ≤ €600.000).",
          noteEn:
            "Brussels · 12.5% with €200,000 abatement (up to €25,000 relief for price ≤ €600,000).",
        };
      }
      return {
        dutyEur: price * 0.125,
        effectiveRatePct: 12.5,
        noteNl:
          "Brussel · 12,5% zonder abattement (aankoopprijs > €600.000 plafond).",
        noteEn:
          "Brussels · 12.5% without abatement (purchase price exceeds €600,000 cap).",
      };
    }
    return {
      dutyEur: price * 0.125,
      effectiveRatePct: 12.5,
      noteNl: "Brussel · 12,5% standaardtarief (tweede verblijf / investering).",
      noteEn: "Brussels · 12.5% standard rate (second home / investment).",
    };
  }

  if (purpose === "sole_home") {
    return {
      dutyEur: price * 0.03,
      effectiveRatePct: 3,
      noteNl: "Wallonië · 3% tarief enige eigen woning (sinds 2025, geen abattement).",
      noteEn: "Wallonia · 3% sole primary residence rate (since 2025, no abatement).",
    };
  }
  return {
    dutyEur: price * 0.125,
    effectiveRatePct: 12.5,
    noteNl: "Wallonië · 12,5% standaardtarief (tweede verblijf / investering).",
    noteEn: "Wallonia · 12.5% standard rate (second home / investment).",
  };
}

export function MortgageCalculator({ isNl }: { isNl: boolean }) {
  const [region, setRegion] = useState<BelgianRegion>("flanders");
  const [purpose, setPurpose] = useState<PurchasePurpose>("sole_home");
  const [purchasePrice, setPurchasePrice] = useState("350000");
  const [renovation, setRenovation] = useState("25000");
  const [notaryFees, setNotaryFees] = useState("4000");
  const [downPayment, setDownPayment] = useState("70000");
  const [termYears, setTermYears] = useState("20");

  const [rateType, setRateType] = useState<RateType>("fixed");
  const [repaymentType, setRepaymentType] = useState<RepaymentType>("annuity");
  const [fixedRatePct, setFixedRatePct] = useState("3.20");
  const [variableStartRatePct, setVariableStartRatePct] = useState("2.85");
  const [rateCapPct, setRateCapPct] = useState("2.00");
  const [annualRateStepPct, setAnnualRateStepPct] = useState("0.25");

  // Opt-in Deelkredieten (split into multiple sub-loans)
  const [useSplitLoans, setUseSplitLoans] = useState(false);
  const [tranches, setTranches] = useState<LoanTrancheConfig[]>([
    {
      id: "t1",
      label: "1",
      amountEur: "162000",
      termYears: "20",
      rateType: "fixed",
      repaymentType: "annuity",
      fixedRatePct: "3.20",
      variableStartRatePct: "2.85",
      rateCapPct: "2.00",
      annualRateStepPct: "0.25",
    },
    {
      id: "t2",
      label: "2",
      amountEur: "150000",
      termYears: "12",
      rateType: "fixed",
      repaymentType: "annuity",
      fixedRatePct: "2.85",
      variableStartRatePct: "2.55",
      rateCapPct: "2.00",
      annualRateStepPct: "0.25",
    },
  ]);

  // Inflation & Belgian Property Fiscaliteit
  const [inflationPct, setInflationPct] = useState("2.0");
  const [cadastralIncome, setCadastralIncome] = useState("1200");
  const [ovEffectivePct, setOvEffectivePct] = useState("38");
  const [marginalTaxPct, setMarginalTaxPct] = useState("53.5");

  const [includeRental, setIncludeRental] = useState(false);
  const [tenantType, setTenantType] = useState<TenantType>("private");
  const [monthlyRent, setMonthlyRent] = useState("1250");
  const [maintenancePct, setMaintenancePct] = useState("10");
  const [showSchedule, setShowSchedule] = useState(true);

  const result = useMemo(() => {
    const price = Math.max(0, Number(purchasePrice) || 0);
    const reno = Math.max(0, Number(renovation) || 0);
    const notary = Math.max(0, Number(notaryFees) || 0);
    const regInfo = computeBelgianRegistrationDuty(price, region, purpose);
    const regCosts = regInfo.dutyEur;
    const totalAcquisitionCosts = regCosts + notary;
    const totalProjectCost = price + reno + totalAcquisitionCosts;
    const ownFunds = Math.max(0, Number(downPayment) || 0);
    const loanAmount = Math.max(0, totalProjectCost - ownFunds);
    const inflation = Math.max(0, Number(inflationPct) || 0) / 100;

    // Belgian KI & Onroerende Voorheffing
    const kiBase = Math.max(0, Number(cadastralIncome) || 0);
    const kiIndexCoeff = 2.2446; // Belgian 2025/2026 KI indexation
    const indexedKi = kiBase * kiIndexCoeff;
    const ovRate = Math.max(0, Number(ovEffectivePct) || 0) / 100;
    const annualOvEur = indexedKi * ovRate;

    // Rental & Belgian rental income tax (year 1)
    const grossMonthlyRent = Math.max(0, Number(monthlyRent) || 0);
    const grossAnnualRent = grossMonthlyRent * 12;
    const maintRate = Math.min(50, Math.max(0, Number(maintenancePct) || 0)) / 100;
    const annualMaintEur = grossAnnualRent * maintRate;
    const marginalRate = Math.min(60, Math.max(0, Number(marginalTaxPct) || 0)) / 100;

    let annualRentalTaxEur = 0;
    if (includeRental) {
      if (tenantType === "private") {
        // Private tenant: taxed on indexed KI * 1.40
        annualRentalTaxEur = indexedKi * 1.4 * marginalRate;
      } else {
        // Professional/company tenant: gross rent minus 40% forfait (capped at 2/3 * revalorized KI ~5.46)
        const maxForfait = kiBase * 5.46 * (2 / 3);
        const forfait = Math.min(grossAnnualRent * 0.4, maxForfait);
        const taxableRent = Math.max(0, grossAnnualRent - forfait);
        annualRentalTaxEur = taxableRent * marginalRate;
      }
    }

    const netAnnualRentAfterTax = includeRental
      ? grossAnnualRent - annualMaintEur - annualOvEur - annualRentalTaxEur
      : 0;
    const netMonthlyRentAfterTax = netAnnualRentAfterTax / 12;

    const activeTranches = useSplitLoans
      ? tranches.map((t) => ({
          principal: Math.max(0, Number(t.amountEur) || 0),
          years: Math.min(40, Math.max(1, Math.round(Number(t.termYears) || 20))),
          rateType: t.rateType,
          repaymentType: t.repaymentType,
          fixedRatePct: Number(t.fixedRatePct) || 0,
          variableStartRatePct: Number(t.variableStartRatePct) || 0,
          rateCapPct: Number(t.rateCapPct) || 0,
          annualRateStepPct: Number(t.annualRateStepPct) || 0,
        }))
      : [
          {
            principal: loanAmount,
            years: Math.min(40, Math.max(1, Math.round(Number(termYears) || 20))),
            rateType,
            repaymentType,
            fixedRatePct: Number(fixedRatePct) || 0,
            variableStartRatePct: Number(variableStartRatePct) || 0,
            rateCapPct: Number(rateCapPct) || 0,
            annualRateStepPct: Number(annualRateStepPct) || 0,
          },
        ];

    const simulated = activeTranches.map((t) => simulateTranche(t));
    const maxYears = Math.max(1, ...activeTranches.map((t) => t.years));
    const totalMonths = maxYears * 12;
    const allocatedPrincipal = activeTranches.reduce((s, t) => s + t.principal, 0);
    const totalInterest = simulated.reduce((s, sim) => s + sim.totalInterest, 0);

    let minMonthly = Infinity;
    let maxMonthly = 0;
    let sumMonthly = 0;
    let totalRealRepaid = 0;
    const yearlyRows: AmortizationYearRow[] = [];

    for (let y = 1; y <= maxYears; y += 1) {
      const inflationDiscount = Math.pow(1 + inflation, y - 0.5);
      let yearPrincipal = 0;
      let yearInterest = 0;
      let yearPayments = 0;
      let endingBalance = 0;
      let weightedRateSum = 0;
      let weightedRateWeight = 0;

      for (let i = 0; i < simulated.length; i += 1) {
        const sim = simulated[i]!;
        const row = sim.yearly[y - 1];
        if (row) {
          yearPrincipal += row.principalPaid;
          yearInterest += row.interestPaid;
          yearPayments += row.monthlyAvg * 12;
          endingBalance += row.endingBalance;
          const weight = row.principalPaid + row.interestPaid;
          weightedRateSum += row.annualRatePct * weight;
          weightedRateWeight += weight;
        }
        for (let m = 0; m < 12; m += 1) {
          const idx = (y - 1) * 12 + m;
          const p = sim.monthlyPayments[idx] ?? 0;
          sumMonthly += p;
        }
      }

      for (let m = 0; m < 12; m += 1) {
        const idx = (y - 1) * 12 + m;
        const combinedMonth = simulated.reduce(
          (acc, sim) => acc + (sim.monthlyPayments[idx] ?? 0),
          0,
        );
        if (combinedMonth > 0) {
          minMonthly = Math.min(minMonthly, combinedMonth);
          maxMonthly = Math.max(maxMonthly, combinedMonth);
        }
      }

      const avgMonthYear = yearPayments / 12;
      const realMonthYear = avgMonthYear / inflationDiscount;
      totalRealRepaid += yearPayments / inflationDiscount;

      yearlyRows.push({
        year: y,
        annualRatePct:
          weightedRateWeight > 0 ? weightedRateSum / weightedRateWeight : 0,
        avgMonthlyPayment: avgMonthYear,
        realMonthlyPayment: realMonthYear,
        principalPaid: yearPrincipal,
        interestPaid: yearInterest,
        endingBalance,
        indexedMonthlyNetRent: netMonthlyRentAfterTax * Math.pow(1 + inflation, y - 1),
      });
    }

    const avgMonthly = totalMonths > 0 ? sumMonthly / totalMonths : 0;
    const firstYearMonthly = yearlyRows[0]?.avgMonthlyPayment ?? 0;
    if (minMonthly === Infinity) minMonthly = 0;
    const totalRepaid = allocatedPrincipal + totalInterest;
    const lastYearRealMonthly =
      yearlyRows.length > 0 ? yearlyRows[yearlyRows.length - 1]!.realMonthlyPayment : 0;

    const monthlyTopUp = firstYearMonthly - netMonthlyRentAfterTax;
    const grossYieldPct =
      totalProjectCost > 0 ? (grossAnnualRent / totalProjectCost) * 100 : 0;
    const netYieldPct =
      totalProjectCost > 0 ? (netAnnualRentAfterTax / totalProjectCost) * 100 : 0;

    return {
      regInfo,
      regCosts,
      notary,
      totalProjectCost,
      loanAmount,
      allocatedPrincipal,
      maxYears,
      totalMonths,
      minMonthly,
      maxMonthly,
      avgMonthly,
      firstYearMonthly,
      lastYearRealMonthly,
      totalInterest,
      totalRepaid,
      totalRealRepaid,
      yearlyRows,
      indexedKi,
      annualOvEur,
      annualRentalTaxEur,
      netMonthlyRentAfterTax,
      monthlyTopUp,
      grossYieldPct,
      netYieldPct,
    };
  }, [
    region,
    purpose,
    purchasePrice,
    renovation,
    notaryFees,
    downPayment,
    termYears,
    rateType,
    repaymentType,
    fixedRatePct,
    variableStartRatePct,
    rateCapPct,
    annualRateStepPct,
    useSplitLoans,
    tranches,
    inflationPct,
    cadastralIncome,
    ovEffectivePct,
    marginalTaxPct,
    includeRental,
    tenantType,
    monthlyRent,
    maintenancePct,
  ]);

  const inputCls =
    "w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm tabular-nums dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]";

  const explanation: CalculatorExplanation = {
    summary: isNl
      ? `Voor een totaalproject van ${formatEur(result.totalProjectCost)} leen je ${formatEur(result.loanAmount)} over ${result.maxYears} jaar. Je startmaandlast is ${formatEur(result.firstYearMonthly)}/maand.`
      : `For a ${formatEur(result.totalProjectCost)} total project, you borrow ${formatEur(result.loanAmount)} over ${result.maxYears} years at ${formatEur(result.firstYearMonthly)}/month initially.`,
    inputs: [
      {
        label: isNl ? "Totale projectkost" : "Total project cost",
        value: formatEur(result.totalProjectCost),
        detail: isNl
          ? `Aankoop + renovatie + registratie (${formatEur(result.regCosts)}) + notaris (${formatEur(result.notary)})`
          : `Purchase + renovation + registration (${formatEur(result.regCosts)}) + notary (${formatEur(result.notary)})`,
      },
      {
        label: isNl ? "Ontleend bedrag" : "Loan amount",
        value: formatEur(result.loanAmount),
        detail: isNl
          ? `Looptijd: ${result.maxYears} jaar (${result.totalMonths} maanden)`
          : `Term: ${result.maxYears} years (${result.totalMonths} months)`,
      },
    ],
    calculations: [
      {
        label: isNl ? "Maandlast (jaar 1)" : "Monthly payment (yr 1)",
        value: formatEur(result.firstYearMonthly),
        detail: isNl
          ? `Gemiddeld: ${formatEur(result.avgMonthly)} · Laatste jaar reëel: ${formatEur(result.lastYearRealMonthly)}`
          : `Average: ${formatEur(result.avgMonthly)} · Final year real: ${formatEur(result.lastYearRealMonthly)}`,
      },
      {
        label: isNl ? "Totale intrestkost" : "Total interest paid",
        value: formatEur(result.totalInterest),
        detail: isNl
          ? `Totaal terugbetaald: ${formatEur(result.totalRepaid)}`
          : `Total repaid: ${formatEur(result.totalRepaid)}`,
      },
      ...(purpose === "investment"
        ? [
            {
              label: isNl ? "Netto huurrendement" : "Net rental yield",
              value: `${result.netYieldPct.toFixed(2)}%`,
              detail: isNl
                ? `Bruto: ${result.grossYieldPct.toFixed(2)}% · Netto huur: ${formatEur(result.netMonthlyRentAfterTax)}/m`
                : `Gross: ${result.grossYieldPct.toFixed(2)}% · Net rent: ${formatEur(result.netMonthlyRentAfterTax)}/m`,
            },
          ]
        : []),
    ],
    note: isNl
      ? "Registratierechten en jaarlijkse onroerende voorheffing worden automatisch berekend op basis van het gekozen gewest en geïndexeerd KI."
      : "Registration duties and annual property tax are automatically derived from your selected Belgian region and indexed cadastral income.",
  };

  return (
    <CalculatorExplainLayout isNl={isNl} explanation={explanation}>
      <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left: Property, Loan, Inflation & Tax Inputs */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
          <h3 className="text-sm font-semibold">
            {isNl
              ? "Aankoop, Lening, Inflatie & Fiscaliteit"
              : "Purchase, Mortgage, Inflation & Tax"}
          </h3>

          {/* Belgian Region & Purchase Purpose */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-500">
                {isNl ? "Gewest (België)" : "Region (Belgium)"}
              </label>
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs font-medium dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]">
                {(
                  [
                    { id: "flanders", nl: "Vlaanderen", en: "Flanders" },
                    { id: "brussels", nl: "Brussel", en: "Brussels" },
                    { id: "wallonia", nl: "Wallonië", en: "Wallonia" },
                  ] as const
                ).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRegion(r.id)}
                    className={`rounded-md py-1.5 transition ${
                      region === r.id
                        ? "bg-white text-slate-900 shadow-xs dark:bg-[var(--app-surface-elevated)] dark:text-white"
                        : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                    }`}
                  >
                    {isNl ? r.nl : r.en}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-500">
                {isNl ? "Type aankoop" : "Purchase type"}
              </label>
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs font-medium dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]">
                <button
                  type="button"
                  onClick={() => setPurpose("sole_home")}
                  className={`rounded-md py-1.5 transition ${
                    purpose === "sole_home"
                      ? "bg-white text-slate-900 shadow-xs dark:bg-[var(--app-surface-elevated)] dark:text-white"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                  }`}
                >
                  {isNl ? "Enige woning" : "Primary home"}
                </button>
                <button
                  type="button"
                  onClick={() => setPurpose("investment")}
                  className={`rounded-md py-1.5 transition ${
                    purpose === "investment"
                      ? "bg-white text-slate-900 shadow-xs dark:bg-[var(--app-surface-elevated)] dark:text-white"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                  }`}
                >
                  {isNl ? "2e / Investering" : "2nd / Investment"}
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300">
            {isNl ? result.regInfo.noteNl : result.regInfo.noteEn}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-500">
                {isNl ? "Aankoopprijs (€)" : "Purchase price (€)"}
              </label>
              <input
                type="number"
                min="0"
                step="5000"
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">
                {isNl ? "Renovatiebudget (€)" : "Renovation budget (€)"}
              </label>
              <input
                type="number"
                min="0"
                step="2500"
                value={renovation}
                onChange={(e) => setRenovation(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">
                {isNl ? "Notaris- & aktekosten (€)" : "Notary & deed fees (€)"}
              </label>
              <input
                type="number"
                min="0"
                step="250"
                value={notaryFees}
                onChange={(e) => setNotaryFees(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">
                {isNl ? "Eigen inbreng (€)" : "Down payment (€)"}
              </label>
              <input
                type="number"
                min="0"
                step="5000"
                value={downPayment}
                onChange={(e) => setDownPayment(e.target.value)}
                className={inputCls}
              />
            </div>
            {/* Opt-in Split Loans (Deelkredieten) */}
            <div className="sm:col-span-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]">
              <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-medium">
                <span>
                  {isNl
                    ? "Opsplitsen in deelkredieten (aparte rente & looptijd per schijf)"
                    : "Split into sub-loans / deelkredieten (own rate & term per tranche)"}
                </span>
                <input
                  type="checkbox"
                  checked={useSplitLoans}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setUseSplitLoans(checked);
                    if (checked && tranches.length === 2) {
                      const half = Math.round(result.loanAmount / 2);
                      const rest = Math.max(0, result.loanAmount - half);
                      setTranches((prev) => [
                        { ...prev[0]!, amountEur: String(half) },
                        { ...prev[1]!, amountEur: String(rest) },
                      ]);
                    }
                  }}
                  className="rounded border-slate-300"
                />
              </label>

              {useSplitLoans && (
                <div className="mt-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-500">
                      {isNl ? "Te lenen:" : "Target loan:"}{" "}
                      <strong className="text-slate-900 dark:text-white">
                        {formatEur(result.loanAmount)}
                      </strong>{" "}
                      · {isNl ? "Verdeeld:" : "Allocated:"}{" "}
                      <strong
                        className={
                          Math.abs(result.allocatedPrincipal - result.loanAmount) < 1
                            ? "text-emerald-500"
                            : "text-amber-500"
                        }
                      >
                        {formatEur(result.allocatedPrincipal)}
                      </strong>
                    </span>
                    {tranches.length < 4 && (
                      <button
                        type="button"
                        onClick={() =>
                          setTranches((prev) => [
                            ...prev,
                            {
                              id: `t-${Date.now()}`,
                              label: String(prev.length + 1),
                              amountEur: String(
                                Math.max(
                                  0,
                                  Math.round(result.loanAmount - result.allocatedPrincipal),
                                ),
                              ),
                              termYears: "15",
                              rateType: "fixed",
                              repaymentType: "annuity",
                              fixedRatePct: "3.00",
                              variableStartRatePct: "2.75",
                              rateCapPct: "2.00",
                              annualRateStepPct: "0.25",
                            },
                          ])
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium hover:bg-slate-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                      >
                        <Plus className="h-3 w-3" />
                        {isNl ? "Deelkrediet" : "Add tranche"}
                      </button>
                    )}
                  </div>

                  {tranches.map((tr, idx) => (
                    <div
                      key={tr.id}
                      className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">
                          {isNl ? `Deelkrediet ${idx + 1}` : `Sub-loan ${idx + 1}`}
                        </span>
                        {tranches.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setTranches((prev) => prev.filter((item) => item.id !== tr.id))
                            }
                            className="rounded p-0.5 text-slate-400 hover:text-rose-500"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <div>
                          <label className="mb-0.5 block text-[10px] text-slate-500">
                            {isNl ? "Bedrag (€)" : "Amount (€)"}
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="5000"
                            value={tr.amountEur}
                            onChange={(e) =>
                              setTranches((prev) =>
                                prev.map((item) =>
                                  item.id === tr.id
                                    ? { ...item, amountEur: e.target.value }
                                    : item,
                                ),
                              )
                            }
                            className={inputCls}
                          />
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[10px] text-slate-500">
                            {isNl ? "Looptijd (j)" : "Term (yr)"}
                          </label>
                          <input
                            type="number"
                            min="1"
                            max="40"
                            value={tr.termYears}
                            onChange={(e) =>
                              setTranches((prev) =>
                                prev.map((item) =>
                                  item.id === tr.id
                                    ? { ...item, termYears: e.target.value }
                                    : item,
                                ),
                              )
                            }
                            className={inputCls}
                          />
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[10px] text-slate-500">
                            {tr.rateType === "fixed"
                              ? isNl
                                ? "Rente (%)"
                                : "Rate (%)"
                              : isNl
                                ? "Start (%)"
                                : "Start (%)"}
                          </label>
                          <input
                            type="number"
                            min="0"
                            max="20"
                            step="0.05"
                            value={
                              tr.rateType === "fixed"
                                ? tr.fixedRatePct
                                : tr.variableStartRatePct
                            }
                            onChange={(e) =>
                              setTranches((prev) =>
                                prev.map((item) =>
                                  item.id === tr.id
                                    ? tr.rateType === "fixed"
                                      ? { ...item, fixedRatePct: e.target.value }
                                      : { ...item, variableStartRatePct: e.target.value }
                                    : item,
                                ),
                              )
                            }
                            className={inputCls}
                          />
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[10px] text-slate-500">
                            {isNl ? "Type / Aflossing" : "Type / Method"}
                          </label>
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setTranches((prev) =>
                                  prev.map((item) =>
                                    item.id === tr.id
                                      ? {
                                          ...item,
                                          rateType:
                                            item.rateType === "fixed" ? "variable" : "fixed",
                                        }
                                      : item,
                                  ),
                                )
                              }
                              className="flex-1 rounded border border-slate-200 px-1.5 py-1.5 text-[10px] font-medium dark:border-[var(--app-border)]"
                              title={isNl ? "Vast / Variabel" : "Fixed / Variable"}
                            >
                              {tr.rateType === "fixed"
                                ? isNl
                                  ? "Vast"
                                  : "Fix"
                                : "Var"}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setTranches((prev) =>
                                  prev.map((item) =>
                                    item.id === tr.id
                                      ? {
                                          ...item,
                                          repaymentType:
                                            item.repaymentType === "annuity"
                                              ? "degressive"
                                              : "annuity",
                                        }
                                      : item,
                                  ),
                                )
                              }
                              className="flex-1 rounded border border-slate-200 px-1.5 py-1.5 text-[10px] font-medium dark:border-[var(--app-border)]"
                              title={isNl ? "Annuïteit / Degressief" : "Annuity / Degressive"}
                            >
                              {tr.repaymentType === "annuity" ? "Ann" : "Deg"}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {!useSplitLoans && (
              <>
                <div>
                  <label className="mb-1 block text-xs text-slate-500">
                    {isNl ? "Looptijd (jaar)" : "Term (years)"}
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="40"
                    value={termYears}
                    onChange={(e) => setTermYears(e.target.value)}
                    className={inputCls}
                  />
                </div>

                {/* Fixed vs Variable Toggle */}
                <div>
                  <label className="mb-1 block text-xs text-slate-500">
                    {isNl ? "Type rentevoet" : "Interest rate type"}
                  </label>
                  <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs font-medium dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]">
                    <button
                      type="button"
                      onClick={() => setRateType("fixed")}
                      className={`rounded-md py-1.5 transition ${
                        rateType === "fixed"
                          ? "bg-white text-slate-900 shadow-xs dark:bg-[var(--app-surface-elevated)] dark:text-white"
                          : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {isNl ? "Vast" : "Fixed"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRateType("variable")}
                      className={`rounded-md py-1.5 transition ${
                        rateType === "variable"
                          ? "bg-white text-slate-900 shadow-xs dark:bg-[var(--app-surface-elevated)] dark:text-white"
                          : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {isNl ? "Variabel" : "Variable"}
                    </button>
                  </div>
                </div>

                {/* Annuity vs Degressive Toggle */}
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-slate-500">
                    {isNl ? "Aflossingsmethode" : "Repayment method"}
                  </label>
                  <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs font-medium dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]">
                    <button
                      type="button"
                      onClick={() => setRepaymentType("annuity")}
                      className={`rounded-md py-1.5 transition ${
                        repaymentType === "annuity"
                          ? "bg-white text-slate-900 shadow-xs dark:bg-[var(--app-surface-elevated)] dark:text-white"
                          : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {isNl ? "Annuïteit (vast maandbedrag)" : "Annuity (fixed payment)"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRepaymentType("degressive")}
                      className={`rounded-md py-1.5 transition ${
                        repaymentType === "degressive"
                          ? "bg-white text-slate-900 shadow-xs dark:bg-[var(--app-surface-elevated)] dark:text-white"
                          : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {isNl ? "Degressief (vast kapitaal)" : "Degressive (constant principal)"}
                    </button>
                  </div>
                </div>

                {rateType === "fixed" ? (
                  <div>
                    <label className="mb-1 block text-xs text-slate-500">
                      {isNl ? "Vaste rente (%)" : "Fixed interest rate (%)"}
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="20"
                      step="0.05"
                      value={fixedRatePct}
                      onChange={(e) => setFixedRatePct(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="mb-1 block text-xs text-slate-500">
                        {isNl ? "Startrente (%)" : "Starting rate (%)"}
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="20"
                        step="0.05"
                        value={variableStartRatePct}
                        onChange={(e) => setVariableStartRatePct(e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-500">
                        {isNl ? "Variabele cap (+ % max)" : "Variable cap (+ % max)"}
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="10"
                        step="0.25"
                        value={rateCapPct}
                        onChange={(e) => setRateCapPct(e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-500">
                        {isNl ? "Jaarlijkse rentestap (%)" : "Annual rate step (%)"}
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={annualRateStepPct}
                        onChange={(e) => setAnnualRateStepPct(e.target.value)}
                        className={inputCls}
                      />
                    </div>
                  </>
                )}
              </>
            )}

            <div>
              <label className="mb-1 block text-xs text-slate-500">
                {isNl ? "Verwachte inflatie (% / jaar)" : "Expected inflation (% / yr)"}
              </label>
              <input
                type="number"
                min="0"
                max="15"
                step="0.25"
                value={inflationPct}
                onChange={(e) => setInflationPct(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-500">
                {isNl ? "Niet-geïndexeerd KI (€)" : "Base Cadastral Income / KI (€)"}
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={cadastralIncome}
                onChange={(e) => setCadastralIncome(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-500">
                {isNl ? "Onroerende voorheffing (% op geïnd. KI)" : "Property tax (% of indexed KI)"}
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                value={ovEffectivePct}
                onChange={(e) => setOvEffectivePct(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-3 dark:border-[var(--app-border)]">
            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={includeRental}
                onChange={(e) => setIncludeRental(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>
                {isNl
                  ? "Verhuur / Tweede woning cashflow & fiscaliteit berekenen"
                  : "Include rental / second-home cashflow & Belgian tax"}
              </span>
            </label>

            {includeRental && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-slate-500">
                    {isNl ? "Type huurder (Belgische personenbelasting)" : "Tenant type (Belgian tax rule)"}
                  </label>
                  <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs font-medium dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]">
                    <button
                      type="button"
                      onClick={() => setTenantType("private")}
                      className={`rounded-md py-1.5 transition ${
                        tenantType === "private"
                          ? "bg-white text-slate-900 shadow-xs dark:bg-[var(--app-surface-elevated)] dark:text-white"
                          : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {isNl ? "Particulier (KI × 1,4)" : "Private (KI × 1.4)"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setTenantType("professional")}
                      className={`rounded-md py-1.5 transition ${
                        tenantType === "professional"
                          ? "bg-white text-slate-900 shadow-xs dark:bg-[var(--app-surface-elevated)] dark:text-white"
                          : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {isNl ? "Vennootschap (reële huur)" : "Company (actual rent)"}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-500">
                    {isNl ? "Bruto huur / maand (€)" : "Gross monthly rent (€)"}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={monthlyRent}
                    onChange={(e) => setMonthlyRent(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-500">
                    {isNl ? "Onderhoud & leegstand (%)" : "Maintenance & vacancy (%)"}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    value={maintenancePct}
                    onChange={(e) => setMaintenancePct(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-slate-500">
                    {isNl
                      ? "Marginaal belastingtarief incl. gemeentebelasting (%)"
                      : "Marginal income tax incl. municipal surcharge (%)"}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="60"
                    step="0.5"
                    value={marginalTaxPct}
                    onChange={(e) => setMarginalTaxPct(e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Summary Results */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
          <h3 className="text-sm font-semibold">
            {isNl ? "Overzicht lening, inflatie & fiscaliteit" : "Loan, Inflation & Tax Summary"}
          </h3>
          <div className="space-y-2 text-sm tabular-nums">
            <div className="flex justify-between text-slate-500">
              <span>
                {isNl
                  ? `Registratierechten (${result.regInfo.effectiveRatePct.toFixed(1)}%)`
                  : `Registration duties (${result.regInfo.effectiveRatePct.toFixed(1)}%)`}
              </span>
              <span>{formatEur(result.regCosts)}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>{isNl ? "Notaris- & aktekosten" : "Notary & deed fees"}</span>
              <span>{formatEur(result.notary)}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>{isNl ? "Totale projectkost" : "Total project cost"}</span>
              <span className="font-medium text-slate-900 dark:text-white">
                {formatEur(result.totalProjectCost)}
              </span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>{isNl ? "Te lenen bedrag" : "Loan amount"}</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {formatEur(result.loanAmount)}
              </span>
            </div>

            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold dark:border-[var(--app-border)]">
              <span>
                {useSplitLoans
                  ? isNl
                    ? "Startmaandlast (alle schijven)"
                    : "Starting monthly (all tranches)"
                  : isNl
                    ? "Maandelijkse aflossing (nominaal)"
                    : "Monthly payment (nominal)"}
              </span>
              <span className="text-emerald-500">
                {formatEur(useSplitLoans ? result.firstYearMonthly : result.avgMonthly)}
              </span>
            </div>
            {Number(inflationPct) > 0 && (
              <div className="flex justify-between text-xs text-slate-500">
                <span>
                  {isNl
                    ? `Reële maandlast in jaar ${result.maxYears} (koopkracht vandaag)`
                    : `Real monthly payment in year ${result.maxYears} (today's €)`}
                </span>
                <span className="font-medium text-blue-500">
                  {formatEur(result.lastYearRealMonthly)}
                </span>
              </div>
            )}
            {(useSplitLoans ||
              repaymentType === "degressive" ||
              (rateType === "variable" && Number(rateCapPct) > 0)) && (
              <div className="flex justify-between text-xs text-slate-500">
                <span>
                  {repaymentType === "degressive" && !useSplitLoans
                    ? isNl
                      ? "Maandlast (eind – start)"
                      : "Monthly range (end – start)"
                    : isNl
                      ? "Bandbreedte (min – max)"
                      : "Range (min – max)"}
                </span>
                <span>
                  {formatEur(result.minMonthly)} – {formatEur(result.maxMonthly)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-slate-500">
              <span>
                {isNl
                  ? `Totaal intrest (${result.totalMonths} mnd)`
                  : `Total interest (${result.totalMonths} mo)`}
              </span>
              <span className="text-amber-500">
                {formatEur(result.totalInterest)}
              </span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>{isNl ? "Totaal afbetaald (nominaal)" : "Total repaid (nominal)"}</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {formatEur(result.totalRepaid)}
              </span>
            </div>
            {Number(inflationPct) > 0 && (
              <div className="flex justify-between text-xs text-slate-500">
                <span>{isNl ? "Totaal afbetaald (reëel in € vandaag)" : "Total repaid (real today's €)"}</span>
                <span className="font-medium text-blue-500">
                  {formatEur(result.totalRealRepaid)}
                </span>
              </div>
            )}

            {/* Belgian Ongoing Property Tax Summary */}
            <div className="mt-3 space-y-1.5 border-t border-slate-200 pt-3 dark:border-[var(--app-border)]">
              <div className="flex justify-between text-xs text-slate-500">
                <span>
                  {isNl ? "Geïndexeerd KI (×2,2446)" : "Indexed KI (×2.2446)"}
                </span>
                <span>{formatEur(result.indexedKi)}</span>
              </div>
              <div className="flex justify-between text-xs text-slate-500">
                <span>
                  {isNl ? "Jaarlijkse onroerende voorheffing (OV)" : "Annual property tax (OV)"}
                </span>
                <span className="text-amber-500">{formatEur(result.annualOvEur)}</span>
              </div>
            </div>

            {includeRental && (
              <div className="mt-3 space-y-1.5 border-t border-slate-200 pt-3 dark:border-[var(--app-border)]">
                <div className="flex justify-between text-xs text-slate-500">
                  <span>
                    {isNl ? "Jaarlijkse personenbelasting op huur" : "Annual rental income tax"}
                  </span>
                  <span className="text-amber-500">
                    {formatEur(result.annualRentalTaxEur)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>
                    {isNl ? "Netto huur / mnd (na OV, belasting & onderhoud)" : "Net rent / mo (after OV, tax & maint.)"}
                  </span>
                  <span className="text-emerald-500">
                    {formatEur(result.netMonthlyRentAfterTax)}
                  </span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span>{isNl ? "Maandelijkse opleg (na belastingen)" : "Monthly top-up (after tax)"}</span>
                  <span
                    className={
                      result.monthlyTopUp > 0 ? "text-amber-500" : "text-emerald-500"
                    }
                  >
                    {formatEur(result.monthlyTopUp, { signed: true })}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-slate-500">
                  <span>{isNl ? "Bruto / netto huurrendement" : "Gross / net yield"}</span>
                  <span>
                    {result.grossYieldPct.toFixed(2)}% / {result.netYieldPct.toFixed(2)}%
                  </span>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowSchedule((prev) => !prev)}
            className="text-xs font-medium text-blue-600 hover:underline dark:text-[var(--app-accent-text)]"
          >
            {showSchedule
              ? isNl
                ? "Verberg aflossingstabel"
                : "Hide amortization schedule"
              : isNl
                ? "Toon jaarlijkse aflossingstabel"
                : "Show yearly amortization schedule"}
          </button>
        </div>
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Graph 1: Principal vs Interest & Remaining Balance */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
          <h3 className="mb-3 text-sm font-semibold">
            {isNl ? "Kapitaal vs. Intrest & Restschuld" : "Principal vs. Interest & Balance"}
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={result.yearlyRows}>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.12} vertical={false} />
                <XAxis
                  dataKey="year"
                  tick={{ fontSize: 11, fill: "currentColor", opacity: 0.65 }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="left"
                  tickFormatter={(v: number) => `€${(v / 1000).toFixed(0)}k`}
                  tick={{ fontSize: 11, fill: "currentColor", opacity: 0.65 }}
                  tickLine={false}
                  width={52}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tickFormatter={(v: number) => `€${(v / 1000).toFixed(0)}k`}
                  tick={{ fontSize: 11, fill: "currentColor", opacity: 0.65 }}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  formatter={(value, name) => [
                    formatEur(typeof value === "number" ? value : Number(value)),
                    String(name),
                  ]}
                  contentStyle={{
                    backgroundColor: "var(--app-surface)",
                    borderColor: "var(--app-border)",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar
                  yAxisId="left"
                  dataKey="principalPaid"
                  stackId="a"
                  name={isNl ? "Kapitaal" : "Principal"}
                  fill="#10b981"
                  isAnimationActive={false}
                />
                <Bar
                  yAxisId="left"
                  dataKey="interestPaid"
                  stackId="a"
                  name={isNl ? "Intrest" : "Interest"}
                  fill="#f59e0b"
                  isAnimationActive={false}
                />
                <Area
                  yAxisId="right"
                  type="monotone"
                  dataKey="endingBalance"
                  name={isNl ? "Restschuld" : "Remaining Balance"}
                  stroke="#3b82f6"
                  fill="#3b82f6"
                  fillOpacity={0.1}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Graph 2: Nominal vs Inflation-Adjusted Monthly Payment */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
          <h3 className="mb-3 text-sm font-semibold">
            {isNl
              ? "Maandlast: Nominaal vs. Reëel (na inflatie)"
              : "Monthly Payment: Nominal vs. Real (after inflation)"}
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={result.yearlyRows}>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.12} vertical={false} />
                <XAxis
                  dataKey="year"
                  tick={{ fontSize: 11, fill: "currentColor", opacity: 0.65 }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v: number) => `€${v.toFixed(0)}`}
                  tick={{ fontSize: 11, fill: "currentColor", opacity: 0.65 }}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  formatter={(value, name) => [
                    formatEur(typeof value === "number" ? value : Number(value)),
                    String(name),
                  ]}
                  contentStyle={{
                    backgroundColor: "var(--app-surface)",
                    borderColor: "var(--app-border)",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Line
                  type="monotone"
                  dataKey="avgMonthlyPayment"
                  name={isNl ? "Nominaal / mnd" : "Nominal / mo"}
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="realMonthlyPayment"
                  name={isNl ? "Reëel (€ vandaag)" : "Real (today's €)"}
                  stroke="#3b82f6"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={false}
                  isAnimationActive={false}
                />
                {includeRental && (
                  <Line
                    type="monotone"
                    dataKey="indexedMonthlyNetRent"
                    name={isNl ? "Geïndexeerde netto huur" : "Indexed net rent"}
                    stroke="#8b5cf6"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {showSchedule && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]">
                <th className="px-4 py-2.5">{isNl ? "Jaar" : "Year"}</th>
                <th className="px-4 py-2.5 text-right">{isNl ? "Rente" : "Rate"}</th>
                <th className="px-4 py-2.5 text-right">{isNl ? "Maandbedrag" : "Monthly"}</th>
                <th className="px-4 py-2.5 text-right">{isNl ? "Reëel (€ vandaag)" : "Real (today's €)"}</th>
                <th className="px-4 py-2.5 text-right">{isNl ? "Kapitaal" : "Principal"}</th>
                <th className="px-4 py-2.5 text-right">{isNl ? "Intrest" : "Interest"}</th>
                <th className="px-4 py-2.5 text-right">{isNl ? "Eindsaldo" : "Ending balance"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {result.yearlyRows.map((row) => {
                const calendarYear = new Date().getFullYear() + row.year - 1;
                return (
                <tr key={row.year}>
                  <td className="px-4 py-2 font-medium whitespace-nowrap">
                    {row.year}{" "}
                    <span className="text-xs font-normal text-slate-400">
                      ({calendarYear})
                    </span>
                  </td>
                  <td className="px-4 py-2 text-right">{row.annualRatePct.toFixed(2)}%</td>
                  <td className="px-4 py-2 text-right">{formatEur(row.avgMonthlyPayment)}</td>
                  <td className="px-4 py-2 text-right text-blue-500">
                    {formatEur(row.realMonthlyPayment)}
                  </td>
                  <td className="px-4 py-2 text-right text-emerald-500">
                    {formatEur(row.principalPaid)}
                  </td>
                  <td className="px-4 py-2 text-right text-amber-500">
                    {formatEur(row.interestPaid)}
                  </td>
                  <td className="px-4 py-2 text-right font-medium">
                    {formatEur(row.endingBalance)}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      </div>
    </CalculatorExplainLayout>
  );
}
