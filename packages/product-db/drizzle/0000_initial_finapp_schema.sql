CREATE TABLE "account_ownerships" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"taxpayer_id" text NOT NULL,
	"ownership_share" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "account_regime_history" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"tax_year" integer NOT NULL,
	"tax_regime" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"broker" text NOT NULL,
	"default_tax_regime" text NOT NULL,
	"withholds_tob" boolean DEFAULT true NOT NULL,
	"cash_balance_eur" double precision DEFAULT 0 NOT NULL,
	"fee_schedule_json" text NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_preferences" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"key" text NOT NULL,
	"value_json" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bank_accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"connection_id" text,
	"external_account_uid" text,
	"name" text NOT NULL,
	"institution" text DEFAULT 'Manual' NOT NULL,
	"iban" text,
	"currency" text DEFAULT 'EUR' NOT NULL,
	"account_type" text DEFAULT 'CHECKING' NOT NULL,
	"balance_eur" double precision DEFAULT 0 NOT NULL,
	"is_synced" boolean DEFAULT false NOT NULL,
	"last_synced_at" text,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bank_categories" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" text DEFAULT 'EXPENSE' NOT NULL,
	"color" text DEFAULT '#3ecf72' NOT NULL,
	"monthly_budget_eur" double precision,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bank_connections" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"provider" text DEFAULT 'ENABLE_BANKING' NOT NULL,
	"aspsp_name" text NOT NULL,
	"aspsp_country" text DEFAULT 'BE' NOT NULL,
	"session_id" text,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"valid_until" text,
	"last_synced_at" text,
	"error_message" text,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bank_transactions" (
	"id" text PRIMARY KEY NOT NULL,
	"bank_account_id" text NOT NULL,
	"category_id" text,
	"external_id" text,
	"date" text NOT NULL,
	"description" text NOT NULL,
	"merchant_name" text,
	"amount_eur" double precision NOT NULL,
	"kind" text DEFAULT 'EXPENSE' NOT NULL,
	"source" text DEFAULT 'MANUAL' NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dividends" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"isin" text NOT NULL,
	"pay_date" text NOT NULL,
	"gross_eur" double precision NOT NULL,
	"foreign_withholding_eur" double precision DEFAULT 0 NOT NULL,
	"belgian_rv_eur" double precision DEFAULT 0 NOT NULL,
	"net_eur" double precision NOT NULL,
	"is_exempt_eligible" boolean DEFAULT true NOT NULL,
	"source" text DEFAULT 'MANUAL' NOT NULL,
	"external_id" text,
	"notes" text,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fx_rates_cache" (
	"id" text PRIMARY KEY NOT NULL,
	"date" text NOT NULL,
	"currency" text NOT NULL,
	"rate_to_eur" double precision NOT NULL,
	"source" text DEFAULT 'ECB' NOT NULL,
	"fetched_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "instrument_metadata_cache" (
	"isin" text PRIMARY KEY NOT NULL,
	"sector" text,
	"region" text,
	"country" text,
	"exchange" text,
	"pe_ratio" double precision,
	"ter" double precision,
	"dividend_yield_ttm" double precision,
	"is_bond_mixed" boolean DEFAULT false NOT NULL,
	"holdings_json" text,
	"sectors_json" text,
	"regions_json" text,
	"manual_override" boolean DEFAULT false NOT NULL,
	"fetched_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "instruments" (
	"isin" text PRIMARY KEY NOT NULL,
	"ticker" text,
	"name" text NOT NULL,
	"asset_type" text DEFAULT 'STOCK' NOT NULL,
	"currency" text DEFAULT 'EUR' NOT NULL,
	"tob_rate" double precision DEFAULT 0.0035 NOT NULL,
	"tob_cap_eur" double precision DEFAULT 1600 NOT NULL,
	"snapshot_price_2025_eur" double precision,
	"snapshot_price_manual" boolean DEFAULT false NOT NULL,
	"current_price_eur" double precision,
	"current_price_manual" boolean DEFAULT false NOT NULL,
	"current_price_updated_at" text,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "other_wealth" (
	"id" text PRIMARY KEY NOT NULL,
	"taxpayer_id" text NOT NULL,
	"ownership_share" double precision DEFAULT 1 NOT NULL,
	"category" text NOT NULL,
	"name" text NOT NULL,
	"current_value_eur" double precision NOT NULL,
	"total_contributed_eur" double precision,
	"notes" text,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "price_history_cache" (
	"id" text PRIMARY KEY NOT NULL,
	"isin" text NOT NULL,
	"date" text NOT NULL,
	"close_eur" double precision NOT NULL,
	"close_original" double precision NOT NULL,
	"currency" text DEFAULT 'EUR' NOT NULL,
	"source" text DEFAULT 'YAHOO' NOT NULL,
	"fetched_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scenarios" (
	"id" text PRIMARY KEY NOT NULL,
	"taxpayer_id" text NOT NULL,
	"name" text NOT NULL,
	"horizon_years" integer DEFAULT 5 NOT NULL,
	"annual_growth_rate" double precision DEFAULT 0.07 NOT NULL,
	"config_json" text NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tax_profiles" (
	"taxpayer_id" text PRIMARY KEY NOT NULL,
	"start_year" integer DEFAULT 2026 NOT NULL,
	"base_exemption_eur" double precision DEFAULT 10000 NOT NULL,
	"indexation_rate" double precision DEFAULT 0 NOT NULL,
	"initial_carry_forward_eur" double precision DEFAULT 0 NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "taxpayers" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"isin" text NOT NULL,
	"type" text NOT NULL,
	"date" text NOT NULL,
	"quantity" double precision NOT NULL,
	"unit_price_eur" double precision NOT NULL,
	"original_currency" text DEFAULT 'EUR' NOT NULL,
	"original_unit_price" double precision,
	"fx_rate_to_eur" double precision,
	"fee_eur" double precision DEFAULT 0 NOT NULL,
	"tob_eur" double precision DEFAULT 0 NOT NULL,
	"fx_fee_eur" double precision DEFAULT 0 NOT NULL,
	"tax_withheld_eur" double precision,
	"split_ratio" double precision,
	"transfer_group_id" text,
	"external_id" text,
	"notes" text,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "watchlist_items" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"isin" text NOT NULL,
	"ticker" text,
	"name" text NOT NULL,
	"added_at" text NOT NULL,
	"added_price_eur" double precision
);
--> statement-breakpoint
ALTER TABLE "account_ownerships" ADD CONSTRAINT "account_ownerships_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_ownerships" ADD CONSTRAINT "account_ownerships_taxpayer_id_taxpayers_id_fk" FOREIGN KEY ("taxpayer_id") REFERENCES "public"."taxpayers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_regime_history" ADD CONSTRAINT "account_regime_history_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_preferences" ADD CONSTRAINT "app_preferences_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_accounts" ADD CONSTRAINT "bank_accounts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_accounts" ADD CONSTRAINT "bank_accounts_connection_id_bank_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."bank_connections"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_categories" ADD CONSTRAINT "bank_categories_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_connections" ADD CONSTRAINT "bank_connections_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_transactions" ADD CONSTRAINT "bank_transactions_bank_account_id_bank_accounts_id_fk" FOREIGN KEY ("bank_account_id") REFERENCES "public"."bank_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_transactions" ADD CONSTRAINT "bank_transactions_category_id_bank_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."bank_categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dividends" ADD CONSTRAINT "dividends_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dividends" ADD CONSTRAINT "dividends_isin_instruments_isin_fk" FOREIGN KEY ("isin") REFERENCES "public"."instruments"("isin") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "other_wealth" ADD CONSTRAINT "other_wealth_taxpayer_id_taxpayers_id_fk" FOREIGN KEY ("taxpayer_id") REFERENCES "public"."taxpayers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scenarios" ADD CONSTRAINT "scenarios_taxpayer_id_taxpayers_id_fk" FOREIGN KEY ("taxpayer_id") REFERENCES "public"."taxpayers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_profiles" ADD CONSTRAINT "tax_profiles_taxpayer_id_taxpayers_id_fk" FOREIGN KEY ("taxpayer_id") REFERENCES "public"."taxpayers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "taxpayers" ADD CONSTRAINT "taxpayers_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_isin_instruments_isin_fk" FOREIGN KEY ("isin") REFERENCES "public"."instruments"("isin") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watchlist_items" ADD CONSTRAINT "watchlist_items_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "account_ownerships_account_taxpayer_idx" ON "account_ownerships" USING btree ("account_id","taxpayer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "account_regime_history_account_year_idx" ON "account_regime_history" USING btree ("account_id","tax_year");--> statement-breakpoint
CREATE INDEX "accounts_user_id_idx" ON "accounts" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "app_preferences_user_key_idx" ON "app_preferences" USING btree ("user_id","key");--> statement-breakpoint
CREATE INDEX "bank_accounts_user_id_idx" ON "bank_accounts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "bank_categories_user_id_idx" ON "bank_categories" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "bank_connections_user_id_idx" ON "bank_connections" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "bank_transactions_bank_account_id_idx" ON "bank_transactions" USING btree ("bank_account_id");--> statement-breakpoint
CREATE INDEX "dividends_account_id_idx" ON "dividends" USING btree ("account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fx_rates_cache_date_currency_idx" ON "fx_rates_cache" USING btree ("date","currency");--> statement-breakpoint
CREATE INDEX "other_wealth_taxpayer_id_idx" ON "other_wealth" USING btree ("taxpayer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "price_history_cache_isin_date_idx" ON "price_history_cache" USING btree ("isin","date");--> statement-breakpoint
CREATE INDEX "scenarios_taxpayer_id_idx" ON "scenarios" USING btree ("taxpayer_id");--> statement-breakpoint
CREATE INDEX "taxpayers_user_id_idx" ON "taxpayers" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "transactions_account_id_idx" ON "transactions" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "transactions_isin_idx" ON "transactions" USING btree ("isin");--> statement-breakpoint
CREATE INDEX "watchlist_items_user_id_idx" ON "watchlist_items" USING btree ("user_id");