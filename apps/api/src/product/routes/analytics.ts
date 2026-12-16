import { eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import type { PlatformDb } from "@platform/platform-db";
import type { AppEnv } from "../../context";
import { dividends, instruments, priceHistoryCache, transactions } from "@product/db";
import {
  buildBenchmarkComparisonSeries,
  calculateTaxSummary,
  computeHistoricalFifoRealizedPnl,
  computePortfolioAnalytics,
  computePortfolioTimeSeries,
  getHoldingPortfolioCostBasisEur,
  type AnalyticsHoldingInput,
  type AnalyticsTransactionFeeInput,
  type DailyPricePoint,
  type TimeSeriesDividendInput,
  type TimeSeriesTransactionInput,
} from "@product/core";
import type { ChartTimeframe } from "../services/dashboardSummary";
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
import { createDividendsWatchlistBackupRouter } from "./dividendsWatchlistBackup";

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

  app.route("/", createDividendsWatchlistBackupRouter(db));

  return app;
}
