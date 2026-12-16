import { Hono } from "hono";
import type { PlatformDb } from "@platform/platform-db";
import type { AppEnv } from "../../context";
import {
  importColumnMappingSchema,
  importCommitSchema,
  importPreviewJsonBodySchema,
  createTransactionSchema,
  transactionTypeEnumSchema,
  updateTransactionSchema,
  type TransactionType,
} from "@product/contracts";
import {
  parseBrokerFile,
  type GenericColumnMapping,
  type ParseResult,
} from "@product/core";
import { commitImport } from "../services/deduplicator";
import { importDividendsWithDedup } from "../services/dividends";
import {
  buildCommitTransactions,
  buildImportPreviewModel,
} from "../services/importPreview";
import {
  createLiveMarketDataProvider,
  syncMarketData,
} from "../services/marketData";
import {
  createTransaction,
  deleteTransaction,
  listTransactions,
  updateTransaction,
} from "../services/portfolioData";

function toPreviewResponse(result: ParseResult) {
  return {
    ...result,
    previewModels: {
      merged: buildImportPreviewModel(result, {
        mergeBuysPerInstrument: true,
        includeSells: true,
      }),
      unmerged: buildImportPreviewModel(result, {
        mergeBuysPerInstrument: false,
        includeSells: true,
      }),
    },
  };
}

export function createTransactionsRouter(db: PlatformDb) {
  const app = new Hono<AppEnv>();

  app.get("/transactions", async (c) => {
    const userId = c.get("authUser")!.id;
    const accountId = c.req.query("accountId") ?? undefined;
    const isin = c.req.query("isin") ?? undefined;
    const typeParam = c.req.query("type");
    const typeParsed = typeParam
      ? transactionTypeEnumSchema.safeParse(typeParam)
      : null;

    const list = await listTransactions(db, userId, {
      accountId,
      isin,
      type: typeParsed?.success ? (typeParsed.data as TransactionType) : undefined,
    });
    return c.json({ transactions: list });
  });

  app.post("/transactions", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const body: unknown = await c.req.json();
      const parsed = createTransactionSchema.safeParse(body);
      if (!parsed.success) {
        return c.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
          400
        );
      }

      const transaction = await createTransaction(db, userId, parsed.data);
      return c.json({ transaction }, 201);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to create Transaction";
      return c.json({ error: message }, 400);
    }
  });

  app.patch("/transactions/:id", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const id = c.req.param("id");
      const body: unknown = await c.req.json();
      const parsed = updateTransactionSchema.safeParse(body);
      if (!parsed.success) {
        return c.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
          400
        );
      }

      const transaction = await updateTransaction(db, userId, id, parsed.data);
      return c.json({ transaction });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to update Transaction";
      return c.json({ error: message }, 400);
    }
  });

  app.delete("/transactions/:id", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const id = c.req.param("id");
      await deleteTransaction(db, userId, id);
      return c.json({ ok: true });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to delete Transaction";
      return c.json({ error: message }, 400);
    }
  });

  app.post("/import/preview", async (c) => {
    try {
      const contentType = c.req.header("content-type") ?? "";

      if (contentType.includes("multipart/form-data")) {
        const formData = await c.req.formData();
        const file = formData.get("file");
        if (!(file instanceof File)) {
          return c.json(
            { error: "Missing file upload in form field 'file'." },
            400
          );
        }

        const rawMapping = formData.get("mapping");
        let manualMapping: GenericColumnMapping | undefined;
        if (typeof rawMapping === "string" && rawMapping.trim() !== "") {
          const parsedMapping = importColumnMappingSchema.safeParse(
            JSON.parse(rawMapping)
          );
          if (!parsedMapping.success) {
            return c.json(
              {
                error: "Invalid column mapping",
                details: parsedMapping.error.flatten(),
              },
              400
            );
          }
          manualMapping = parsedMapping.data;
        }

        const buffer = await file.arrayBuffer();
        const result = await parseBrokerFile({
          fileName: file.name,
          content: buffer,
          manualMapping,
        });

        return c.json(toPreviewResponse(result));
      }

      const body: unknown = await c.req.json();
      const parsed = importPreviewJsonBodySchema.safeParse(body);
      if (!parsed.success) {
        return c.json(
          { error: "Invalid preview request", details: parsed.error.flatten() },
          400
        );
      }

      const result = await parseBrokerFile({
        fileName: parsed.data.fileName,
        content: parsed.data.content,
        manualMapping: parsed.data.manualMapping,
      });

      return c.json(toPreviewResponse(result));
    } catch (error) {
      return c.json(
        {
          error:
            error instanceof Error
              ? error.message
              : "Failed to parse import file",
        },
        400
      );
    }
  });

  app.post("/import/commit", async (c) => {
    try {
      const body: unknown = await c.req.json();
      const parsed = importCommitSchema.safeParse(body);
      if (!parsed.success) {
        return c.json(
          {
            error: "Invalid import commit payload",
            details: parsed.error.flatten(),
          },
          400
        );
      }

      const resolvedTransactions = parsed.data.previewCommit
        ? buildCommitTransactions(parsed.data.previewCommit)
        : parsed.data.transactions;

      const userId = c.get("authUser")!.id;
      const result =
        resolvedTransactions.length > 0
          ? await commitImport(db, userId, {
              accountId: parsed.data.accountId,
              transactions: resolvedTransactions,
              instruments: parsed.data.instruments,
              cashBalanceEur: parsed.data.cashBalanceEur,
            })
          : {
              importedCount: 0,
              skippedCount: 0,
              instrumentsCreatedCount: 0,
              importedIds: [] as string[],
            };

      const dividendResult =
        parsed.data.dividends && parsed.data.dividends.length > 0
          ? await importDividendsWithDedup(
              db,
              userId,
              parsed.data.dividends.map((d) => ({
                accountId: parsed.data.accountId,
                isin: d.isin,
                payDate: d.payDate,
                grossEur: d.grossEur,
                foreignWithholdingEur: d.foreignWithholdingEur,
                belgianRvEur: d.belgianRvEur,
                netEur: d.netEur,
                source: "IMPORT" as const,
                externalId: d.externalId ?? null,
                notes: d.notes ?? null,
              }))
            )
          : { imported: 0, skipped: 0 };

      let marketDataSync = null;
      if (result.importedCount > 0 || result.instrumentsCreatedCount > 0) {
        try {
          const provider = createLiveMarketDataProvider();
          marketDataSync = await syncMarketData(db, provider, { userId });
        } catch {
          // Keep import successful even if external market data providers are temporarily unreachable
        }
      }

      return c.json({
        importedCount: result.importedCount,
        skippedCount: result.skippedCount,
        dividendsImportedCount: dividendResult.imported,
        dividendsSkippedCount: dividendResult.skipped,
        instrumentsCreatedCount: result.instrumentsCreatedCount,
        importedIds: result.importedIds,
        marketDataSync,
      });
    } catch (error) {
      return c.json(
        {
          error:
            error instanceof Error ? error.message : "Failed to commit import",
        },
        400
      );
    }
  });

  return app;
}
