import { inArray } from "drizzle-orm";
import type { PlatformDb } from "@platform/platform-db";
import { instruments, otherWealth } from "@product/db";
import { getPriceHistoryMap } from "./historyCache";
import { listTaxpayers } from "./portfolioConfig";
import { getAppPreferences } from "./preferences";

export interface AppNotification {
  id: string;
  type: "PRICE_MOVE" | "OTHER_WEALTH_REMINDER";
  titleNl: string;
  titleEn: string;
  detailNl: string;
  detailEn: string;
  href: string;
}

const SIX_MONTHS_MS = 180 * 24 * 60 * 60 * 1000;
const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;

export async function evaluateNotifications(
  db: PlatformDb,
  userId: string,
  nowMs: number = Date.now()
): Promise<AppNotification[]> {
  const prefs = await getAppPreferences(db, userId);
  const notifications: AppNotification[] = [];

  // 1. Price move alerts (doubled threshold for crypto)
  if (prefs.notifications.enablePriceAlerts) {
    const baseThreshold = prefs.notifications.priceMoveThresholdPct;
    const allInst = await db.select().from(instruments);
    const historyByIsin = await getPriceHistoryMap(db, allInst.map((i) => i.isin));
    for (const inst of allInst) {
      const hist = historyByIsin[inst.isin] ?? [];
      if (hist.length < 2) continue;
      const prev = hist[hist.length - 2]!.closeEur;
      const last = hist[hist.length - 1]!.closeEur;
      if (prev <= 0) continue;
      const changePct = ((last - prev) / prev) * 100;
      const threshold =
        inst.assetType === "CRYPTO" ? baseThreshold * 2 : baseThreshold;
      if (Math.abs(changePct) >= threshold) {
        const sign = changePct >= 0 ? "+" : "";
        notifications.push({
          id: `price-${inst.isin}-${hist[hist.length - 1]!.date}`,
          type: "PRICE_MOVE",
          titleNl: `Grote koersbeweging: ${inst.name} (${sign}${changePct.toFixed(1)}%)`,
          titleEn: `Large price move: ${inst.name} (${sign}${changePct.toFixed(1)}%)`,
          detailNl: `Overschrijdt je ingestelde drempel van ${threshold}%.`,
          detailEn: `Exceeds your configured ${threshold}% alert threshold.`,
          href: "/dashboard",
        });
      }
    }
  }

  // 2. Ander vermogen refresh reminders
  if (prefs.notifications.enableOtherWealthReminders) {
    const userTaxpayers = await listTaxpayers(db, userId);
    const tpIds = userTaxpayers.map((t) => t.id);
    const items = tpIds.length > 0
      ? await db.select().from(otherWealth).where(inArray(otherWealth.taxpayerId, tpIds))
      : [];
    for (const item of items) {
      const updatedMs = Date.parse(item.updatedAt);
      if (!Number.isFinite(updatedMs)) continue;
      const ageMs = nowMs - updatedMs;
      const limit =
        item.category === "SAVINGS_ACCOUNT" ? SIX_MONTHS_MS : ONE_YEAR_MS;
      if (ageMs >= limit) {
        notifications.push({
          id: `wealth-${item.id}`,
          type: "OTHER_WEALTH_REMINDER",
          titleNl: `Werk '${item.name}' bij`,
          titleEn: `Update '${item.name}'`,
          detailNl:
            item.category === "SAVINGS_ACCOUNT"
              ? "Laatst bijgewerkt meer dan 6 maanden geleden."
              : "Laatst bijgewerkt meer dan 1 jaar geleden.",
          detailEn:
            item.category === "SAVINGS_ACCOUNT"
              ? "Last updated more than 6 months ago."
              : "Last updated more than 1 year ago.",
          href: "/dashboard",
        });
      }
    }
  }

  return notifications;
}
