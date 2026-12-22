import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "@platform/platform-db";
import type {
  AssetType,
  BrokerType,
  TaxRegime,
  TransactionType,
} from "@product/contracts";

export type { AssetType, BrokerType, TaxRegime, TransactionType };

export type OtherWealthCategory =
  | "PENSION_SAVINGS"
  | "SAVINGS_ACCOUNT"
  | "BONDS"
  | "COMMODITIES"
  | "REAL_ESTATE"
  | "OTHER";

export type DividendSource = "IMPORT" | "MANUAL";
export type BankConnectionProvider = "ENABLE_BANKING" | "MANUAL";
export type BankConnectionStatus = "PENDING" | "ACTIVE" | "EXPIRED" | "ERROR";
export type BankAccountType = "CHECKING" | "SAVINGS" | "CARD";
export type BankTransactionKind = "EXPENSE" | "INCOME" | "TRANSFER";
export type BankTransactionSource = "MANUAL" | "ENABLE_BANKING";

export const taxpayers = pgTable(
  "taxpayers",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("taxpayers_user_id_idx").on(table.userId)],
);

export const accounts = pgTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    broker: text("broker").$type<BrokerType>().notNull(),
    defaultTaxRegime: text("default_tax_regime").$type<TaxRegime>().notNull(),
    withholdsTob: boolean("withholds_tob").notNull().default(true),
    cashBalanceEur: doublePrecision("cash_balance_eur").notNull().default(0),
    feeScheduleJson: text("fee_schedule_json").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("accounts_user_id_idx").on(table.userId)],
);

export const accountOwnerships = pgTable(
  "account_ownerships",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    taxpayerId: text("taxpayer_id")
      .notNull()
      .references(() => taxpayers.id, { onDelete: "cascade" }),
    ownershipShare: doublePrecision("ownership_share").notNull(),
  },
  (table) => [
    uniqueIndex("account_ownerships_account_taxpayer_idx").on(
      table.accountId,
      table.taxpayerId,
    ),
  ],
);

export const accountRegimeHistory = pgTable(
  "account_regime_history",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    taxYear: integer("tax_year").notNull(),
    taxRegime: text("tax_regime").$type<TaxRegime>().notNull(),
  },
  (table) => [
    uniqueIndex("account_regime_history_account_year_idx").on(
      table.accountId,
      table.taxYear,
    ),
  ],
);

