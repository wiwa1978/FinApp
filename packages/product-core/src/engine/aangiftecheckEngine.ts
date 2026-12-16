import type { TaxRegime } from "@product/contracts";

export interface AuditCheckItem {
  id: string;
  severity: "action" | "warning" | "info" | "ok";
  titleNl: string;
  titleEn: string;
  detailNl: string;
  detailEn: string;
  actionHref?: string;
}

export interface AangiftecheckInput {
  taxYear: number;
  taxpayerName?: string;
  accounts: Array<{
    id: string;
    name: string;
    broker?: string;
    taxRegime: TaxRegime;
    withholdsTob: boolean;
  }>;
  missingSnapshotIsins: string[];
  reynderstaksIsins: Array<{ isin: string; name: string }>;
  reclaimableDividendRvEur: number;
  foreignDividendRvDueEur: number;
  selfDeclareTobEur: number;
  netCgtPayableEur: number;
}

export interface AangiftecheckResult {
  taxYear: number;
  readyCount: number;
  attentionCount: number;
  items: AuditCheckItem[];
}

export function runAangiftecheck(input: AangiftecheckInput): AangiftecheckResult {
  const items: AuditCheckItem[] = [];

  // 0. Missing account / broker tax profile
  if (input.accounts.length === 0) {
    const who = input.taxpayerName ? ` voor ${input.taxpayerName}` : "";
    const whoEn = input.taxpayerName ? ` for ${input.taxpayerName}` : "";
    items.push({
      id: "missing-account-profile",
      severity: "warning",
      titleNl: "Bij welke bank of broker zit je portefeuille?",
      titleEn: "Which bank or broker holds your portfolio?",
      detailNl: `Vul het belastingprofiel in${who}. Zonder weten we niet wat je bank al inhield en wat je zelf moet aangeven.`,
      detailEn: `Complete the tax profile${whoEn}. Without it we cannot know what your bank already withheld and what you must declare yourself.`,
      actionHref: "/settings",
    });
  }

  // 1. Missing 2025-12-31 snapshot prices
  if (input.missingSnapshotIsins.length > 0) {
    items.push({
      id: "missing-snapshots",
      severity: "action",
      titleNl: `${input.missingSnapshotIsins.length} effect(en) zonder 31/12/2025 fotomoment-koers`,
      titleEn: `${input.missingSnapshotIsins.length} instrument(s) missing 2025-12-31 Snapshot Price`,
      detailNl: `Vul de koers op 31/12/2025 aan voor: ${input.missingSnapshotIsins.join(", ")}.`,
      detailEn: `Provide 2025-12-31 closing prices for: ${input.missingSnapshotIsins.join(", ")}.`,
      actionHref: "/beleggingen",
    });
  } else {
    items.push({
      id: "snapshots-ok",
      severity: "ok",
      titleNl: "Alle 31/12/2025 fotomoment-koersen aanwezig",
      titleEn: "All 2025-12-31 Snapshot Prices verified",
      detailNl: "Geen ontbrekende historische basiswaarden voor Pre-2026 blokken.",
      detailEn: "No missing snapshot valuations for Pre-2026 blocks.",
    });
  }

  // 2. Foreign accounts (NBB/CAP + Vak XIII)
  const foreignAccounts = input.accounts.filter(
    (a) => a.taxRegime === "FOREIGN"
  );
  if (foreignAccounts.length > 0) {
    items.push({
      id: "foreign-accounts-cap",
      severity: "warning",
      titleNl: `Buitenlandse rekening(en) aangeven bij NBB/CAP & Vak XIII`,
      titleEn: `Foreign account(s) require NBB/CAP & Tax-on-Web Vak XIII`,
      detailNl: `Rekeningen: ${foreignAccounts.map((a) => a.name).join(", ")}. Controleer eenmalige melding bij het Centraal Aanspreekpunt (CAP) en vermeld jaarlijks in Vak XIII.`,
      detailEn: `Accounts: ${foreignAccounts.map((a) => a.name).join(", ")}. Verify one-time NBB/CAP registration and annual Vak XIII disclosure.`,
      actionHref: "/settings",
    });
  }

  // 3. Self-declare TOB
  if (input.selfDeclareTobEur > 0) {
    items.push({
      id: "self-declare-tob",
      severity: "action",
      titleNl: `Zelf aan te geven beurstaks (TOB): €${input.selfDeclareTobEur.toFixed(2)}`,
      titleEn: `Self-declared Stock Exchange Tax (TOB): €${input.selfDeclareTobEur.toFixed(2)}`,
      detailNl:
        "Je hebt transacties op een rekening zonder automatische TOB-inhouding. Dien tweemaandelijkse TOB-aangiften in via MyMinfin.",
      detailEn:
        "You have trades on an account without automatic TOB withholding. File bi-monthly TOB declarations via MyMinfin.",
    });
  }

  // 4. Dividend exemption reclaim (code 1437/2437)
  if (input.reclaimableDividendRvEur > 0) {
    items.push({
      id: "dividend-reclaim",
      severity: "info",
      titleNl: `Recupereer €${input.reclaimableDividendRvEur.toFixed(2)} roerende voorheffing (code 1437 / 2437)`,
      titleEn: `Reclaim €${input.reclaimableDividendRvEur.toFixed(2)} Belgian RV (code 1437 / 2437)`,
      detailNl:
        "Vul dit bedrag in onder Vak VII (code 1437 / partner 2437) op Tax-on-Web voor de €833 aandelendividend-vrijstelling.",
      detailEn:
        "Enter this amount in Vak VII (code 1437 / partner 2437) on Tax-on-Web for the €833 equity dividend exemption.",
      actionHref: "/dividend",
    });
  }

  if (input.foreignDividendRvDueEur > 0) {
    items.push({
      id: "foreign-dividends-rv",
      severity: "action",
      titleNl: `Buitenlandse dividenden zonder BE-inhouding: €${input.foreignDividendRvDueEur.toFixed(2)} RV verschuldigd`,
      titleEn: `Foreign dividends without BE withholding: €${input.foreignDividendRvDueEur.toFixed(2)} RV due`,
      detailNl:
        "Geef het gedeelte boven de €833 vrijstelling aan in Vak VII van je personenbelasting.",
      detailEn:
        "Declare the portion above the €833 exemption in Vak VII of your Belgian tax return.",
      actionHref: "/dividend",
    });
  }

  // 5. Reynderstaks informational flag on bond/mixed ETFs
  if (input.reynderstaksIsins.length > 0) {
    items.push({
      id: "reynderstaks-flag",
      severity: "warning",
      titleNl: `Reynderstaks aandachtspunt (${input.reynderstaksIsins.length} obligatie/gemengd fonds)`,
      titleEn: `Reynders Tax notice (${input.reynderstaksIsins.length} bond/mixed fund)`,
      detailNl: `Effecten met >10% obligaties (${input.reynderstaksIsins.map((i) => i.name).join(", ")}) kunnen bij verkoop onderworpen zijn aan 30% Reynderstaks op de obligatiecomponent (TIS). Controleer het borderel van je broker.`,
      detailEn: `Funds with >10% bonds (${input.reynderstaksIsins.map((i) => i.name).join(", ")}) may incur 30% Reynders tax on the bond component upon sale. Check your broker statement.`,
      actionHref: "/leren",
    });
  }

  // 6. Capital gains tax summary item
  items.push({
    id: "cgt-status",
    severity: input.netCgtPayableEur > 0 ? "info" : "ok",
    titleNl:
      input.netCgtPayableEur > 0
        ? `Meerwaardebelasting ${input.taxYear}: €${input.netCgtPayableEur.toFixed(2)} netto te betalen`
        : `Meerwaardebelasting ${input.taxYear}: €0,00 netto te betalen`,
    titleEn:
      input.netCgtPayableEur > 0
        ? `Capital Gains Tax ${input.taxYear}: €${input.netCgtPayableEur.toFixed(2)} net payable`
        : `Capital Gains Tax ${input.taxYear}: €0.00 net payable`,
    detailNl:
      "Download het verenigde Tax-on-Web PDF-dossier voor een volledig overzicht van alle verkopen, vrijstellingen en inhoudingen.",
    detailEn:
      "Download the unified Tax-on-Web PDF dossier for a full breakdown of realized sales, exemptions, and withholdings.",
  });

  const readyCount = items.filter((i) => i.severity === "ok").length;
  const attentionCount = items.filter(
    (i) => i.severity === "action" || i.severity === "warning"
  ).length;

  return {
    taxYear: input.taxYear,
    readyCount,
    attentionCount,
    items,
  };
}
