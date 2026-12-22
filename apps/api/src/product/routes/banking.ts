import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { PlatformDb } from "@platform/platform-db";
import { bankConnections } from "@product/db";
import type { AppEnv } from "../../context";
import {
  createBankAccount,
  createBankCategory,
  createBankTransaction,
  deleteBankAccount,
  deleteBankCategory,
  deleteBankTransaction,
  getBankingDashboardSummary,
  listBankAccounts,
  listBankCategories,
  listBankTransactions,
  updateBankAccount,
  updateBankCategory,
} from "../services/banking";
import {
  completeEnableBankingCallback,
  getEnableBankingConfig,
  listBelgianAspsps,
  startEnableBankingAuth,
  syncEnableBankingConnection,
} from "../services/enableBanking";

const createAccountSchema = z.object({
  name: z.string().min(1).max(120),
  institution: z.string().max(120).optional(),
  iban: z.string().max(64).nullable().optional(),
  currency: z.string().min(3).max(3).optional(),
  accountType: z.enum(["CHECKING", "SAVINGS", "CARD"]).optional(),
  balanceEur: z.number().finite().optional(),
});

const updateAccountSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  institution: z.string().max(120).optional(),
  iban: z.string().max(64).nullable().optional(),
  accountType: z.enum(["CHECKING", "SAVINGS", "CARD"]).optional(),
  balanceEur: z.number().finite().optional(),
});

const createCategorySchema = z.object({
  name: z.string().min(1).max(80),
  kind: z.enum(["EXPENSE", "INCOME", "TRANSFER"]),
  color: z.string().min(4).max(20).optional(),
  monthlyBudgetEur: z.number().nonnegative().nullable().optional(),
});

const updateCategorySchema = z.object({
  name: z.string().min(1).max(80).optional(),
  color: z.string().min(4).max(20).optional(),
  monthlyBudgetEur: z.number().nonnegative().nullable().optional(),
});

const createTransactionSchema = z.object({
  bankAccountId: z.string().min(1),
  categoryId: z.string().nullable().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description: z.string().min(1).max(240),
  merchantName: z.string().max(120).nullable().optional(),
  amountEur: z.number().positive(),
  kind: z.enum(["EXPENSE", "INCOME", "TRANSFER"]),
});

const startAuthSchema = z.object({
  aspspName: z.string().min(1),
  aspspCountry: z.string().length(2).optional(),
  redirectUrl: z.string().url(),
});

