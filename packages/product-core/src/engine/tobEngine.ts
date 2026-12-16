export type TobBracketKey = "0.12" | "0.35" | "1.32" | "0";

export interface TobTransactionInput {
  id: string;
  date: string; // YYYY-MM-DD
  accountId: string;
  accountName: string;
  withholdsTob: boolean;
  ownershipShare: number;
  isin: string;
  instrumentName: string;
  type: "BUY" | "SELL" | "SPLIT" | "TRANSFER_IN" | "TRANSFER_OUT";
  tradeAmountEur: number;
  tobRate: number;
  tobCapEur: number;
  recordedTobEur: number;
}

export interface TobBracketSummary {
  bracket: TobBracketKey;
  ratePct: number;
  capEur: number;
  tradeCount: number;
  taxableBaseEur: number;
  tobDueEur: number;
}

export interface TobBiMonthlyPeriod {
  periodIndex: number; // 1..6
  label: string; // e.g. "Jan–Feb 2026"
  deadlineDate: string; // YYYY-MM-DD (last working day of 2nd following month)
  tradeCount: number;
  taxableBaseEur: number;
  tobDueEur: number;
  byBracket: TobBracketSummary[];
}

export interface TobSummaryResult {
  taxYear: number;
  totalTobPaidAllAccountsEur: number;
  totalWithheldByBrokersEur: number;
  totalSelfDeclareDueEur: number;
  allAccountsByBracket: TobBracketSummary[];
  biMonthlyDeclarations: TobBiMonthlyPeriod[];
  hasSelfDeclareAccounts: boolean;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function calculateSingleTradeTob(
  tradeAmountEur: number,
  tobRate: number,
  tobCapEur: number
): number {
  if (tradeAmountEur <= 0 || tobRate <= 0) return 0;
  return round2(Math.min(tradeAmountEur * tobRate, tobCapEur));
}

function classifyBracket(rate: number): {
  key: TobBracketKey;
  ratePct: number;
  capEur: number;
} {
  if (rate <= 0) return { key: "0", ratePct: 0, capEur: 0 };
  if (rate <= 0.0015) return { key: "0.12", ratePct: 0.12, capEur: 1300 };
  if (rate <= 0.005) return { key: "0.35", ratePct: 0.35, capEur: 1600 };
  return { key: "1.32", ratePct: 1.32, capEur: 4000 };
}

function lastWorkingDayOfMonth(year: number, month1Based: number): string {
  // Date.UTC(year, month1Based, 0) gives last calendar day of month1Based
  const d = new Date(Date.UTC(year, month1Based, 0));
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) {
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return d.toISOString().slice(0, 10);
}

const BI_MONTHLY_META = [
  { idx: 1, months: [1, 2], label: "Jan–Feb", dueMonth: 4, yearOffset: 0 },
  { idx: 2, months: [3, 4], label: "Mrt–Apr", dueMonth: 6, yearOffset: 0 },
  { idx: 3, months: [5, 6], label: "Mei–Jun", dueMonth: 8, yearOffset: 0 },
  { idx: 4, months: [7, 8], label: "Jul–Aug", dueMonth: 10, yearOffset: 0 },
  { idx: 5, months: [9, 10], label: "Sep–Okt", dueMonth: 12, yearOffset: 0 },
  { idx: 6, months: [11, 12], label: "Nov–Dec", dueMonth: 2, yearOffset: 1 },
];

function emptyBrackets(): Map<TobBracketKey, TobBracketSummary> {
  return new Map<TobBracketKey, TobBracketSummary>([
    [
      "0.12",
      {
        bracket: "0.12",
        ratePct: 0.12,
        capEur: 1300,
        tradeCount: 0,
        taxableBaseEur: 0,
        tobDueEur: 0,
      },
    ],
    [
      "0.35",
      {
        bracket: "0.35",
        ratePct: 0.35,
        capEur: 1600,
        tradeCount: 0,
        taxableBaseEur: 0,
        tobDueEur: 0,
      },
    ],
    [
      "1.32",
      {
        bracket: "1.32",
        ratePct: 1.32,
        capEur: 4000,
        tradeCount: 0,
        taxableBaseEur: 0,
        tobDueEur: 0,
      },
    ],
  ]);
}

export function computeTobSummary(params: {
  taxYear: number;
  transactions: TobTransactionInput[];
}): TobSummaryResult {
  const { taxYear, transactions } = params;
  const yearPrefix = `${taxYear}-`;
  const trades = transactions.filter(
    (t) =>
      (t.type === "BUY" || t.type === "SELL") && t.date.startsWith(yearPrefix)
  );

  const allBrackets = emptyBrackets();
  let totalWithheld = 0;
  let totalSelfDeclare = 0;
  let hasSelfDeclareAccounts = false;

  const periodBuckets = BI_MONTHLY_META.map((m) => ({
    ...m,
    brackets: emptyBrackets(),
    tradeCount: 0,
    taxableBaseEur: 0,
    tobDueEur: 0,
  }));

  for (const tx of trades) {
    if (!tx.withholdsTob) hasSelfDeclareAccounts = true;

    const scaledBase = round2(tx.tradeAmountEur * tx.ownershipShare);
    const computedTob =
      tx.recordedTobEur > 0
        ? round2(tx.recordedTobEur * tx.ownershipShare)
        : calculateSingleTradeTob(scaledBase, tx.tobRate, tx.tobCapEur);

    const bInfo = classifyBracket(tx.tobRate);
    if (bInfo.key !== "0") {
      const target = allBrackets.get(bInfo.key)!;
      target.tradeCount += 1;
      target.taxableBaseEur = round2(target.taxableBaseEur + scaledBase);
      target.tobDueEur = round2(target.tobDueEur + computedTob);
    }

    if (tx.withholdsTob) {
      totalWithheld = round2(totalWithheld + computedTob);
    } else {
      totalSelfDeclare = round2(totalSelfDeclare + computedTob);
      const month = Number(tx.date.slice(5, 7));
      const period = periodBuckets.find((p) => p.months.includes(month));
      if (period) {
        period.tradeCount += 1;
        period.taxableBaseEur = round2(period.taxableBaseEur + scaledBase);
        period.tobDueEur = round2(period.tobDueEur + computedTob);
        if (bInfo.key !== "0") {
          const pb = period.brackets.get(bInfo.key)!;
          pb.tradeCount += 1;
          pb.taxableBaseEur = round2(pb.taxableBaseEur + scaledBase);
          pb.tobDueEur = round2(pb.tobDueEur + computedTob);
        }
      }
    }
  }

  const biMonthlyDeclarations: TobBiMonthlyPeriod[] = periodBuckets.map((p) => ({
    periodIndex: p.idx,
    label: `${p.label} ${taxYear}`,
    deadlineDate: lastWorkingDayOfMonth(taxYear + p.yearOffset, p.dueMonth),
    tradeCount: p.tradeCount,
    taxableBaseEur: p.taxableBaseEur,
    tobDueEur: p.tobDueEur,
    byBracket: Array.from(p.brackets.values()),
  }));

  return {
    taxYear,
    totalTobPaidAllAccountsEur: round2(totalWithheld + totalSelfDeclare),
    totalWithheldByBrokersEur: round2(totalWithheld),
    totalSelfDeclareDueEur: round2(totalSelfDeclare),
    allAccountsByBracket: Array.from(allBrackets.values()),
    biMonthlyDeclarations,
    hasSelfDeclareAccounts,
  };
}
