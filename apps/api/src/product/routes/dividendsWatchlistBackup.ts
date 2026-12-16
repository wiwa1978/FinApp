import { inArray } from "drizzle-orm";
import { Hono } from "hono";
import { z, ZodError } from "zod";
import type { PlatformDb } from "@platform/platform-db";
import type { AppEnv } from "../../context";
import { dividends, instruments, transactions } from "@product/db";
import {
  calculateTaxSummary,
  computeDividendSummary,
  getHoldingPortfolioCostBasisEur,
  type DividendEnginePayoutInput,
  type DividendHoldingProjectionInput,
} from "@product/core";
import {
  BackupValidationError,
  exportDatabaseBackup,
  resetAccountData,
  resetDatabase,
  restoreDatabaseBackup,
} from "../services/backup";
import {
  createDividend,
  createDividendSchema,
  deleteDividend,
  listDividends,
  updateDividend,
  updateDividendSchema,
} from "../services/dividends";
import { generateExcelBackupBuffer } from "../services/excelBackup";
import { listInstrumentMetadata } from "../services/historyCache";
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
  getWatchlistGroups,
  saveWatchlistGroups,
  watchlistGroupSchema,
} from "../services/watchlist";

export function createDividendsWatchlistBackupRouter(db: PlatformDb) {
  const app = new Hono<AppEnv>();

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

  app.get("/watchlist/groups", async (c) => {
    const userId = c.get("authUser")!.id;
    const groups = await getWatchlistGroups(db, userId);
    return c.json({ groups });
  });

  app.put("/watchlist/groups", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const body = (await c.req.json()) as { groups?: unknown };
      const parsed = z.array(watchlistGroupSchema).safeParse(body?.groups ?? []);
      if (!parsed.success) {
        return c.json({ error: "Invalid watchlist groups" }, 400);
      }
      const groups = await saveWatchlistGroups(db, userId, parsed.data);
      return c.json({ groups });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to save watchlist groups";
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
