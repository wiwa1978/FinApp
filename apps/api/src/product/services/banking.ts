import crypto from "node:crypto";
import { and, asc, desc, eq, inArray, like, sql } from "drizzle-orm";
import type { PlatformDb } from "@platform/platform-db";
import {
  bankAccounts,
  bankCategories,
  bankConnections,
  bankTransactions,
  type BankAccountType,
  type BankTransactionKind,
  type BankTransactionSource,
} from "@product/db";

const DEFAULT_CATEGORIES: Array<{
  id: string;
  name: string;
  kind: BankTransactionKind;
  color: string;
  monthlyBudgetEur: number | null;
  sortOrder: number;
}> = [
  { id: "cat-rent", name: "Rent & mortgage", kind: "EXPENSE", color: "#60a5fa", monthlyBudgetEur: 950, sortOrder: 1 },
  { id: "cat-utilities", name: "Utilities", kind: "EXPENSE", color: "#eab308", monthlyBudgetEur: 250, sortOrder: 2 },
  { id: "cat-groceries", name: "Groceries", kind: "EXPENSE", color: "#3ecf72", monthlyBudgetEur: 400, sortOrder: 3 },
  { id: "cat-transport", name: "Transport", kind: "EXPENSE", color: "#38bdf8", monthlyBudgetEur: 180, sortOrder: 4 },
  { id: "cat-dining", name: "Dining & cafés", kind: "EXPENSE", color: "#f97316", monthlyBudgetEur: 200, sortOrder: 5 },
  { id: "cat-shopping", name: "Shopping", kind: "EXPENSE", color: "#a78bfa", monthlyBudgetEur: 200, sortOrder: 6 },
  { id: "cat-health", name: "Health", kind: "EXPENSE", color: "#f43f5e", monthlyBudgetEur: 100, sortOrder: 7 },
  { id: "cat-subscriptions", name: "Subscriptions", kind: "EXPENSE", color: "#14b8a6", monthlyBudgetEur: 80, sortOrder: 8 },
  { id: "cat-entertainment", name: "Entertainment", kind: "EXPENSE", color: "#ec4899", monthlyBudgetEur: 120, sortOrder: 9 },
  { id: "cat-insurance", name: "Insurance", kind: "EXPENSE", color: "#8b5cf6", monthlyBudgetEur: 150, sortOrder: 10 },
  { id: "cat-other-exp", name: "Other", kind: "EXPENSE", color: "#94a3b8", monthlyBudgetEur: 155, sortOrder: 11 },
  { id: "cat-salary", name: "Salary & income", kind: "INCOME", color: "#22c55e", monthlyBudgetEur: null, sortOrder: 20 },
  { id: "cat-refunds", name: "Refunds & interest", kind: "INCOME", color: "#10b981", monthlyBudgetEur: null, sortOrder: 21 },
  { id: "cat-transfers", name: "Transfers", kind: "TRANSFER", color: "#64748b", monthlyBudgetEur: null, sortOrder: 30 },
];

export async function ensureDefaultBankCategories(db: PlatformDb, userId: string): Promise<void> {
  const existing = await db
    .select({ id: bankCategories.id })
    .from(bankCategories)
    .where(eq(bankCategories.userId, userId))
    .limit(1);
  if (existing.length > 0) return;

  const now = new Date().toISOString();
  for (const cat of DEFAULT_CATEGORIES) {
    await db
      .insert(bankCategories)
      .values({
        id: `${userId}:${cat.id}`,
        userId,
        name: cat.name,
        kind: cat.kind,
        color: cat.color,
        monthlyBudgetEur: cat.monthlyBudgetEur,
        sortOrder: cat.sortOrder,
        createdAt: now,
      })
      .onConflictDoNothing();
  }
}

export async function listBankAccounts(db: PlatformDb, userId: string) {
  return db
    .select()
    .from(bankAccounts)
    .where(eq(bankAccounts.userId, userId))
    .orderBy(asc(bankAccounts.createdAt));
}

