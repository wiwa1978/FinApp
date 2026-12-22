import { count, countDistinct, desc, eq, sql } from "drizzle-orm";
import type { PlatformDb } from "@platform/platform-db";
import {
  accounts,
  bankAccounts,
  bankConnections,
  bankTransactions,
  dividends,
  instruments,
  otherWealth,
  scenarios,
  taxpayers,
  transactions,
  watchlistItems,
} from "@product/db";

export interface AdminProductInsights {
  overview: {
    totalPortfolios: number;
    usersWithPortfolios: number;
    totalTaxpayers: number;
    totalInstruments: number;
    watchedUniqueIsins: number;
    watchlistItemsCount: number;
    tradedUniqueIsins: number;
    totalTransactions: number;
    totalDividends: number;
    totalScenarios: number;
    totalOtherWealth: number;
    totalBankConnections: number;
    totalBankAccounts: number;
    totalBankTransactions: number;
  };
  portfoliosByBroker: Array<{ broker: string; count: number }>;
  portfoliosByRegime: Array<{ taxRegime: string; count: number }>;
  instrumentsByType: Array<{ assetType: string; count: number }>;
  bankConnectionsByStatus: Array<{ status: string; count: number }>;
  topWatchedInstruments: Array<{
    isin: string;
    ticker: string | null;
    name: string;
    watchersCount: number;
  }>;
  topTradedInstruments: Array<{
    isin: string;
    ticker: string | null;
    name: string;
    assetType: string;
    transactionsCount: number;
    accountsCount: number;
  }>;
}

export async function getAdminProductInsights(
  db: PlatformDb,
): Promise<AdminProductInsights> {
  const [
    [accountStats],
    [taxpayerStats],
    [instrumentStats],
    [watchlistStats],
    [transactionStats],
    [dividendStats],
    [scenarioStats],
    [otherWealthStats],
    [bankConnectionStats],
    [bankAccountStats],
    [bankTransactionStats],
    portfoliosByBroker,
    portfoliosByRegime,
    instrumentsByType,
    bankConnectionsByStatus,
    topWatchedInstruments,
    topTradedInstruments,
  ] = await Promise.all([
    db
      .select({
        totalPortfolios: count(),
        usersWithPortfolios: countDistinct(accounts.userId),
      })
      .from(accounts),
    db.select({ totalTaxpayers: count() }).from(taxpayers),
    db.select({ totalInstruments: count() }).from(instruments),
    db
      .select({
        watchlistItemsCount: count(),
        watchedUniqueIsins: countDistinct(watchlistItems.isin),
      })
      .from(watchlistItems),
    db
      .select({
        totalTransactions: count(),
        tradedUniqueIsins: countDistinct(transactions.isin),
      })
      .from(transactions),
    db.select({ totalDividends: count() }).from(dividends),
    db.select({ totalScenarios: count() }).from(scenarios),
    db.select({ totalOtherWealth: count() }).from(otherWealth),
    db.select({ totalBankConnections: count() }).from(bankConnections),
    db.select({ totalBankAccounts: count() }).from(bankAccounts),
    db.select({ totalBankTransactions: count() }).from(bankTransactions),
    db
      .select({
        broker: accounts.broker,
        count: count(),
      })
      .from(accounts)
      .groupBy(accounts.broker)
      .orderBy(desc(count())),
    db
      .select({
        taxRegime: accounts.defaultTaxRegime,
        count: count(),
      })
      .from(accounts)
      .groupBy(accounts.defaultTaxRegime)
      .orderBy(desc(count())),
    db
      .select({
        assetType: instruments.assetType,
        count: count(),
      })
      .from(instruments)
      .groupBy(instruments.assetType)
      .orderBy(desc(count())),
    db
      .select({
        status: bankConnections.status,
        count: count(),
      })
      .from(bankConnections)
      .groupBy(bankConnections.status)
      .orderBy(desc(count())),
    db
      .select({
        isin: watchlistItems.isin,
        ticker: sql<string | null>`max(${watchlistItems.ticker})`,
        name: sql<string>`max(${watchlistItems.name})`,
        watchersCount: countDistinct(watchlistItems.userId),
      })
      .from(watchlistItems)
      .groupBy(watchlistItems.isin)
      .orderBy(desc(countDistinct(watchlistItems.userId)))
      .limit(10),
    db
      .select({
        isin: instruments.isin,
        ticker: instruments.ticker,
        name: instruments.name,
        assetType: instruments.assetType,
        transactionsCount: count(transactions.id),
        accountsCount: countDistinct(transactions.accountId),
      })
      .from(transactions)
      .innerJoin(instruments, eq(transactions.isin, instruments.isin))
      .groupBy(instruments.isin, instruments.ticker, instruments.name, instruments.assetType)
      .orderBy(desc(count(transactions.id)))
      .limit(10),
  ]);

  return {
    overview: {
      totalPortfolios: Number(accountStats?.totalPortfolios ?? 0),
      usersWithPortfolios: Number(accountStats?.usersWithPortfolios ?? 0),
      totalTaxpayers: Number(taxpayerStats?.totalTaxpayers ?? 0),
      totalInstruments: Number(instrumentStats?.totalInstruments ?? 0),
      watchedUniqueIsins: Number(watchlistStats?.watchedUniqueIsins ?? 0),
      watchlistItemsCount: Number(watchlistStats?.watchlistItemsCount ?? 0),
      tradedUniqueIsins: Number(transactionStats?.tradedUniqueIsins ?? 0),
      totalTransactions: Number(transactionStats?.totalTransactions ?? 0),
      totalDividends: Number(dividendStats?.totalDividends ?? 0),
      totalScenarios: Number(scenarioStats?.totalScenarios ?? 0),
      totalOtherWealth: Number(otherWealthStats?.totalOtherWealth ?? 0),
      totalBankConnections: Number(bankConnectionStats?.totalBankConnections ?? 0),
      totalBankAccounts: Number(bankAccountStats?.totalBankAccounts ?? 0),
      totalBankTransactions: Number(bankTransactionStats?.totalBankTransactions ?? 0),
    },
    portfoliosByBroker: portfoliosByBroker.map((row) => ({
      broker: row.broker,
      count: Number(row.count),
    })),
    portfoliosByRegime: portfoliosByRegime.map((row) => ({
      taxRegime: row.taxRegime,
      count: Number(row.count),
    })),
    instrumentsByType: instrumentsByType.map((row) => ({
      assetType: row.assetType,
      count: Number(row.count),
    })),
    bankConnectionsByStatus: bankConnectionsByStatus.map((row) => ({
      status: row.status,
      count: Number(row.count),
    })),
    topWatchedInstruments: topWatchedInstruments.map((row) => ({
      isin: row.isin,
      ticker: row.ticker,
      name: row.name,
      watchersCount: Number(row.watchersCount),
    })),
    topTradedInstruments: topTradedInstruments.map((row) => ({
      isin: row.isin,
      ticker: row.ticker,
      name: row.name,
      assetType: row.assetType,
      transactionsCount: Number(row.transactionsCount),
      accountsCount: Number(row.accountsCount),
    })),
  };
}
