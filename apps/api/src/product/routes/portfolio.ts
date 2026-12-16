import { Hono } from "hono";
import { ZodError } from "zod";
import type { PlatformDb } from "@platform/platform-db";
import type { AppEnv } from "../../context";
import {
  createAccountSchema,
  updateAccountSchema,
  createTaxpayerSchema,
  updateTaxpayerSchema,
  updateTaxProfileSchema,
} from "@product/contracts";
import { evaluateNotifications } from "../services/notifications";
import {
  createOtherWealth,
  createOtherWealthSchema,
  deleteOtherWealth,
  listOtherWealth,
  updateOtherWealth,
  updateOtherWealthSchema,
} from "../services/otherWealth";
import {
  createAccount,
  createTaxpayer,
  deleteAccount,
  deleteTaxpayer,
  ensureDefaultTaxpayer,
  getTaxProfile,
  listAccounts,
  listTaxProfiles,
  updateAccount,
  updateTaxpayer,
  updateTaxProfile,
} from "../services/portfolioConfig";
import {
  appPreferencesPatchSchema,
  getAppPreferences,
  updateAppPreferences,
} from "../services/preferences";

export function createPortfolioRouter(db: PlatformDb) {
  const app = new Hono<AppEnv>();

  app.get("/bootstrap", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const taxpayers = await ensureDefaultTaxpayer(db, userId);
      const accounts = await listAccounts(db, userId);
      const taxProfiles = await listTaxProfiles(db, userId);
      const preferences = await getAppPreferences(db, userId);
      return c.json({ taxpayers, accounts, taxProfiles, preferences });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to bootstrap";
      return c.json({ error: message }, 500);
    }
  });

  app.get("/accounts", async (c) => {
    const userId = c.get("authUser")!.id;
    const accounts = await listAccounts(db, userId);
    return c.json({ accounts });
  });

  app.post("/accounts", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const body: unknown = await c.req.json();
      const parsed = createAccountSchema.safeParse(body);
      if (!parsed.success) {
        return c.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
          400
        );
      }
      const account = await createAccount(db, userId, parsed.data);
      return c.json({ account }, 201);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to create Account";
      return c.json({ error: message }, 400);
    }
  });

  app.patch("/accounts/:id", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const id = c.req.param("id");
      const body: unknown = await c.req.json();
      const parsed = updateAccountSchema.safeParse(body);
      if (!parsed.success) {
        return c.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
          400
        );
      }
      const account = await updateAccount(db, userId, id, parsed.data);
      return c.json({ account });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to update Account";
      return c.json({ error: message }, 400);
    }
  });

  app.delete("/accounts/:id", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const id = c.req.param("id");
      await deleteAccount(db, userId, id);
      return c.json({ ok: true });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to delete Account";
      return c.json({ error: message }, 400);
    }
  });

  app.get("/taxpayers", async (c) => {
    const userId = c.get("authUser")!.id;
    const taxpayers = await ensureDefaultTaxpayer(db, userId);
    return c.json({ taxpayers });
  });

  app.post("/taxpayers", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const body: unknown = await c.req.json();
      const parsed = createTaxpayerSchema.safeParse(body);
      if (!parsed.success) {
        return c.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
          400
        );
      }
      const taxpayer = await createTaxpayer(db, userId, parsed.data);
      return c.json({ taxpayer }, 201);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to create Taxpayer";
      return c.json({ error: message }, 400);
    }
  });

  app.patch("/taxpayers/:id", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const id = c.req.param("id");
      const body: unknown = await c.req.json();
      const parsed = updateTaxpayerSchema.safeParse(body);
      if (!parsed.success) {
        return c.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
          400
        );
      }
      const taxpayer = await updateTaxpayer(db, userId, id, parsed.data);
      return c.json({ taxpayer });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to update Taxpayer";
      return c.json({ error: message }, 400);
    }
  });

  app.delete("/taxpayers/:id", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const id = c.req.param("id");
      await deleteTaxpayer(db, userId, id);
      return c.json({ ok: true });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to delete Taxpayer";
      return c.json({ error: message }, 400);
    }
  });

  app.get("/tax-profiles/:taxpayerId", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const taxpayerId = c.req.param("taxpayerId");
      const taxProfile = await getTaxProfile(db, userId, taxpayerId);
      return c.json({ taxProfile });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to load Tax Profile";
      return c.json({ error: message }, 400);
    }
  });

  app.put("/tax-profiles/:taxpayerId", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const taxpayerId = c.req.param("taxpayerId");
      const body: unknown = await c.req.json();
      const parsed = updateTaxProfileSchema.safeParse(body);
      if (!parsed.success) {
        return c.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
          400
        );
      }
      const taxProfile = await updateTaxProfile(db, userId, taxpayerId, parsed.data);
      return c.json({ taxProfile });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to update Tax Profile";
      return c.json({ error: message }, 400);
    }
  });

  app.get("/preferences", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const preferences = await getAppPreferences(db, userId);
      return c.json({ preferences });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to load preferences";
      return c.json({ error: message }, 500);
    }
  });

  app.patch("/preferences", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const body: unknown = await c.req.json();
      const patch = appPreferencesPatchSchema.parse(body);
      const preferences = await updateAppPreferences(db, userId, patch);
      return c.json({ preferences });
    } catch (error) {
      if (error instanceof ZodError) {
        return c.json(
          { error: "Invalid preferences payload", details: error.flatten() },
          400
        );
      }
      const message =
        error instanceof Error ? error.message : "Failed to update preferences";
      return c.json({ error: message }, 500);
    }
  });

  app.get("/notifications", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const notifications = await evaluateNotifications(db, userId);
      return c.json({ notifications });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to evaluate notifications";
      return c.json({ error: message }, 500);
    }
  });

  app.get("/other-wealth", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const taxpayerId = c.req.query("taxpayerId") ?? undefined;
      const items = await listOtherWealth(db, userId, taxpayerId);
      return c.json({ items });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to load other wealth";
      return c.json({ error: message }, 500);
    }
  });

  app.post("/other-wealth", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const body: unknown = await c.req.json();
      const parsed = createOtherWealthSchema.parse(body);
      const item = await createOtherWealth(db, userId, parsed);
      return c.json({ item }, 201);
    } catch (error) {
      if (error instanceof ZodError) {
        return c.json(
          { error: "Invalid other wealth payload", details: error.flatten() },
          400
        );
      }
      const message =
        error instanceof Error ? error.message : "Failed to create other wealth";
      return c.json({ error: message }, 500);
    }
  });

  app.patch("/other-wealth/:id", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const id = c.req.param("id");
      const body: unknown = await c.req.json();
      const patch = updateOtherWealthSchema.parse(body);
      const item = await updateOtherWealth(db, userId, id, patch);
      if (!item) {
        return c.json({ error: "Not found" }, 404);
      }
      return c.json({ item });
    } catch (error) {
      if (error instanceof ZodError) {
        return c.json(
          { error: "Invalid update payload", details: error.flatten() },
          400
        );
      }
      const message =
        error instanceof Error ? error.message : "Failed to update other wealth";
      return c.json({ error: message }, 500);
    }
  });

  app.delete("/other-wealth/:id", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const id = c.req.param("id");
      const deleted = await deleteOtherWealth(db, userId, id);
      if (!deleted) {
        return c.json({ error: "Not found" }, 404);
      }
      return c.json({ deleted: true });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to delete other wealth";
      return c.json({ error: message }, 500);
    }
  });

  return app;
}