export async function createBankAccount(
  db: PlatformDb,
  userId: string,
  input: {
    name: string;
    institution?: string;
    iban?: string | null;
    currency?: string;
    accountType?: BankAccountType;
    balanceEur?: number;
    connectionId?: string | null;
    externalAccountUid?: string | null;
    isSynced?: boolean;
  }
) {
  const now = new Date().toISOString();
  const id = `bank-acc-${crypto.randomUUID()}`;
  const row = {
    id,
    userId,
    connectionId: input.connectionId ?? null,
    externalAccountUid: input.externalAccountUid ?? null,
    name: input.name.trim(),
    institution: input.institution?.trim() || "Manual",
    iban: input.iban?.trim() || null,
    currency: input.currency?.trim().toUpperCase() || "EUR",
    accountType: input.accountType ?? ("CHECKING" as BankAccountType),
    balanceEur: Number.isFinite(input.balanceEur) ? Number(input.balanceEur) : 0,
    isSynced: Boolean(input.isSynced),
    lastSyncedAt: input.isSynced ? now : null,
    createdAt: now,
    updatedAt: now,
  };
  await db.insert(bankAccounts).values(row);
  return row;
}

export async function updateBankAccount(
  db: PlatformDb,
  userId: string,
  id: string,
  patch: {
    name?: string;
    institution?: string;
    iban?: string | null;
    accountType?: BankAccountType;
    balanceEur?: number;
  }
) {
  const now = new Date().toISOString();
  const [existing] = await db
    .select()
    .from(bankAccounts)
    .where(and(eq(bankAccounts.id, id), eq(bankAccounts.userId, userId)))
    .limit(1);
  if (!existing) return null;

  const updated = {
    name: patch.name !== undefined ? patch.name.trim() : existing.name,
    institution:
      patch.institution !== undefined ? patch.institution.trim() : existing.institution,
    iban: patch.iban !== undefined ? (patch.iban?.trim() || null) : existing.iban,
    accountType: patch.accountType ?? existing.accountType,
    balanceEur:
      patch.balanceEur !== undefined && Number.isFinite(patch.balanceEur)
        ? Number(patch.balanceEur)
        : existing.balanceEur,
    updatedAt: now,
  };
  await db.update(bankAccounts).set(updated).where(and(eq(bankAccounts.id, id), eq(bankAccounts.userId, userId)));
  return { ...existing, ...updated };
}

export async function deleteBankAccount(db: PlatformDb, userId: string, id: string): Promise<boolean> {
  const deleted = await db
    .delete(bankAccounts)
    .where(and(eq(bankAccounts.id, id), eq(bankAccounts.userId, userId)))
    .returning({ id: bankAccounts.id });
  return deleted.length > 0;
}

export async function listBankCategories(db: PlatformDb, userId: string) {
  await ensureDefaultBankCategories(db, userId);
  return db
    .select()
    .from(bankCategories)
    .where(eq(bankCategories.userId, userId))
    .orderBy(asc(bankCategories.sortOrder), asc(bankCategories.name));
}

export async function createBankCategory(
  db: PlatformDb,
  userId: string,
  input: {
    name: string;
    kind: BankTransactionKind;
    color?: string;
    monthlyBudgetEur?: number | null;
  }
) {
  await ensureDefaultBankCategories(db, userId);
  const now = new Date().toISOString();
  const id = `cat-${crypto.randomUUID()}`;
  const row = {
    id,
    userId,
    name: input.name.trim(),
    kind: input.kind,
    color: input.color || "#3ecf72",
    monthlyBudgetEur: input.monthlyBudgetEur ?? null,
    sortOrder: 50,
    createdAt: now,
  };
  await db.insert(bankCategories).values(row);
  return row;
}

export async function updateBankCategory(
  db: PlatformDb,
  userId: string,
  id: string,
  patch: {
    name?: string;
    color?: string;
    monthlyBudgetEur?: number | null;
  }
) {
  const [existing] = await db
    .select()
    .from(bankCategories)
    .where(and(eq(bankCategories.id, id), eq(bankCategories.userId, userId)))
    .limit(1);
  if (!existing) return null;

  const updated = {
    name: patch.name !== undefined ? patch.name.trim() : existing.name,
    color: patch.color !== undefined ? patch.color : existing.color,
    monthlyBudgetEur:
      patch.monthlyBudgetEur !== undefined
        ? patch.monthlyBudgetEur
        : existing.monthlyBudgetEur,
  };
  await db.update(bankCategories).set(updated).where(and(eq(bankCategories.id, id), eq(bankCategories.userId, userId)));
  return { ...existing, ...updated };
}

