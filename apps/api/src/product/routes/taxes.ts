import { Hono } from "hono";
import { inArray } from "drizzle-orm";
import type { PlatformDb } from "@platform/platform-db";
import type { AppEnv } from "../../context";
import { tobCalculatorRequestSchema } from "@product/contracts";
import {
  compareScenariosRequestSchema,
  simulateRequestSchema,
} from "@product/contracts";
import { dividends, instruments, transactions } from "@product/db";
import { runAangiftecheck } from "@product/core";
import { computeDividendSummary } from "@product/core";
import { runOptimizer, type OptimizerRequestMode } from "@product/core";
import { getBuiltInScenarioPresets } from "@product/core";
import {
  calculateTaxSummary,
  createEmptyTaxpayerYearSummary,
} from "@product/core";
import { calculateSingleTradeTob, computeTobSummary } from "@product/core";
import { getMessages } from "@product/contracts";
import { renderTaxReturnPdfBuffer } from "../pdf/TaxReturnDocument";
import { buildDashboardViewModel } from "../services/dashboardSummary";
import { listInstrumentMetadata } from "../services/historyCache";
import { ensureDefaultTaxpayer, listAccounts, listTaxProfiles } from "../services/portfolioConfig";
import {
  computePortfolioTaxSummary,
  listInstruments,
  loadPortfolioEngineContext,
} from "../services/portfolioData";
import {
  comparePortfolioScenarios,
  createSavedScenario,
  createScenarioSchema,
  deleteSavedScenario,
  listSavedScenarios,
  updateSavedScenario,
  updateScenarioSchema,
} from "../services/scenarios";
import { runPortfolioSimulation } from "../services/simulationService";

function slugifyName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "taxpayer";
}

interface OptimizerRequestBody {
  taxpayerId?: string;
  taxYear?: number;
  mode?: OptimizerRequestMode;
  targetCashEur?: number;
}

