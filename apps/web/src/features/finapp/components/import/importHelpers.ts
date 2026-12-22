import type { DetectedBroker } from "@product/core";

export interface BrokerChoice {
  id: string;
  label: string;
  mappedBroker?: DetectedBroker;
  tipNl: string;
  tipEn: string;
}

export const BROKER_CHOICES: BrokerChoice[] = [
  {
    id: "degiro",
    label: "DEGIRO",
    mappedBroker: "DEGIRO",
    tipNl: "Ga in DEGIRO naar Activiteit → Transacties → Exporteren (CSV).",
    tipEn: "In DEGIRO go to Activity → Transactions → Export (CSV).",
  },
  {
    id: "bolero",
    label: "Bolero",
    mappedBroker: "BOLERO",
    tipNl:
      "Ga in Bolero naar Portefeuille → Transactiehistoriek → Exporteren (Excel of CSV).",
    tipEn:
      "In Bolero go to Portfolio → Transaction History → Export (Excel or CSV).",
  },
  {
    id: "fidelity",
    label: "Fidelity (US)",
    mappedBroker: "FIDELITY",
    tipNl:
      "Ga in Fidelity naar Accounts & Trade → Portfolio → Activity & Orders → Download (CSV).",
    tipEn:
      "In Fidelity go to Accounts & Trade → Portfolio → Activity & Orders → Download (CSV).",
  },
  {
    id: "belfius",
    label: "Belfius",
    tipNl:
      "Download je transactieoverzicht als CSV of Excel in Belfius Direct Net.",
    tipEn:
      "Download your transaction overview as CSV or Excel in Belfius Direct Net.",
  },
  {
    id: "keytrade",
    label: "Keytrade Bank",
    tipNl: "Ga naar Beleggen → Transacties → Exporteer als CSV.",
    tipEn: "Go to Investing → Transactions → Export as CSV.",
  },
  {
    id: "saxo",
    label: "Saxo",
    mappedBroker: "SAXO",
    tipNl:
      "Ga in SaxoInvestor naar Portefeuille → Transacties → Exporteren naar Excel (.xlsx) of CSV.",
    tipEn:
      "In SaxoInvestor go to Portfolio → Transactions → Export to Excel (.xlsx) or CSV.",
  },
  {
    id: "medirect",
    label: "MeDirect",
    tipNl:
      "Exporteer je transactiehistoriek als CSV of Excel via je MeDirect-overzicht.",
    tipEn:
      "Export your transaction history as CSV or Excel from your MeDirect overview.",
  },
  {
    id: "traderepublic",
    label: "Trade Republic",
    tipNl:
      "Download je transactieoverzicht als CSV uit Trade Republic of via je eigen overzicht.",
    tipEn: "Download your transaction export as CSV from Trade Republic.",
  },
  {
    id: "revolut",
    label: "Revolut",
    tipNl: "Ga naar Aandelen → Overzichten → Rekeningafschrift (CSV).",
    tipEn: "Go to Stocks → Statements → Account statement (CSV).",
  },
  {
    id: "trading212",
    label: "Trading 212",
    tipNl:
      "Ga naar Geschiedenis → Exporteren → kies alle transacties (CSV).",
    tipEn: "Go to History → Export → select all transactions (CSV).",
  },
  {
    id: "ibkr",
    label: "Interactive Brokers",
    tipNl:
      "Gebruik Performance & Reports → Flex Queries of Activity Statement (CSV).",
    tipEn:
      "Use Performance & Reports → Flex Queries or Activity Statement (CSV).",
  },
  {
    id: "bitvavo",
    label: "Bitvavo",
    tipNl: "Ga naar Transactiegeschiedenis → Exporteren (CSV).",
    tipEn: "Go to Transaction History → Export (CSV).",
  },
  {
    id: "own",
    label: "Eigen lijst",
    mappedBroker: "GENERIC",
    tipNl:
      "Sleep eender welke CSV met datum, ISIN, type, aantal en prijs; je kan kolommen handmatig koppelen.",
    tipEn:
      "Drop any CSV with date, ISIN, type, quantity, and price; you can map columns manually.",
  },
];

export const BROKER_DISPLAY_NAMES: Record<DetectedBroker, string> = {
  DEGIRO: "DEGIRO",
  SAXO: "Saxo",
  BOLERO: "Bolero",
  FIDELITY: "Fidelity",
  GENERIC: "CSV",
};

export function deriveShortSymbol(name: string, isin: string): string {
  const parenMatch = name.match(/\(([A-Z0-9.-]{2,12})(?::[a-z]+)?/i);
  if (parenMatch?.[1]) {
    return parenMatch[1].toUpperCase();
  }
  const clean = name.replace(/[^A-Za-z0-9 ]/g, "").trim();
  const firstWord = clean.split(/\s+/)[0] ?? "";
  if (firstWord.length >= 2 && firstWord.length <= 5) {
    return firstWord.toUpperCase();
  }
  return isin.slice(0, 6).toUpperCase();
}

export function formatCostAmount(amountEur: number, locale: "nl" | "en"): string {
  if (amountEur <= 0.0001) {
    return "—";
  }
  const formatted = new Intl.NumberFormat(locale === "nl" ? "nl-BE" : "en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amountEur);
  return `${formatted} €`;
}

export function interpolate(
  template: string,
  values: Record<string, string | number>
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    String(values[key] ?? "")
  );
}