export async function deleteBankCategory(db: PlatformDb, userId: string, id: string): Promise<boolean> {
  const deleted = await db
    .delete(bankCategories)
    .where(and(eq(bankCategories.id, id), eq(bankCategories.userId, userId)))
    .returning({ id: bankCategories.id });
  return deleted.length > 0;
}

export async function listBankTransactions(
  db: PlatformDb,
  userId: string,
  filters?: {
    accountId?: string;
    month?: string;
    kind?: BankTransactionKind;
    categoryId?: string;
    search?: string;
    limit?: number;
  }
) {
  await ensureDefaultBankCategories(db, userId);
  const userAccounts = await db
    .select({ id: bankAccounts.id })
    .from(bankAccounts)
    .where(eq(bankAccounts.userId, userId));
  const accountIds = userAccounts.map((a) => a.id);
  if (accountIds.length === 0) return [];

  const conditions = [inArray(bankTransactions.bankAccountId, accountIds)];
  if (filters?.accountId) {
    if (!accountIds.includes(filters.accountId)) return [];
    conditions.push(eq(bankTransactions.bankAccountId, filters.accountId));
  }
  if (filters?.month) {
    conditions.push(like(bankTransactions.date, `${filters.month}%`));
  }
  if (filters?.kind) {
    conditions.push(eq(bankTransactions.kind, filters.kind));
  }
  if (filters?.categoryId) {
    conditions.push(eq(bankTransactions.categoryId, filters.categoryId));
  }
  if (filters?.search?.trim()) {
    const q = `%${filters.search.trim().toLowerCase()}%`;
    conditions.push(
      sql`(lower(${bankTransactions.description}) LIKE ${q} OR lower(coalesce(${bankTransactions.merchantName}, '')) LIKE ${q})`
    );
  }

  return db
    .select({
      id: bankTransactions.id,
      bankAccountId: bankTransactions.bankAccountId,
      accountName: bankAccounts.name,
      categoryId: bankTransactions.categoryId,
      categoryName: bankCategories.name,
      categoryColor: bankCategories.color,
      externalId: bankTransactions.externalId,
      date: bankTransactions.date,
      description: bankTransactions.description,
      merchantName: bankTransactions.merchantName,
      amountEur: bankTransactions.amountEur,
      kind: bankTransactions.kind,
      source: bankTransactions.source,
      createdAt: bankTransactions.createdAt,
    })
    .from(bankTransactions)
    .leftJoin(bankAccounts, eq(bankTransactions.bankAccountId, bankAccounts.id))
    .leftJoin(bankCategories, eq(bankTransactions.categoryId, bankCategories.id))
    .where(and(...conditions))
    .orderBy(desc(bankTransactions.date), desc(bankTransactions.createdAt))
    .limit(filters?.limit ?? 500);
}

export async function createBankTransaction(
  db: PlatformDb,
  userId: string,
  input: {
    bankAccountId: string;
    categoryId?: string | null;
    date: string;
    description: string;
    merchantName?: string | null;
    amountEur: number;
    kind: BankTransactionKind;
    source?: BankTransactionSource;
    externalId?: string | null;
    adjustAccountBalance?: boolean;
  }
) {
  await ensureDefaultBankCategories(db, userId);
  const [acc] = await db
    .select()
    .from(bankAccounts)
    .where(and(eq(bankAccounts.id, input.bankAccountId), eq(bankAccounts.userId, userId)))
    .limit(1);
  if (!acc) {
    throw new Error(`Bank account not found: ${input.bankAccountId}`);
  }

  const now = new Date().toISOString();
  const id = `btx-${crypto.randomUUID()}`;
  const signedAmount =
    input.kind === "EXPENSE"
      ? -Math.abs(input.amountEur)
      : input.kind === "INCOME"
        ? Math.abs(input.amountEur)
        : input.amountEur;

  const row = {
    id,
    bankAccountId: input.bankAccountId,
    categoryId: input.categoryId ?? null,
    externalId: input.externalId ?? null,
    date: input.date,
    description: input.description.trim(),
    merchantName: input.merchantName?.trim() || input.description.trim(),
    amountEur: signedAmount,
    kind: input.kind,
    source: input.source ?? ("MANUAL" as BankTransactionSource),
    createdAt: now,
  };

  await db.insert(bankTransactions).values(row);

  if (input.adjustAccountBalance !== false) {
    await db.update(bankAccounts)
      .set({ balanceEur: acc.balanceEur + signedAmount, updatedAt: now })
      .where(eq(bankAccounts.id, acc.id));
  }

  return row;
}

