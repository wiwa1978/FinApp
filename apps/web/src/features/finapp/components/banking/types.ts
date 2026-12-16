export interface BankAccountItem {
  id: string;
  connectionId: string | null;
  externalAccountUid: string | null;
  name: string;
  institution: string;
  iban: string | null;
  currency: string;
  accountType: "CHECKING" | "SAVINGS" | "CARD";
  balanceEur: number;
  isSynced: boolean;
  lastSyncedAt: string | null;
}

export interface BankCategoryItem {
  id: string;
  name: string;
  kind: "EXPENSE" | "INCOME" | "TRANSFER";
  color: string;
  monthlyBudgetEur: number | null;
}

export interface BankTransactionItem {
  id: string;
  bankAccountId: string;
  accountName: string | null;
  categoryId: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  date: string;
  description: string;
  merchantName: string | null;
  amountEur: number;
  kind: "EXPENSE" | "INCOME" | "TRANSFER";
  source: "MANUAL" | "ENABLE_BANKING";
}

export interface BankingSummary {
  month: string;
  prevMonth: string;
  dayOfMonth: number;
  daysInMonth: number;
  totalBalanceEur: number;
  accountCount: number;
  syncedAccountCount: number;
  monthIncomeEur: number;
  monthExpensesEur: number;
  monthNetEur: number;
  prevMonthSavingsEur: number;
  dailyAverageEur: number;
  projectedMonthEndEur: number;
  deltaVsPrevDayEur: number;
  deltaPctVsPrevDay: number;
  averageExpensesEur: number;
  monthByMonth: Array<{
    month: string;
    label: string;
    incomeEur: number;
    expensesEur: number;
    projectedEur: number | null;
  }>;
  burnRateSeries: Array<{
    day: number;
    currentEur: number | null;
    previousEur: number;
  }>;
  byCategory: Array<{
    categoryId: string;
    name: string;
    color: string;
    kind: "EXPENSE" | "INCOME" | "TRANSFER";
    amountEur: number;
    prevAmountEur: number;
    sharePct: number;
    deltaPct: number;
    monthlyBudgetEur: number | null;
  }>;
  biggestMovers: Array<{
    categoryId: string;
    name: string;
    color: string;
    amountEur: number;
    prevAmountEur: number;
    deltaEur: number;
    deltaPct: number;
  }>;
  topMerchants: Array<{
    name: string;
    count: number;
    totalEur: number;
  }>;
  totalBudgetEur: number;
  totalBudgetSpentEur: number;
  monthlyInsights: Array<{
    month: string;
    incomeEur: number;
    expensesEur: number;
    netSavingsEur: number;
    savingsRatePct: number;
  }>;
}

export function maskIban(iban: string | null): string {
  if (!iban) return "No IBAN";
  const clean = iban.replace(/\s+/g, "");
  if (clean.length <= 8) return clean;
  return `${clean.slice(0, 4)} •••• ${clean.slice(-4)}`;
}

export function shiftMonthStr(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y!, m! - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function formatMonthTitle(month: string, locale: "nl" | "en"): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y!, m! - 1, 1));
  return d.toLocaleString(locale === "nl" ? "nl-BE" : "en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