export function createTaxesRouter(db: PlatformDb) {
  const app = new Hono<AppEnv>();

  app.get("/tax-summary", async (c) => {
    const userId = c.get("authUser")!.id;
    const yearParam = c.req.query("year");
    const parsedYear = yearParam ? Number(yearParam) : undefined;
    const targetYear =
      parsedYear && Number.isInteger(parsedYear) && parsedYear >= 2026
        ? parsedYear
        : undefined;

    const taxpayerIdParam = c.req.query("taxpayerId")?.trim() || undefined;

    const summary = await computePortfolioTaxSummary(db, userId, { targetYear });
    const taxpayers = await ensureDefaultTaxpayer(db, userId);
    const resolvedTaxpayerId =
      (taxpayerIdParam && taxpayers.some((tp) => tp.id === taxpayerIdParam)
        ? taxpayerIdParam
        : undefined) ??
      taxpayers.find((tp) => tp.isDefault)?.id ??
      taxpayers[0]?.id ??
      null;

    const resolvedTaxYear =
      targetYear ??
      summary.yearsComputed[summary.yearsComputed.length - 1] ??
      Math.max(2026, new Date().getFullYear());

    const viewModel = resolvedTaxpayerId
      ? buildDashboardViewModel({
          summary,
          taxpayerId: resolvedTaxpayerId,
          taxYear: resolvedTaxYear,
          accounts: await listAccounts(db, userId),
          instruments: await listInstruments(db),
        })
      : null;

    return c.json({ summary, viewModel });
  });

  app.get("/taxes/overview", async (c) => {
    try {
      const userId = c.get("authUser")!.id;
      const taxpayerIdParam = c.req.query("taxpayerId") ?? null;
      const taxYear = Number(
        c.req.query("year") ?? Math.max(2026, new Date().getFullYear())
      );

      const taxpayers = await ensureDefaultTaxpayer(db, userId);
      const taxpayerId =
        taxpayerIdParam ??
        taxpayers.find((t) => t.isDefault)?.id ??
        taxpayers[0]?.id ??
        "";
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

      const taxpayerAccounts = accounts.filter((a) =>
        a.ownerships.some((o) => o.taxpayerId === taxpayerId)
      );
      const shareByAccount = new Map(
        taxpayerAccounts.map((a) => [
          a.id,
          a.ownerships.find((o) => o.taxpayerId === taxpayerId)?.ownershipShare ??
            0,
        ])
      );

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
        targetYear: taxYear,
      });

      const accById = new Map(taxpayerAccounts.map((a) => [a.id, a]));
      const tobSummary = computeTobSummary({
        taxYear,
        transactions: allTxs
          .filter((tx) => shareByAccount.has(tx.accountId))
          .map((tx) => {
            const acc = accById.get(tx.accountId)!;
            const inst = instByIsin.get(tx.isin);
            return {
              id: tx.id,
              date: tx.date,
              accountId: tx.accountId,
              accountName: acc.name,
              withholdsTob: acc.withholdsTob,
              ownershipShare: shareByAccount.get(tx.accountId) ?? 1,
              isin: tx.isin,
              instrumentName: inst?.name ?? tx.isin,
              type: tx.type,
              tradeAmountEur: tx.quantity * tx.unitPriceEur,
              tobRate: inst?.tobRate ?? 0.0035,
              tobCapEur: inst?.tobCapEur ?? 1600,
              recordedTobEur: tx.tobEur,
            };
          }),
      });

      const divSummary = computeDividendSummary({
        taxYear,
        payouts: allDivs
          .filter((d) => shareByAccount.has(d.accountId))
          .map((d) => {
            const acc = accById.get(d.accountId)!;
            const inst = instByIsin.get(d.isin);
            return {
              id: d.id,
              accountId: d.accountId,
              accountName: acc.name,
              taxRegime: acc.defaultTaxRegime,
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
          }),
        holdings: [],
      });

      const missingSnapshotSet = new Set<string>();
      const reynderstaksMap = new Map<string, string>();
      for (const h of taxSummary.openHoldings) {
        if (!shareByAccount.has(h.accountId)) continue;
        if (h.pre2026Block?.missingSnapshotPrice) {
          missingSnapshotSet.add(h.isin);
        }
        const inst = instByIsin.get(h.isin);
        const meta = metaByIsin.get(h.isin);
        if (meta?.isBondMixed || inst?.assetType === "BOND") {
          reynderstaksMap.set(h.isin, inst?.name ?? h.isin);
        }
      }

      const tpYearSummary =
        taxSummary.taxpayerSummaries[taxpayerId]?.years[taxYear];
      const activeTaxpayer = taxpayers.find((t) => t.id === taxpayerId);

      const auditCheck = runAangiftecheck({
        taxYear,
        taxpayerName: activeTaxpayer?.name,
        accounts: taxpayerAccounts.map((a) => ({
          id: a.id,
          name: a.name,
          broker: a.broker,
          taxRegime: a.defaultTaxRegime,
          withholdsTob: a.withholdsTob,
        })),
        missingSnapshotIsins: Array.from(missingSnapshotSet),
        reynderstaksIsins: Array.from(reynderstaksMap.entries()).map(
          ([isin, name]) => ({ isin, name })
        ),
        reclaimableDividendRvEur: divSummary.exemption.reclaimableRvEur,
        foreignDividendRvDueEur: divSummary.exemption.foreignUnwithheldRvDueEur,
        selfDeclareTobEur: tobSummary.totalSelfDeclareDueEur,
        netCgtPayableEur: tpYearSummary?.netTaxPayableEur ?? 0,
      });

      return c.json({ tobSummary, auditCheck });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to load tax overview";
      return c.json({ error: message }, 500);
    }
  });

  app.get("/tax-return/pdf", async (c) => {
    const yearParam = c.req.query("year") ?? null;
    const taxpayerIdParam = c.req.query("taxpayerId") ?? null;

    const defaultYear = Math.max(2026, new Date().getFullYear());
    let taxYear = defaultYear;
    if (yearParam !== null && yearParam.trim() !== "") {
      const parsed = Number(yearParam);
      if (!Number.isInteger(parsed) || parsed < 2026 || parsed > 2100) {
        return c.json(
          { error: "Invalid tax year (must be an integer >= 2026)" },
          400
        );
      }
      taxYear = parsed;
    }

    const userId = c.get("authUser")!.id;
    const allTaxpayers = await ensureDefaultTaxpayer(db, userId);
    const targetTaxpayer = taxpayerIdParam
      ? allTaxpayers.find((t) => t.id === taxpayerIdParam)
      : allTaxpayers.find((t) => t.isDefault) ?? allTaxpayers[0];

    if (!targetTaxpayer) {
      return c.json(
        { error: `Taxpayer not found: ${taxpayerIdParam ?? ""}` },
        404
      );
    }

    const taxResult = await computePortfolioTaxSummary(db, userId, { targetYear: taxYear });
    const yearSummary =
      taxResult.taxpayerSummaries[targetTaxpayer.id]?.years[taxYear] ??
      createEmptyTaxpayerYearSummary(targetTaxpayer.id, taxYear);

    const allAccounts = await listAccounts(db, userId);
    const allInstruments = await listInstruments(db);
    const accountNames: Record<string, string> = {};
    for (const acc of allAccounts) {
      accountNames[acc.id] = acc.name;
    }
    const instrumentNames: Record<string, string> = {};
    for (const inst of allInstruments) {
      instrumentNames[inst.isin] = inst.name;
    }

    const langParam = c.req.query("lang");
    const messages = getMessages(langParam === "nl" ? "nl" : "en");

    const taxpayerAccounts = allAccounts.filter((a) =>
      a.ownerships.some((o) => o.taxpayerId === targetTaxpayer.id)
    );
    const shareByAccount = new Map(
      taxpayerAccounts.map((a) => [
        a.id,
        a.ownerships.find((o) => o.taxpayerId === targetTaxpayer.id)
          ?.ownershipShare ?? 0,
      ])
    );
    const accById = new Map(taxpayerAccounts.map((a) => [a.id, a]));
    const instByIsin = new Map(allInstruments.map((i) => [i.isin, i]));
    const accountIds = allAccounts.map((a) => a.id);
    const allDivs = accountIds.length > 0
      ? await db.select().from(dividends).where(inArray(dividends.accountId, accountIds))
      : [];
    const allTxs = accountIds.length > 0
      ? await db.select().from(transactions).where(inArray(transactions.accountId, accountIds))
      : [];
    const metaByIsin = new Map((await listInstrumentMetadata(db)).map((m) => [m.isin, m]));

    const divSummary = computeDividendSummary({
      taxYear,
      payouts: allDivs
        .filter((d) => shareByAccount.has(d.accountId))
        .map((d) => {
          const acc = accById.get(d.accountId)!;
          const inst = instByIsin.get(d.isin);
          return {
            id: d.id,
            accountId: d.accountId,
            accountName: acc.name,
            taxRegime: acc.defaultTaxRegime,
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
        }),
      holdings: [],
    });

    const tobSummary = computeTobSummary({
      taxYear,
      transactions: allTxs
        .filter((tx) => shareByAccount.has(tx.accountId))
        .map((tx) => {
          const acc = accById.get(tx.accountId)!;
          const inst = instByIsin.get(tx.isin);
          return {
            id: tx.id,
            date: tx.date,
            accountId: tx.accountId,
            accountName: acc.name,
            withholdsTob: acc.withholdsTob,
            ownershipShare: shareByAccount.get(tx.accountId) ?? 1,
            isin: tx.isin,
            instrumentName: inst?.name ?? tx.isin,
            type: tx.type,
            tradeAmountEur: tx.quantity * tx.unitPriceEur,
            tobRate: inst?.tobRate ?? 0.0035,
            tobCapEur: inst?.tobCapEur ?? 1600,
            recordedTobEur: tx.tobEur,
          };
        }),
    });

    const auditNotices: string[] = [];
    if (taxpayerAccounts.some((a) => a.defaultTaxRegime === "FOREIGN")) {
      auditNotices.push(
        "Foreign account(s) detected: verify NBB/CAP registration and Tax-on-Web Vak XIII disclosure."
      );
    }
    const bondFunds = allInstruments.filter(
      (i) => i.assetType === "BOND" || metaByIsin.get(i.isin)?.isBondMixed
    );
    if (bondFunds.length > 0) {
      auditNotices.push(
        `Reynders Tax notice: bond/mixed funds (${bondFunds.map((b) => b.name).join(", ")}) may be subject to 30% Reynders tax upon sale.`
      );
    }

    const pdfBuffer = await renderTaxReturnPdfBuffer({
      taxpayerName: targetTaxpayer.name,
      taxpayerId: targetTaxpayer.id,
      taxYear,
      generatedAt: new Date().toISOString(),
      summary: yearSummary,
      accountNames,
      instrumentNames,
      disclaimer: messages.disclaimer.notTaxAdvice,
      dividendDossier: {
        grossEur: divSummary.totals.grossEur,
        foreignWithholdingEur: divSummary.totals.foreignWithholdingEur,
        belgianRvEur: divSummary.totals.belgianRvEur,
        reclaimableRvEur: divSummary.exemption.reclaimableRvEur,
        foreignUnwithheldRvDueEur: divSummary.exemption.foreignUnwithheldRvDueEur,
      },
      tobDossier: {
        totalTobPaidAllAccountsEur: tobSummary.totalTobPaidAllAccountsEur,
        totalWithheldByBrokersEur: tobSummary.totalWithheldByBrokersEur,
        totalSelfDeclareDueEur: tobSummary.totalSelfDeclareDueEur,
      },
      auditNotices,
    });

    const filename = `meerwaardebelasting-${slugifyName(targetTaxpayer.name)}-${taxYear}.pdf`;

    return new Response(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  });

  app.post("/simulate", async (c) => {
    try {
      const rawBody: unknown = await c.req.json();
      const parsed = simulateRequestSchema.safeParse(rawBody);
      if (!parsed.success) {
        return c.json(
          {
            error: "Invalid simulation payload",
            details: parsed.error.flatten(),
          },
          400
        );
      }

      const userId = c.get("authUser")!.id;
      const result = await runPortfolioSimulation(db, userId, {
        sales: parsed.data.sales,
        targetYear: parsed.data.targetYear,
      });

      return c.json(result);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to run sale simulation";
      return c.json({ error: message }, 400);
    }
  });

  app.post("/optimizer", async (c) => {
    let body: OptimizerRequestBody;
    try {
      body = (await c.req.json()) as OptimizerRequestBody;
    } catch {
      return c.json({ error: "Invalid JSON request body" }, 400);
    }

    const mode: OptimizerRequestMode = body.mode ?? "TAX_OPTIMIZATION";
    if (mode !== "TAX_OPTIMIZATION" && mode !== "CASH_NEED") {
      return c.json(
        { error: "mode must be TAX_OPTIMIZATION or CASH_NEED" },
        400
      );
    }

    const taxYear = body.taxYear ?? 2026;
    if (!Number.isInteger(taxYear) || taxYear < 2026 || taxYear > 2100) {
      return c.json({ error: "taxYear must be an integer >= 2026" }, 400);
    }

    if (mode === "CASH_NEED") {
      if (
        typeof body.targetCashEur !== "number" ||
        !Number.isFinite(body.targetCashEur) ||
        body.targetCashEur <= 0
      ) {
        return c.json(
          { error: "targetCashEur must be a positive number for CASH_NEED mode" },
          400
        );
      }
    }

    const userId = c.get("authUser")!.id;
    const taxpayers = await ensureDefaultTaxpayer(db, userId);
    const taxpayer = body.taxpayerId
      ? taxpayers.find((t) => t.id === body.taxpayerId)
      : taxpayers.find((t) => t.isDefault) ?? taxpayers[0];

    if (!taxpayer) {
      return c.json({ error: `Taxpayer not found: ${body.taxpayerId}` }, 404);
    }

    const ctx = await loadPortfolioEngineContext(db, userId);
    const taxSummary = calculateTaxSummary({
      ...ctx,
      targetYear: taxYear,
      asOfYear: taxYear,
    });

    const yearSummary = taxSummary.taxpayerSummaries[taxpayer.id]?.years[taxYear];
    if (!yearSummary) {
      return c.json(
        { error: `No tax summary available for year ${taxYear}` },
        400
      );
    }

    const result = runOptimizer({
      mode,
      targetCashEur: mode === "CASH_NEED" ? body.targetCashEur : undefined,
      taxpayerId: taxpayer.id,
      taxYear,
      yearSummary,
      openHoldings: taxSummary.openHoldings,
      accounts: ctx.accounts,
      instruments: ctx.instruments,
    });

    return c.json({
      result,
      yearsAvailable: taxSummary.yearsComputed,
    });
  });

  app.get("/scenarios", async (c) => {
    const userId = c.get("authUser")!.id;
    const requestedTaxpayerId = c.req.query("taxpayerId") ?? null;

    const taxpayers = await ensureDefaultTaxpayer(db, userId);
    const taxpayer = requestedTaxpayerId
      ? taxpayers.find((t) => t.id === requestedTaxpayerId)
      : taxpayers.find((t) => t.isDefault) ?? taxpayers[0];

    if (!taxpayer) {
      return c.json(
        { error: `Taxpayer not found: ${requestedTaxpayerId}` },
        404
      );
    }

    const saved = await listSavedScenarios(db, userId, taxpayer.id);
    const presets = getBuiltInScenarioPresets();

    return c.json({
      taxpayerId: taxpayer.id,
      scenarios: saved,
      presets,
    });
  });

  app.post("/scenarios", async (c) => {
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return c.json({ error: "Invalid JSON request body" }, 400);
    }

    const parsed = createScenarioSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json(
        {
          error: "Invalid scenario payload",
          details: parsed.error.flatten(),
        },
        400
      );
    }

    const userId = c.get("authUser")!.id;
    const taxpayers = await ensureDefaultTaxpayer(db, userId);
    const taxpayer = parsed.data.taxpayerId
      ? taxpayers.find((t) => t.id === parsed.data.taxpayerId)
      : taxpayers.find((t) => t.isDefault) ?? taxpayers[0];

    if (!taxpayer) {
      return c.json(
        { error: `Taxpayer not found: ${parsed.data.taxpayerId}` },
        404
      );
    }

    const created = await createSavedScenario(db, userId, {
      ...parsed.data,
      taxpayerId: taxpayer.id,
    });

    return c.json({ scenario: created }, 201);
  });

  app.patch("/scenarios/:id", async (c) => {
    const id = c.req.param("id");
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return c.json({ error: "Invalid JSON request body" }, 400);
    }

    const parsed = updateScenarioSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json(
        {
          error: "Invalid scenario update payload",
          details: parsed.error.flatten(),
        },
        400
      );
    }

    const userId = c.get("authUser")!.id;
    const updated = await updateSavedScenario(db, userId, id, parsed.data);
    if (!updated) {
      return c.json({ error: `Scenario not found: ${id}` }, 404);
    }

    return c.json({ scenario: updated });
  });

  app.delete("/scenarios/:id", async (c) => {
    const userId = c.get("authUser")!.id;
    const id = c.req.param("id");
    const deleted = await deleteSavedScenario(db, userId, id);
    if (!deleted) {
      return c.json({ error: `Scenario not found: ${id}` }, 404);
    }

    return c.json({ deleted: true, id });
  });

  app.post("/scenarios/compare", async (c) => {
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return c.json({ error: "Invalid JSON request body" }, 400);
    }

    const parsed = compareScenariosRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json(
        {
          error: "Invalid scenario comparison request",
          details: parsed.error.flatten(),
        },
        400
      );
    }

    const userId = c.get("authUser")!.id;
    const taxpayers = await ensureDefaultTaxpayer(db, userId);
    const taxpayer = parsed.data.taxpayerId
      ? taxpayers.find((t) => t.id === parsed.data.taxpayerId)
      : taxpayers.find((t) => t.isDefault) ?? taxpayers[0];

    if (!taxpayer) {
      return c.json(
        { error: `Taxpayer not found: ${parsed.data.taxpayerId}` },
        404
      );
    }

    const comparison = await comparePortfolioScenarios(db, userId, {
      taxpayerId: taxpayer.id,
      horizonYears: parsed.data.horizonYears,
      annualGrowthRate: parsed.data.annualGrowthRate,
      scenarioIds: parsed.data.scenarioIds,
    });

    return c.json({ comparison });
  });

  app.post("/calculators/tob", async (c) => {
    try {
      const body: unknown = await c.req.json();
      const parsed = tobCalculatorRequestSchema.safeParse(body);
      if (!parsed.success) {
        return c.json(
          {
            error: "Invalid TOB calculator payload",
            details: parsed.error.flatten(),
          },
          400
        );
      }

      const { amountEur, tobRate, tobCapEur, tradesPerYear } = parsed.data;
      const singleTradeTobEur = calculateSingleTradeTob(
        amountEur,
        tobRate,
        tobCapEur
      );
      const annualTobEur =
        Math.round(singleTradeTobEur * tradesPerYear * 100) / 100;

      return c.json({ singleTradeTobEur, annualTobEur });
    } catch (error) {
      return c.json(
        {
          error:
            error instanceof Error ? error.message : "Failed to calculate TOB",
        },
        400
      );
    }
  });

  return app;
}