export const instruments = pgTable("instruments", {
  isin: text("isin").primaryKey(),
  ticker: text("ticker"),
  name: text("name").notNull(),
  assetType: text("asset_type").$type<AssetType>().notNull().default("STOCK"),
  currency: text("currency").notNull().default("EUR"),
  tobRate: doublePrecision("tob_rate").notNull().default(0.0035),
  tobCapEur: doublePrecision("tob_cap_eur").notNull().default(1600),
  snapshotPrice2025Eur: doublePrecision("snapshot_price_2025_eur"),
  snapshotPriceManual: boolean("snapshot_price_manual").notNull().default(false),
  currentPriceEur: doublePrecision("current_price_eur"),
  currentPriceManual: boolean("current_price_manual").notNull().default(false),
  currentPriceUpdatedAt: text("current_price_updated_at"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const transactions = pgTable(
  "transactions",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    isin: text("isin")
      .notNull()
      .references(() => instruments.isin, { onDelete: "restrict" }),
    type: text("type").$type<TransactionType>().notNull(),
    date: text("date").notNull(),
    quantity: doublePrecision("quantity").notNull(),
    unitPriceEur: doublePrecision("unit_price_eur").notNull(),
    originalCurrency: text("original_currency").notNull().default("EUR"),
    originalUnitPrice: doublePrecision("original_unit_price"),
    fxRateToEur: doublePrecision("fx_rate_to_eur"),
    feeEur: doublePrecision("fee_eur").notNull().default(0),
    tobEur: doublePrecision("tob_eur").notNull().default(0),
    fxFeeEur: doublePrecision("fx_fee_eur").notNull().default(0),
    taxWithheldEur: doublePrecision("tax_withheld_eur"),
    splitRatio: doublePrecision("split_ratio"),
    transferGroupId: text("transfer_group_id"),
    externalId: text("external_id"),
    notes: text("notes"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("transactions_account_id_idx").on(table.accountId),
    index("transactions_isin_idx").on(table.isin),
  ],
);

export const fxRatesCache = pgTable(
  "fx_rates_cache",
  {
    id: text("id").primaryKey(),
    date: text("date").notNull(),
    currency: text("currency").notNull(),
    rateToEur: doublePrecision("rate_to_eur").notNull(),
    source: text("source").notNull().default("ECB"),
    fetchedAt: text("fetched_at").notNull(),
  },
  (table) => [
    uniqueIndex("fx_rates_cache_date_currency_idx").on(table.date, table.currency),
  ],
);

export const taxProfiles = pgTable("tax_profiles", {
  taxpayerId: text("taxpayer_id")
    .primaryKey()
    .references(() => taxpayers.id, { onDelete: "cascade" }),
  startYear: integer("start_year").notNull().default(2026),
  baseExemptionEur: doublePrecision("base_exemption_eur").notNull().default(10000),
  indexationRate: doublePrecision("indexation_rate").notNull().default(0),
  initialCarryForwardEur: doublePrecision("initial_carry_forward_eur").notNull().default(0),
  updatedAt: text("updated_at").notNull(),
});

export const scenarios = pgTable(
  "scenarios",
  {
    id: text("id").primaryKey(),
    taxpayerId: text("taxpayer_id")
      .notNull()
      .references(() => taxpayers.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    horizonYears: integer("horizon_years").notNull().default(5),
    annualGrowthRate: doublePrecision("annual_growth_rate").notNull().default(0.07),
    configJson: text("config_json").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("scenarios_taxpayer_id_idx").on(table.taxpayerId)],
);

export const appPreferences = pgTable(
  "app_preferences",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    valueJson: text("value_json").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [uniqueIndex("app_preferences_user_key_idx").on(table.userId, table.key)],
);

export const priceHistoryCache = pgTable(
  "price_history_cache",
  {
    id: text("id").primaryKey(),
    isin: text("isin").notNull(),
    date: text("date").notNull(),
    closeEur: doublePrecision("close_eur").notNull(),
    closeOriginal: doublePrecision("close_original").notNull(),
    currency: text("currency").notNull().default("EUR"),
    source: text("source").notNull().default("YAHOO"),
    fetchedAt: text("fetched_at").notNull(),
  },
  (table) => [
    uniqueIndex("price_history_cache_isin_date_idx").on(table.isin, table.date),
  ],
);

export const instrumentMetadataCache = pgTable("instrument_metadata_cache", {
  isin: text("isin").primaryKey(),
  sector: text("sector"),
  region: text("region"),
  country: text("country"),
  exchange: text("exchange"),
  peRatio: doublePrecision("pe_ratio"),
  ter: doublePrecision("ter"),
  dividendYieldTtm: doublePrecision("dividend_yield_ttm"),
  isBondMixed: boolean("is_bond_mixed").notNull().default(false),
  holdingsJson: text("holdings_json"),
  sectorsJson: text("sectors_json"),
  regionsJson: text("regions_json"),
  manualOverride: boolean("manual_override").notNull().default(false),
  fetchedAt: text("fetched_at").notNull(),
});

export const otherWealth = pgTable(
  "other_wealth",
  {
    id: text("id").primaryKey(),
    taxpayerId: text("taxpayer_id")
      .notNull()
      .references(() => taxpayers.id, { onDelete: "cascade" }),
    ownershipShare: doublePrecision("ownership_share").notNull().default(1),
    category: text("category").$type<OtherWealthCategory>().notNull(),
    name: text("name").notNull(),
    currentValueEur: doublePrecision("current_value_eur").notNull(),
    totalContributedEur: doublePrecision("total_contributed_eur"),
    notes: text("notes"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("other_wealth_taxpayer_id_idx").on(table.taxpayerId)],
);

export const dividends = pgTable(
  "dividends",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    isin: text("isin")
      .notNull()
      .references(() => instruments.isin, { onDelete: "restrict" }),
    payDate: text("pay_date").notNull(),
    grossEur: doublePrecision("gross_eur").notNull(),
    foreignWithholdingEur: doublePrecision("foreign_withholding_eur").notNull().default(0),
    belgianRvEur: doublePrecision("belgian_rv_eur").notNull().default(0),
    netEur: doublePrecision("net_eur").notNull(),
    isExemptEligible: boolean("is_exempt_eligible").notNull().default(true),
    source: text("source").$type<DividendSource>().notNull().default("MANUAL"),
    externalId: text("external_id"),
    notes: text("notes"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("dividends_account_id_idx").on(table.accountId)],
);

export const watchlistItems = pgTable(
  "watchlist_items",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    isin: text("isin").notNull(),
    ticker: text("ticker"),
    name: text("name").notNull(),
    addedAt: text("added_at").notNull(),
    addedPriceEur: doublePrecision("added_price_eur"),
  },
  (table) => [index("watchlist_items_user_id_idx").on(table.userId)],
);

export const bankConnections = pgTable(
  "bank_connections",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    provider: text("provider")
      .$type<BankConnectionProvider>()
      .notNull()
      .default("ENABLE_BANKING"),
    aspspName: text("aspsp_name").notNull(),
    aspspCountry: text("aspsp_country").notNull().default("BE"),
    sessionId: text("session_id"),
    status: text("status")
      .$type<BankConnectionStatus>()
      .notNull()
      .default("PENDING"),
    validUntil: text("valid_until"),
    lastSyncedAt: text("last_synced_at"),
    errorMessage: text("error_message"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("bank_connections_user_id_idx").on(table.userId)],
);

export const bankAccounts = pgTable(
  "bank_accounts",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    connectionId: text("connection_id").references(() => bankConnections.id, {
      onDelete: "set null",
    }),
    externalAccountUid: text("external_account_uid"),
    name: text("name").notNull(),
    institution: text("institution").notNull().default("Manual"),
    iban: text("iban"),
    currency: text("currency").notNull().default("EUR"),
    accountType: text("account_type")
      .$type<BankAccountType>()
      .notNull()
      .default("CHECKING"),
    balanceEur: doublePrecision("balance_eur").notNull().default(0),
    isSynced: boolean("is_synced").notNull().default(false),
    lastSyncedAt: text("last_synced_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("bank_accounts_user_id_idx").on(table.userId)],
);

export const bankCategories = pgTable(
  "bank_categories",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind").$type<BankTransactionKind>().notNull().default("EXPENSE"),
    color: text("color").notNull().default("#3ecf72"),
    monthlyBudgetEur: doublePrecision("monthly_budget_eur"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("bank_categories_user_id_idx").on(table.userId)],
);

export const bankTransactions = pgTable(
  "bank_transactions",
  {
    id: text("id").primaryKey(),
    bankAccountId: text("bank_account_id")
      .notNull()
      .references(() => bankAccounts.id, { onDelete: "cascade" }),
    categoryId: text("category_id").references(() => bankCategories.id, {
      onDelete: "set null",
    }),
    externalId: text("external_id"),
    date: text("date").notNull(),
    description: text("description").notNull(),
    merchantName: text("merchant_name"),
    amountEur: doublePrecision("amount_eur").notNull(),
    kind: text("kind").$type<BankTransactionKind>().notNull().default("EXPENSE"),
    source: text("source")
      .$type<BankTransactionSource>()
      .notNull()
      .default("MANUAL"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("bank_transactions_bank_account_id_idx").on(table.bankAccountId)],
);

export const productSchema = {
  taxpayers,
  accounts,
  accountOwnerships,
  accountRegimeHistory,
  instruments,
  transactions,
  fxRatesCache,
  taxProfiles,
  scenarios,
  appPreferences,
  priceHistoryCache,
  instrumentMetadataCache,
  otherWealth,
  dividends,
  watchlistItems,
  bankConnections,
  bankAccounts,
  bankCategories,
  bankTransactions,
};