export function createBankingRouter(db: PlatformDb) {
  const router = new Hono<AppEnv>();

  router.get("/banking/summary", async (c) => {
    const userId = c.get("authUser")!.id;
    const month = c.req.query("month");
    const summary = await getBankingDashboardSummary(db, userId, month);
    const accounts = await listBankAccounts(db, userId);
    const categories = await listBankCategories(db, userId);
    const eb = getEnableBankingConfig();
    return c.json({
      summary,
      accounts,
      categories,
      enableBankingConfigured: eb.configured,
    });
  });

  router.get("/banking/accounts", async (c) => {
    const userId = c.get("authUser")!.id;
    return c.json({ accounts: await listBankAccounts(db, userId) });
  });

  router.post("/banking/accounts", async (c) => {
    const userId = c.get("authUser")!.id;
    const parsed = createAccountSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid payload" }, 400);
    }
    const account = await createBankAccount(db, userId, parsed.data);
    return c.json({ account }, 201);
  });

  router.patch("/banking/accounts/:id", async (c) => {
    const userId = c.get("authUser")!.id;
    const parsed = updateAccountSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid payload" }, 400);
    }
    const account = await updateBankAccount(db, userId, c.req.param("id"), parsed.data);
    if (!account) return c.json({ error: "Account not found" }, 404);
    return c.json({ account });
  });

  router.delete("/banking/accounts/:id", async (c) => {
    const userId = c.get("authUser")!.id;
    const ok = await deleteBankAccount(db, userId, c.req.param("id"));
    if (!ok) return c.json({ error: "Account not found" }, 404);
    return c.json({ ok: true });
  });

  router.get("/banking/categories", async (c) => {
    const userId = c.get("authUser")!.id;
    return c.json({ categories: await listBankCategories(db, userId) });
  });

  router.post("/banking/categories", async (c) => {
    const userId = c.get("authUser")!.id;
    const parsed = createCategorySchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid payload" }, 400);
    }
    const category = await createBankCategory(db, userId, parsed.data);
    return c.json({ category }, 201);
  });

  router.patch("/banking/categories/:id", async (c) => {
    const userId = c.get("authUser")!.id;
    const parsed = updateCategorySchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid payload" }, 400);
    }
    const category = await updateBankCategory(db, userId, c.req.param("id"), parsed.data);
    if (!category) return c.json({ error: "Category not found" }, 404);
    return c.json({ category });
  });

  router.delete("/banking/categories/:id", async (c) => {
    const userId = c.get("authUser")!.id;
    const ok = await deleteBankCategory(db, userId, c.req.param("id"));
    if (!ok) return c.json({ error: "Category not found" }, 404);
    return c.json({ ok: true });
  });

  router.get("/banking/transactions", async (c) => {
    const userId = c.get("authUser")!.id;
    const kindParam = c.req.query("kind");
    const kind =
      kindParam === "EXPENSE" || kindParam === "INCOME" || kindParam === "TRANSFER"
        ? kindParam
        : undefined;
    const transactions = await listBankTransactions(db, userId, {
      accountId: c.req.query("accountId") || undefined,
      month: c.req.query("month") || undefined,
      kind,
      categoryId: c.req.query("categoryId") || undefined,
      search: c.req.query("search") || undefined,
    });
    return c.json({ transactions });
  });

  router.post("/banking/transactions", async (c) => {
    const userId = c.get("authUser")!.id;
    const parsed = createTransactionSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid payload" }, 400);
    }
    const transaction = await createBankTransaction(db, userId, parsed.data);
    return c.json({ transaction }, 201);
  });

  router.delete("/banking/transactions/:id", async (c) => {
    const userId = c.get("authUser")!.id;
    const ok = await deleteBankTransaction(db, userId, c.req.param("id"));
    if (!ok) return c.json({ error: "Transaction not found" }, 404);
    return c.json({ ok: true });
  });

  router.get("/banking/enable-banking/status", async (c) => {
    const userId = c.get("authUser")!.id;
    const eb = getEnableBankingConfig();
    const connections = await db
      .select()
      .from(bankConnections)
      .where(eq(bankConnections.userId, userId));
    return c.json({
      configured: eb.configured,
      appId: eb.appId,
      connections,
    });
  });

  router.get("/banking/enable-banking/aspsps", async (c) => {
    const country = c.req.query("country") || "BE";
    try {
      const aspsps = await listBelgianAspsps(country);
      return c.json({ aspsps });
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : "Enable Banking error" },
        400
      );
    }
  });

  router.post("/banking/enable-banking/auth", async (c) => {
    const userId = c.get("authUser")!.id;
    const parsed = startAuthSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid payload" }, 400);
    }
    try {
      const result = await startEnableBankingAuth(db, userId, parsed.data);
      return c.json(result);
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : "Enable Banking error" },
        400
      );
    }
  });

  router.get("/banking/enable-banking/callback", async (c) => {
    const userId = c.get("authUser")!.id;
    const code = c.req.query("code");
    const state = c.req.query("state");
    const appOrigin = (process.env.APP_URL || "http://localhost:3100").replace(/\/+$/, "");
    if (!code || !state) {
      return c.redirect(`${appOrigin}/extensions/bank/home?bank_error=missing_code`);
    }
    try {
      await completeEnableBankingCallback(db, userId, { code, state });
      return c.redirect(`${appOrigin}/extensions/bank/home?bank_connected=1`);
    } catch {
      return c.redirect(`${appOrigin}/extensions/bank/home?bank_error=auth_failed`);
    }
  });

  router.post("/banking/enable-banking/sync/:connectionId", async (c) => {
    const userId = c.get("authUser")!.id;
    try {
      const res = await syncEnableBankingConnection(
        db,
        userId,
        c.req.param("connectionId")
      );
      return c.json(res);
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : "Sync failed" },
        400
      );
    }
  });

  return router;
}
