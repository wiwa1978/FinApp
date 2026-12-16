import { eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { ZodError } from "zod";
import type { PlatformDb } from "@platform/platform-db";
import type { AppEnv } from "../../context";
import { dividends, instruments, priceHistoryCache, transactions } from "@product/db";
import {
  computeHistoricalFifoRealizedPnl,
  computePortfolioAnalytics,
  type AnalyticsHoldingInput,
  type AnalyticsTransactionFeeInput,
} from "@product/core";
import {
  computeDividendSummary,
  type DividendEnginePayoutInput,
  type DividendHoldingProjectionInput,
} from "@product/core";
import {
  buildBenchmarkComparisonSeries,
  computePortfolioTimeSeries,
  type DailyPricePoint,
  type TimeSeriesDividendInput,
  type TimeSeriesTransactionInput,
} from "@product/core";
import {
  calculateTaxSummary,
  getHoldingPortfolioCostBasisEur,
} from "@product/core";
import {
  BackupValidationError,
  exportDatabaseBackup,
  resetAccountData,
  resetDatabase,
  restoreDatabaseBackup,
} from "../services/backup";
import type { ChartTimeframe } from "../services/dashboardSummary";
import {
  createDividend,
  createDividendSchema,
  deleteDividend,
  listDividends,
  updateDividend,
  updateDividendSchema,
} from "../services/dividends";
import { generateExcelBackupBuffer } from "../services/excelBackup";
import {
  BENCHMARK_TICKERS,
  getPriceHistory,
  getPriceHistoryMap,
  listInstrumentMetadata,
  refreshHistoryAndMetadata,
  type InstrumentMetadataRecord,
} from "../services/historyCache";
import {
  ensureDefaultTaxpayer,
  listAccounts,
  listTaxProfiles,
} from "../services/portfolioConfig";
import {
  addWatchlistItemWithQuote,
  createWatchlistSchema,
  deleteWatchlistItem,
  enrichWatchlistItems,
} from "../services/watchlist";

const VALID_TIMEFRAMES: ChartTimeframe[] = ["1D", "1W", "1M", "1J", "YTD", "ALL"];

export function createAnalyticsRouter(db: PlatformDb) {
  const app = new Hono<AppEnv>();

  app.get("/analytics", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const taxpayerIdParam = c.req.query("taxpayerId") ?? null;
      const accountId = c.req.query("accountId") ?? null;

      const taxpayers = await ensureDefaultTaxpayer(db, userId);
      const taxpayerId =
        taxpayerIdParam ??
        taxpayers.find((t) => t.isDefault)?.id ??
        taxpayers[0]?.id;
      const accounts = await listAccounts(db, userId);
      const taxProfiles = await listTaxProfiles(db, userId);
      const accountIds = accounts.map((a) => a.id);
      const allInst = await db.select().from(instruments);
      const allTxs = accountIds.length > 0
        ? await db.select().from(transactions).where(inArray(transactions.accountId, accountIds))
        : [];
      const allDivs = accountIds.length > 0
        ? await db.select().from(dividends).where(inArray(dividends.accountId, accountIds))
        : [];

      const instByIsin = new Map(allInst.map((i) => [i.isin, i]));
      const accountById = new Map(accounts.map((a) => [a.id, a]));
      const shareByAccount = new Map<string, number>();
      for (const acc of accounts) {
        if (accountId && acc.id !== accountId) continue;
        const own = taxpayerId
          ? acc.ownerships.find((o) => o.taxpayerId === taxpayerId)
          : { ownershipShare: 1 };
        if (own && own.ownershipShare > 0) {
          shareByAccount.set(acc.id, own.ownershipShare);
        }
      }

      const summary = calculateTaxSummary({
        taxpayers,
        taxProfiles,
        accounts: accounts.map((a) => ({
          id: a.id,
          name: a.name,
          broker: a.broker,
          defaultTaxRegime: a.defaultTaxRegime,
          ownerships: a.ownerships.map((o) => ({
            taxpayerId: o.taxpayerId,
            ownershipShare: o.ownershipShare,
          })),
          regimeHistory: a.regimeHistory.map((r) => ({
            taxYear: r.taxYear,
            taxRegime: r.taxRegime,
          })),
        })),
        instruments: allInst.map((i) => ({
          isin: i.isin,
          name: i.name,
          ticker: i.ticker,
          assetType: i.assetType,
          currency: i.currency,
          tobRate: i.tobRate,
          tobCapEur: i.tobCapEur,
          snapshotPrice2025Eur: i.snapshotPrice2025Eur,
          currentPriceEur: i.currentPriceEur,
        })),
        transactions: allTxs,
      });

      const holdingsMap = new Map<string, AnalyticsHoldingInput>();
      for (const h of summary.openHoldings) {
        const share = shareByAccount.get(h.accountId);
        if (!share) continue;
        const inst = instByIsin.get(h.isin);
        if (!inst) continue;

        const qty = h.totalQuantity * share;
        const costBasisEur = getHoldingPortfolioCostBasisEur(h) * share;
        const price = inst.currentPriceEur ?? null;
        const marketValueEur = price != null ? qty * price : costBasisEur;

        const prev = holdingsMap.get(h.isin);
        if (prev) {
          prev.quantity += qty;
          prev.costBasisEur += costBasisEur;
          prev.marketValueEur += marketValueEur;
          prev.unrealizedGainEur = prev.marketValueEur - prev.costBasisEur;
        } else {
          holdingsMap.set(h.isin, {
            isin: h.isin,
            name: inst.name,
            ticker: inst.ticker,
            assetType: inst.assetType,
            currency: inst.currency,
            quantity: qty,
            currentPriceEur: price,
            costBasisEur,
            marketValueEur,
            unrealizedGainEur: marketValueEur - costBasisEur,
          });
        }
      }

      const holdings = Array.from(holdingsMap.values());
      const activeIsins = new Set(holdings.map((h) => h.isin));

      const scopedTxs = allTxs.filter((tx) => shareByAccount.has(tx.accountId));
      const fifoSummary = computeHistoricalFifoRealizedPnl(
        scopedTxs.map((tx) => {
          const inst = instByIsin.get(tx.isin);
          const acc = accountById.get(tx.accountId);
          return {
            id: tx.id,
            date: tx.date,
            isin: tx.isin,
            name: inst?.name ?? tx.isin,
            ticker: inst?.ticker ?? null,
            broker: acc?.broker ?? "MANUAL",
            type: tx.type,
            quantity: tx.quantity,
            unitPriceEur: tx.unitPriceEur,
            feeEur: tx.feeEur,
            tobEur: tx.tobEur,
            fxFeeEur: tx.fxFeeEur,
            splitRatio: tx.splitRatio,
            notes: tx.notes,
            ownershipShare: shareByAccount.get(tx.accountId) ?? 1,
          };
        })
      );

      for (const h of holdings) {
        const fifoCost = fifoSummary.openCostBasisByIsin.get(h.isin);
        if (fifoCost != null) {
          h.costBasisEur = fifoCost;
          h.unrealizedGainEur = h.marketValueEur - fifoCost;
        }
      }

      const realizedPnlEur = fifoSummary.realizedPnlEur;

      const currentYearPrefix = `${new Date().getUTCFullYear()}-`;
      const scopedDivs = allDivs.filter((d) => shareByAccount.has(d.accountId));
      const netDividendsEur = scopedDivs.reduce(
        (sum, d) => sum + d.netEur * (shareByAccount.get(d.accountId) ?? 0),
        0
      );
      const dividendsThisYearEur = scopedDivs
        .filter((d) => d.payDate.startsWith(currentYearPrefix))
        .reduce(
          (sum, d) => sum + d.netEur * (shareByAccount.get(d.accountId) ?? 0),
          0
        );

      const relevantIsins = new Set<string>(holdings.map((h) => h.isin));
      for (const tx of scopedTxs) relevantIsins.add(tx.isin);

      const historyByIsin = await getPriceHistoryMap(db, [
        ...relevantIsins,
        BENCHMARK_TICKERS.MSCI_WORLD.key,
      ]);
      const priceHistoryByIsin: Record<string, DailyPricePoint[]> = {};
      const currentPriceByIsin: Record<string, number | null> = {};
      const missingHistoryIsins: string[] = [];

      for (const isin of relevantIsins) {
        const hist = historyByIsin[isin] ?? [];
        priceHistoryByIsin[isin] = hist;
        currentPriceByIsin[isin] = instByIsin.get(isin)?.currentPriceEur ?? null;
        if (hist.length === 0 && instByIsin.get(isin)?.ticker) {
          missingHistoryIsins.push(isin);
        }
      }

      let benchmarkMsciWorldHistory = historyByIsin[BENCHMARK_TICKERS.MSCI_WORLD.key] ?? [];

      const [benchCurrencyRow] = await db
        .select({ currency: priceHistoryCache.currency })
        .from(priceHistoryCache)
        .where(eq(priceHistoryCache.isin, BENCHMARK_TICKERS.MSCI_WORLD.key))
        .limit(1);
      const benchNeedsEurRefresh =
        benchmarkMsciWorldHistory.length === 0 ||
        (benchCurrencyRow != null && benchCurrencyRow.currency !== "EUR");

      if (missingHistoryIsins.length > 0 || benchNeedsEurRefresh) {
        try {
          if (benchNeedsEurRefresh) {
            await db.delete(priceHistoryCache)
              .where(eq(priceHistoryCache.isin, BENCHMARK_TICKERS.MSCI_WORLD.key));
          }
          await refreshHistoryAndMetadata(db, {
            force: false,
            isins: missingHistoryIsins,
          });
          for (const isin of missingHistoryIsins) {
            priceHistoryByIsin[isin] = await getPriceHistory(db, isin);
          }
          benchmarkMsciWorldHistory = await getPriceHistory(
            db,
            BENCHMARK_TICKERS.MSCI_WORLD.key
          );
        } catch {
          // Keep graceful fallback if offline
        }
      }

      let ytdReturnPct: number | null = null;
      if (scopedTxs.length > 0) {
        const tsTxs: TimeSeriesTransactionInput[] = scopedTxs.map((tx) => ({
          date: tx.date,
          isin: tx.isin,
          type: tx.type,
          quantity: tx.quantity,
          unitPriceEur: tx.unitPriceEur,
          splitRatio: tx.splitRatio,
          ownershipShare: shareByAccount.get(tx.accountId) ?? 1,
        }));
        const tsDivs: TimeSeriesDividendInput[] = scopedDivs.map((d) => ({
          date: d.payDate,
          netEur: d.netEur,
          ownershipShare: shareByAccount.get(d.accountId) ?? 1,
        }));
        const ytdSeries = computePortfolioTimeSeries({
          transactions: tsTxs,
          dividends: tsDivs,
          priceHistoryByIsin,
          currentPriceByIsin,
          timeframe: "YTD",
        });
        if (ytdSeries.length > 0) {
          ytdReturnPct = ytdSeries[ytdSeries.length - 1]!.twrInclDivPct;
        }
      }

      const metadataByIsin: Record<string, InstrumentMetadataRecord> = {};
      for (const m of await listInstrumentMetadata(db)) {
        metadataByIsin[m.isin] = m;
      }

      const feeItems: AnalyticsTransactionFeeInput[] = scopedTxs.map((tx) => {
        const share = shareByAccount.get(tx.accountId) ?? 1;
        const inst = instByIsin.get(tx.isin);
        const acc = accountById.get(tx.accountId);
        const isSoldRow = !activeIsins.has(tx.isin) || tx.type === "SELL";
        return {
          isin: tx.isin,
          name: inst?.name ?? tx.isin,
          ticker: inst?.ticker ?? null,
          broker: acc?.broker ?? "MANUAL",
          isActiveHolding: !isSoldRow,
          feeEur: tx.feeEur * share,
          tobEur: tx.tobEur * share,
          fxFeeEur: tx.fxFeeEur * share,
          investedEur:
            tx.type === "BUY" || tx.type === "SELL"
              ? tx.quantity * tx.unitPriceEur * share
              : 0,
        };
      });

      const analytics = computePortfolioAnalytics({
        holdings,
        realizedPnlEur,
        netDividendsEur,
        dividendsThisYearEur,
        ytdReturnPct,
        priceHistoryByIsin,
        benchmarkMsciWorldHistory,
        metadataByIsin,
        feeItems,
        feePositionRows: fifoSummary.feePositionRows,
      });

      return c.json({ analytics });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to compute analytics";
      return c.json({ error: message }, 500);
    }
  });

  app.get("/portfolio/history", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const taxpayerId = c.req.query("taxpayerId") ?? null;
      const accountId = c.req.query("accountId") ?? null;
      const timeframeParam = (c.req.query("timeframe") ?? "YTD") as ChartTimeframe;
      const timeframe: ChartTimeframe = VALID_TIMEFRAMES.includes(timeframeParam)
        ? timeframeParam
        : "YTD";
      const assetTypesParam = c.req.query("assetTypes");
      const allowedAssetTypes = assetTypesParam
        ? new Set(assetTypesParam.split(",").filter(Boolean))
        : null;
      const isinsParam = c.req.query("isins");
      const allowedIsins = isinsParam
        ? new Set(isinsParam.split(",").filter(Boolean))
        : null;

      const allAccounts = await listAccounts(db, userId);
      const shareByAccount = new Map<string, number>();
      for (const acc of allAccounts) {
        if (accountId && acc.id !== accountId) continue;
        if (taxpayerId) {
          const own = acc.ownerships.find((o) => o.taxpayerId === taxpayerId);
          if (own && own.ownershipShare > 0) {
            shareByAccount.set(acc.id, own.ownershipShare);
          }
        } else {
          shareByAccount.set(acc.id, 1);
        }
      }

      const accountIds = allAccounts.map((a) => a.id);
      const allInst = await db.select().from(instruments);
      const instByIsin = new Map(allInst.map((i) => [i.isin, i]));
      const allTxs = accountIds.length > 0
        ? await db.select().from(transactions).where(inArray(transactions.accountId, accountIds))
        : [];

      const filteredTxs: TimeSeriesTransactionInput[] = [];
      const relevantIsins = new Set<string>();

      for (const tx of allTxs) {
        const share = shareByAccount.get(tx.accountId);
        if (!share) continue;
        const inst = instByIsin.get(tx.isin);
        if (allowedAssetTypes && inst && !allowedAssetTypes.has(inst.assetType)) {
          continue;
        }
        if (allowedIsins && !allowedIsins.has(tx.isin)) {
          continue;
        }
        relevantIsins.add(tx.isin);
        filteredTxs.push({
          date: tx.date,
          isin: tx.isin,
          type: tx.type,
          quantity: tx.quantity,
          unitPriceEur: tx.unitPriceEur,
          splitRatio: tx.splitRatio,
          ownershipShare: share,
        });
      }

      const historyByIsin = await getPriceHistoryMap(db, [
        ...relevantIsins,
        BENCHMARK_TICKERS.MSCI_WORLD.key,
        BENCHMARK_TICKERS.SP500.key,
        BENCHMARK_TICKERS.BEL20.key,
      ]);
      const priceHistoryByIsin: Record<string, DailyPricePoint[]> = {};
      const currentPriceByIsin: Record<string, number | null> = {};
      const missingHistoryIsins: string[] = [];

      for (const isin of relevantIsins) {
        const hist = historyByIsin[isin] ?? [];
        priceHistoryByIsin[isin] = hist;
        currentPriceByIsin[isin] = instByIsin.get(isin)?.currentPriceEur ?? null;
        if (hist.length === 0 && instByIsin.get(isin)?.ticker) {
          missingHistoryIsins.push(isin);
        }
      }

      if (missingHistoryIsins.length > 0) {
        try {
          await refreshHistoryAndMetadata(db, {
            force: false,
            isins: missingHistoryIsins,
          });
          const refreshed = await getPriceHistoryMap(db, missingHistoryIsins);
          for (const isin of missingHistoryIsins) {
            priceHistoryByIsin[isin] = refreshed[isin] ?? [];
          }
        } catch {
          // Keep graceful fallback if offline
        }
      }

      const points = computePortfolioTimeSeries({
        transactions: filteredTxs,
        priceHistoryByIsin,
        currentPriceByIsin,
        timeframe,
      });

      const benchmarks = buildBenchmarkComparisonSeries({
        portfolioPoints: points,
        benchmarks: {
          msciWorld: historyByIsin[BENCHMARK_TICKERS.MSCI_WORLD.key] ?? [],
          sp500: historyByIsin[BENCHMARK_TICKERS.SP500.key] ?? [],
          bel20: historyByIsin[BENCHMARK_TICKERS.BEL20.key] ?? [],
        },
      });

      return c.json({
        timeframe,
        points,
        benchmarks,
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to compute portfolio history";
      return c.json({ error: message }, 500);
    }
  });

  app.post("/portfolio/history", async (c) => {
    try {
      let force = false;
      try {
        const body = (await c.req.json()) as { force?: boolean };
        force = Boolean(body?.force);
      } catch {
        // empty body is fine
      }
      const result = await refreshHistoryAndMetadata(db, { force });
      return c.json(result);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to refresh market history";
      return c.json({ error: message }, 500);
    }
  });

  app.get("/dividends", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const yearParam = c.req.query("year");
      const year = yearParam ? Number(yearParam) : undefined;
      const items = await listDividends(
        db,
        userId,
        year && Number.isFinite(year) ? year : undefined
      );
      return c.json({ dividends: items });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to list dividends";
      return c.json({ error: message }, 500);
    }
  });

  app.post("/dividends", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const body: unknown = await c.req.json();
      const parsed = createDividendSchema.parse(body);
      const dividend = await createDividend(db, userId, parsed);
      return c.json({ dividend }, 201);
    } catch (error) {
      if (error instanceof ZodError) {
        return c.json(
          { error: "Invalid dividend payload", details: error.flatten() },
          400
        );
      }
      const message =
        error instanceof Error ? error.message : "Failed to create dividend";
      return c.json({ error: message }, 500);
    }
  });

  app.patch("/dividends/:id", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const id = c.req.param("id");
      const body: unknown = await c.req.json();
      const patch = updateDividendSchema.parse(body);
      const dividend = await updateDividend(db, userId, id, patch);
      if (!dividend) {
        return c.json({ error: "Not found" }, 404);
      }
      return c.json({ dividend });
    } catch (error) {
      if (error instanceof ZodError) {
        return c.json(
          { error: "Invalid dividend update", details: error.flatten() },
          400
        );
      }
      const message =
        error instanceof Error ? error.message : "Failed to update dividend";
      return c.json({ error: message }, 500);
    }
  });

  app.delete("/dividends/:id", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const id = c.req.param("id");
      const deleted = await deleteDividend(db, userId, id);
      if (!deleted) {
        return c.json({ error: "Not found" }, 404);
      }
      return c.json({ deleted: true });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to delete dividend";
      return c.json({ error: message }, 500);
    }
  });

  app.get("/dividends/summary", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const taxpayerIdParam = c.req.query("taxpayerId") ?? null;
      const accountId = c.req.query("accountId") ?? null;
      const taxYear = Number(
        c.req.query("year") ?? Math.max(2026, new Date().getFullYear())
      );

      const taxpayers = await ensureDefaultTaxpayer(db, userId);
      const taxpayerId =
        taxpayerIdParam ??
        taxpayers.find((t) => t.isDefault)?.id ??
        taxpayers[0]?.id;
      const accounts = await listAccounts(db, userId);
      const taxProfiles = await listTaxProfiles(db, userId);
      const accountIds = accounts.map((a) => a.id);
      const allInst = await db.select().from(instruments);
      const allTxs = accountIds.length > 0
        ? await db.select().from(transactions).where(inArray(transactions.accountId, accountIds))
        : [];
      const allDivs = accountIds.length > 0
        ? await db.select().from(dividends).where(inArray(dividends.accountId, accountIds))
        : [];
      const metaByIsin = new Map(
        (await listInstrumentMetadata(db)).map((m) => [m.isin, m])
      );

      const instByIsin = new Map(allInst.map((i) => [i.isin, i]));
      const accById = new Map(accounts.map((a) => [a.id, a]));
      const shareByAccount = new Map<string, number>();

      for (const acc of accounts) {
        if (accountId && acc.id !== accountId) continue;
        const own = taxpayerId
          ? acc.ownerships.find((o) => o.taxpayerId === taxpayerId)
          : { ownershipShare: 1 };
        if (own && own.ownershipShare > 0) {
          shareByAccount.set(acc.id, own.ownershipShare);
        }
      }

      const payouts: DividendEnginePayoutInput[] = allDivs
        .filter((d) => shareByAccount.has(d.accountId))
        .map((d) => {
          const acc = accById.get(d.accountId);
          const inst = instByIsin.get(d.isin);
          return {
            id: d.id,
            accountId: d.accountId,
            accountName: acc?.name ?? d.accountId,
            taxRegime: acc?.defaultTaxRegime ?? "OPT_IN",
            ownershipShare: shareByAccount.get(d.accountId) ?? 1,
            isin: d.isin,
            instrumentName: inst?.name ?? d.isin,
            assetType: inst?.assetType ?? "STOCK",
            payDate: d.payDate,
            grossEur: d.grossEur,
            foreignWithholdingEur: d.foreignWithholdingEur,
            belgianRvEur: d.belgianRvEur,
            netEur: d.netEur,
            isExemptEligible: d.isExemptEligible,
          };
        });

      const taxSummary = calculateTaxSummary({
        taxpayers,
        taxProfiles,
        accounts: accounts.map((a) => ({
          id: a.id,
          name: a.name,
          broker: a.broker,
          defaultTaxRegime: a.defaultTaxRegime,
          ownerships: a.ownerships.map((o) => ({
            taxpayerId: o.taxpayerId,
            ownershipShare: o.ownershipShare,
          })),
          regimeHistory: a.regimeHistory.map((r) => ({
            taxYear: r.taxYear,
            taxRegime: r.taxRegime,
          })),
        })),
        instruments: allInst.map((i) => ({
          isin: i.isin,
          name: i.name,
          ticker: i.ticker,
          assetType: i.assetType,
          currency: i.currency,
          tobRate: i.tobRate,
          tobCapEur: i.tobCapEur,
          snapshotPrice2025Eur: i.snapshotPrice2025Eur,
          currentPriceEur: i.currentPriceEur,
        })),
        transactions: allTxs,
      });

      const holdingsMap = new Map<string, DividendHoldingProjectionInput>();
      for (const h of taxSummary.openHoldings) {
        const share = shareByAccount.get(h.accountId);
        if (!share) continue;
        const inst = instByIsin.get(h.isin);
        if (!inst) continue;

        const qty = h.totalQuantity * share;
        const costBasisEur = getHoldingPortfolioCostBasisEur(h) * share;
        const marketValueEur =
          inst.currentPriceEur != null ? qty * inst.currentPriceEur : costBasisEur;

        const prev = holdingsMap.get(h.isin);
        if (prev) {
          prev.marketValueEur += marketValueEur;
          prev.costBasisEur += costBasisEur;
        } else {
          holdingsMap.set(h.isin, {
            isin: h.isin,
            name: inst.name,
            assetType: inst.assetType,
            marketValueEur,
            costBasisEur,
            dividendYieldTtm: metaByIsin.get(h.isin)?.dividendYieldTtm ?? null,
          });
        }
      }

      const summary = computeDividendSummary({
        taxYear,
        payouts,
        holdings: Array.from(holdingsMap.values()),
      });

      return c.json({ summary });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to compute dividend summary";
      return c.json({ error: message }, 500);
    }
  });

  app.get("/watchlist", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const items = await enrichWatchlistItems(db, userId);
      return c.json({ items });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to load watchlist";
      return c.json({ error: message }, 500);
    }
  });

  app.post("/watchlist", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const body: unknown = await c.req.json();
      const parsed = createWatchlistSchema.parse(body);
      const item = await addWatchlistItemWithQuote(db, userId, parsed);
      return c.json({ item }, 201);
    } catch (error) {
      if (error instanceof ZodError) {
        return c.json(
          { error: "Invalid watchlist item", details: error.flatten() },
          400
        );
      }
      const message =
        error instanceof Error ? error.message : "Failed to add watchlist item";
      return c.json({ error: message }, 500);
    }
  });

  app.delete("/watchlist/:id", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const id = c.req.param("id");
      const deleted = await deleteWatchlistItem(db, userId, id);
      if (!deleted) {
        return c.json({ error: "Not found" }, 404);
      }
      return c.json({ deleted: true });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to delete watchlist item";
      return c.json({ error: message }, 500);
    }
  });

  app.get("/backup/export", async (c) => {
    const userId = c.get("authUser")!.id;
    const backup = await exportDatabaseBackup(db, userId);
    const dateStamp = backup.exportedAt.slice(0, 10);
    const filename = `meerwaardebelasting-backup-${dateStamp}.json`;

    return new Response(JSON.stringify(backup, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  });

  app.get("/backup/excel", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const buffer = await generateExcelBackupBuffer(db, userId);
      const dateStamp = new Date().toISOString().slice(0, 10);

      return new Response(new Uint8Array(buffer), {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="kapitas-local-backup-${dateStamp}.xlsx"`,
          "Cache-Control": "no-store",
        },
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to export Excel backup";
      return c.json({ error: message }, 500);
    }
  });

  app.post("/backup/restore", async (c) => {
    let payload: unknown;
    try {
      payload = await c.req.json();
    } catch {
      return c.json({ error: "Request body must be valid JSON" }, 400);
    }

    try {
      const userId = c.get("authUser")!.id;
      const restored = await restoreDatabaseBackup(db, userId, payload);
      return c.json({ restored }, 200);
    } catch (err) {
      if (err instanceof BackupValidationError) {
        return c.json({ error: err.message }, 400);
      }
      const message =
        err instanceof Error ? err.message : "Failed to restore backup";
      return c.json({ error: message }, 400);
    }
  });

  app.post("/backup/reset", async (c) => {
    try {
      let accountId: string | undefined;
      try {
        const body = (await c.req.json()) as { accountId?: unknown };
        if (typeof body?.accountId === "string" && body.accountId.trim() !== "") {
          accountId = body.accountId.trim();
        }
      } catch {
        // Empty body means full database reset
      }

      const userId = c.get("authUser")!.id;
      const reset = accountId
        ? await resetAccountData(db, userId, accountId)
        : await resetDatabase(db, userId);
      return c.json({ reset }, 200);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to reset database";
      return c.json({ error: message }, 500);
    }
  });

  return app;
}