export async function deleteBankTransaction(db: PlatformDb, userId: string, id: string): Promise<boolean> {
  const userAccounts = await db
    .select({ id: bankAccounts.id })
    .from(bankAccounts)
    .where(eq(bankAccounts.userId, userId));
  const accountIds = userAccounts.map((a) => a.id);
  if (accountIds.length === 0) return false;

  const [existing] = await db
    .select()
    .from(bankTransactions)
    .where(and(eq(bankTransactions.id, id), inArray(bankTransactions.bankAccountId, accountIds)))
    .limit(1);
  if (!existing) return false;

  const deleted = await db
    .delete(bankTransactions)
    .where(eq(bankTransactions.id, id))
    .returning({ id: bankTransactions.id });
  if (deleted.length > 0 && existing.source === "MANUAL") {
    const [acc] = await db
      .select()
      .from(bankAccounts)
      .where(eq(bankAccounts.id, existing.bankAccountId))
      .limit(1);
    if (acc) {
      await db.update(bankAccounts)
        .set({
          balanceEur: acc.balanceEur - existing.amountEur,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(bankAccounts.id, acc.id));
    }
  }
  return deleted.length > 0;
}

function shiftMonth(month: string, delta: number): string {
  const [yStr, mStr] = month.split("-");
  const d = new Date(Date.UTC(Number(yStr), Number(mStr) - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthShortLabel(month: string): string {
  const [yStr, mStr] = month.split("-");
  const d = new Date(Date.UTC(Number(yStr), Number(mStr) - 1, 1));
  return d.toLocaleString("en-US", { month: "short", timeZone: "UTC" }).toUpperCase();
}

export function getCurrentMonthStr(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export async function getBankingDashboardSummary(db: PlatformDb, userId: string, targetMonth?: string) {
  await ensureDefaultBankCategories(db, userId);
  const now = new Date();
  const month = targetMonth && /^\d{4}-\d{2}$/.test(targetMonth)
    ? targetMonth
    : getCurrentMonthStr(now);
  const prevMonth = shiftMonth(month, -1);

  const accounts = await listBankAccounts(db, userId);
  const categories = await listBankCategories(db, userId);
  const accountIds = accounts.map((a) => a.id);
  const allTx = accountIds.length > 0
    ? await db.select().from(bankTransactions).where(inArray(bankTransactions.bankAccountId, accountIds))
    : [];
  const connections = await db
    .select()
    .from(bankConnections)
    .where(eq(bankConnections.userId, userId));

  const totalBalanceEur = accounts.reduce((sum, a) => sum + a.balanceEur, 0);
  const syncedAccountCount = accounts.filter((a) => a.isSynced).length;

  // Month-by-month (last 9 months ending at `month`)
  const monthKeys = Array.from({ length: 9 }, (_, i) => shiftMonth(month, i - 8));
  const monthTotals = new Map<string, { income: number; expenses: number }>();
  for (const k of monthKeys) monthTotals.set(k, { income: 0, expenses: 0 });

  for (const tx of allTx) {
    const m = tx.date.slice(0, 7);
    const bucket = monthTotals.get(m);
    if (!bucket) continue;
    if (tx.kind === "INCOME") bucket.income += Math.abs(tx.amountEur);
    else if (tx.kind === "EXPENSE") bucket.expenses += Math.abs(tx.amountEur);
  }

  const [yNum, mNum] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(yNum!, mNum!, 0)).getUTCDate();
  const isCurrentMonth = month === getCurrentMonthStr(now);
  const dayOfMonth = isCurrentMonth ? Math.max(1, now.getDate()) : daysInMonth;

  const curBucket = monthTotals.get(month) ?? { income: 0, expenses: 0 };
  const prevBucket = monthTotals.get(prevMonth) ?? { income: 0, expenses: 0 };
  const projectedCurExpenses =
    isCurrentMonth && dayOfMonth > 0
      ? (curBucket.expenses / dayOfMonth) * daysInMonth
      : curBucket.expenses;

  const monthByMonth = monthKeys.map((k) => {
    const b = monthTotals.get(k) ?? { income: 0, expenses: 0 };
    return {
      month: k,
      label: monthShortLabel(k),
      incomeEur: Math.round(b.income * 100) / 100,
      expensesEur: Math.round(b.expenses * 100) / 100,
      projectedEur: k === month && isCurrentMonth ? Math.round(projectedCurExpenses * 100) / 100 : null,
    };
  });

  const nonZeroExpenseMonths = monthByMonth.filter((m) => m.expensesEur > 0);
  const averageExpensesEur =
    nonZeroExpenseMonths.length > 0
      ? nonZeroExpenseMonths.reduce((s, m) => s + m.expensesEur, 0) / nonZeroExpenseMonths.length
      : 0;

  // Daily cumulative burn rate for `month` vs `prevMonth`
  const curDaily = new Array<number>(daysInMonth).fill(0);
  const prevDaily = new Array<number>(daysInMonth).fill(0);
  for (const tx of allTx) {
    if (tx.kind !== "EXPENSE") continue;
    const m = tx.date.slice(0, 7);
    const day = Number(tx.date.slice(8, 10));
    if (!Number.isFinite(day) || day < 1 || day > daysInMonth) continue;
    if (m === month) curDaily[day - 1]! += Math.abs(tx.amountEur);
    else if (m === prevMonth) prevDaily[day - 1]! += Math.abs(tx.amountEur);
  }

  let runCur = 0;
  let runPrev = 0;
  const burnRateSeries = [];
  for (let d = 1; d <= daysInMonth; d++) {
    runCur += curDaily[d - 1] ?? 0;
    runPrev += prevDaily[d - 1] ?? 0;
    burnRateSeries.push({
      day: d,
      currentEur: d <= dayOfMonth ? Math.round(runCur * 100) / 100 : null,
      previousEur: Math.round(runPrev * 100) / 100,
    });
  }

  const prevAtDay = burnRateSeries[dayOfMonth - 1]?.previousEur ?? 0;
  const deltaVsPrevDayEur = curBucket.expenses - prevAtDay;
  const deltaPctVsPrevDay =
    prevAtDay > 0 ? Math.round((deltaVsPrevDayEur / prevAtDay) * 100) : 0;

  // By category for `month` vs `prevMonth`
  const catSpendCur = new Map<string, number>();
  const catSpendPrev = new Map<string, number>();
  for (const tx of allTx) {
    const m = tx.date.slice(0, 7);
    const key = tx.categoryId ?? "uncategorized";
    if (m === month) {
      catSpendCur.set(key, (catSpendCur.get(key) ?? 0) + Math.abs(tx.amountEur));
    } else if (m === prevMonth) {
      catSpendPrev.set(key, (catSpendPrev.get(key) ?? 0) + Math.abs(tx.amountEur));
    }
  }

  const byCategory = categories.map((c) => {
    const amountEur = catSpendCur.get(c.id) ?? 0;
    const prevAmountEur = catSpendPrev.get(c.id) ?? 0;
    const totalForKind =
      c.kind === "INCOME"
        ? curBucket.income
        : c.kind === "EXPENSE"
          ? curBucket.expenses
          : 0;
    const sharePct = totalForKind > 0 ? Math.round((amountEur / totalForKind) * 100) : 0;
    const deltaPct =
      prevAmountEur > 0
        ? Math.round(((amountEur - prevAmountEur) / prevAmountEur) * 100)
        : amountEur > 0
          ? 100
          : 0;
    return {
      categoryId: c.id,
      name: c.name,
      color: c.color,
      kind: c.kind,
      amountEur: Math.round(amountEur * 100) / 100,
      prevAmountEur: Math.round(prevAmountEur * 100) / 100,
      sharePct,
      deltaPct,
      monthlyBudgetEur: c.monthlyBudgetEur,
    };
  });

  const biggestMovers = byCategory
    .filter((c) => c.kind === "EXPENSE" && (c.amountEur > 0 || c.prevAmountEur > 0))
    .map((c) => ({
      ...c,
      deltaEur: Math.round((c.amountEur - c.prevAmountEur) * 100) / 100,
    }))
    .sort((a, b) => Math.abs(b.deltaEur) - Math.abs(a.deltaEur))
    .slice(0, 5);

  // Top merchants in `month`
  const merchantMap = new Map<string, { name: string; count: number; totalEur: number }>();
  for (const tx of allTx) {
    if (tx.kind !== "EXPENSE" || tx.date.slice(0, 7) !== month) continue;
    const mName = (tx.merchantName || tx.description).trim();
    const cur = merchantMap.get(mName) ?? { name: mName, count: 0, totalEur: 0 };
    cur.count += 1;
    cur.totalEur += Math.abs(tx.amountEur);
    merchantMap.set(mName, cur);
  }
  const topMerchants = Array.from(merchantMap.values())
    .sort((a, b) => b.totalEur - a.totalEur)
    .slice(0, 5)
    .map((m) => ({ ...m, totalEur: Math.round(m.totalEur * 100) / 100 }));

  // Budget summary
  const expenseCategories = byCategory.filter((c) => c.kind === "EXPENSE");
  const totalBudgetEur = expenseCategories.reduce(
    (s, c) => s + (c.monthlyBudgetEur ?? 0),
    0
  );
  const totalBudgetSpentEur = expenseCategories.reduce(
    (s, c) => s + c.amountEur,
    0
  );

  // Monthly insights (all months with activity, newest first, at least last 6 months)
  const insightMonths = Array.from(
    new Set([
      ...Array.from({ length: 6 }, (_, i) => shiftMonth(month, -i)),
      ...allTx.map((t) => t.date.slice(0, 7)),
    ])
  )
    .sort()
    .reverse()
    .slice(0, 12);

  const monthlyInsights = insightMonths.map((mKey) => {
    let inc = 0;
    let exp = 0;
    for (const tx of allTx) {
      if (tx.date.slice(0, 7) !== mKey) continue;
      if (tx.kind === "INCOME") inc += Math.abs(tx.amountEur);
      else if (tx.kind === "EXPENSE") exp += Math.abs(tx.amountEur);
    }
    const net = inc - exp;
    const savingsRatePct = inc > 0 ? Math.round((net / inc) * 100) : 0;
    return {
      month: mKey,
      incomeEur: Math.round(inc * 100) / 100,
      expensesEur: Math.round(exp * 100) / 100,
      netSavingsEur: Math.round(net * 100) / 100,
      savingsRatePct,
    };
  });

  return {
    month,
    prevMonth,
    dayOfMonth,
    daysInMonth,
    totalBalanceEur: Math.round(totalBalanceEur * 100) / 100,
    accountCount: accounts.length,
    syncedAccountCount,
    monthIncomeEur: Math.round(curBucket.income * 100) / 100,
    monthExpensesEur: Math.round(curBucket.expenses * 100) / 100,
    monthNetEur: Math.round((curBucket.income - curBucket.expenses) * 100) / 100,
    prevMonthSavingsEur: Math.round((prevBucket.income - prevBucket.expenses) * 100) / 100,
    dailyAverageEur: Math.round((curBucket.expenses / dayOfMonth) * 100) / 100,
    projectedMonthEndEur: Math.round(projectedCurExpenses * 100) / 100,
    deltaVsPrevDayEur: Math.round(deltaVsPrevDayEur * 100) / 100,
    deltaPctVsPrevDay,
    averageExpensesEur: Math.round(averageExpensesEur * 100) / 100,
    monthByMonth,
    burnRateSeries,
    byCategory,
    biggestMovers,
    topMerchants,
    totalBudgetEur: Math.round(totalBudgetEur * 100) / 100,
    totalBudgetSpentEur: Math.round(totalBudgetSpentEur * 100) / 100,
    monthlyInsights,
    connections,
  };
}
