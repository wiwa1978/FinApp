import type { WeightedItem } from "@product/contracts";

export interface EtfIndexProfile {
  constituentCount: number;
  regions: WeightedItem[];
  currencies: WeightedItem[];
}

const MSCI_WORLD_PROFILE: EtfIndexProfile = {
  constituentCount: 1395,
  regions: [
    { name: "Noord-Amerika", weightPct: 73.5 },
    { name: "Europa", weightPct: 16.5 },
    { name: "Azië - Ontwikkeld", weightPct: 8.5 },
    { name: "Overige", weightPct: 1.5 },
  ],
  currencies: [
    { name: "USD", weightPct: 71.0 },
    { name: "EUR", weightPct: 9.0 },
    { name: "JPY", weightPct: 6.0 },
    { name: "GBP", weightPct: 3.8 },
    { name: "CAD", weightPct: 3.1 },
    { name: "CHF", weightPct: 2.5 },
    { name: "AUD", weightPct: 2.0 },
    { name: "HKD", weightPct: 0.6 },
    { name: "Overige", weightPct: 2.0 },
  ],
};

const SP500_PROFILE: EtfIndexProfile = {
  constituentCount: 503,
  regions: [{ name: "Noord-Amerika", weightPct: 100 }],
  currencies: [{ name: "USD", weightPct: 100 }],
};

const NASDAQ100_PROFILE: EtfIndexProfile = {
  constituentCount: 101,
  regions: [{ name: "Noord-Amerika", weightPct: 100 }],
  currencies: [{ name: "USD", weightPct: 100 }],
};

const SEMICONDUCTOR_PROFILE: EtfIndexProfile = {
  constituentCount: 25,
  regions: [
    { name: "Noord-Amerika", weightPct: 74.0 },
    { name: "Azië - Opkomend", weightPct: 17.0 },
    { name: "Europa", weightPct: 9.0 },
  ],
  currencies: [
    { name: "USD", weightPct: 82.0 },
    { name: "EUR", weightPct: 9.0 },
    { name: "Overige", weightPct: 9.0 },
  ],
};

const MSCI_EM_PROFILE: EtfIndexProfile = {
  constituentCount: 3100,
  regions: [
    { name: "Azië - Opkomend", weightPct: 78.0 },
    { name: "Latijns-Amerika", weightPct: 8.0 },
    { name: "Europa - Opkomend & EMEA", weightPct: 14.0 },
  ],
  currencies: [
    { name: "HKD", weightPct: 24.0 },
    { name: "USD", weightPct: 12.0 },
    { name: "Overige", weightPct: 64.0 },
  ],
};

const FTSE_ALL_WORLD_PROFILE: EtfIndexProfile = {
  constituentCount: 3650,
  regions: [
    { name: "Noord-Amerika", weightPct: 64.0 },
    { name: "Europa", weightPct: 15.5 },
    { name: "Azië - Ontwikkeld", weightPct: 9.5 },
    { name: "Azië - Opkomend", weightPct: 9.0 },
    { name: "Overige", weightPct: 2.0 },
  ],
  currencies: [
    { name: "USD", weightPct: 62.5 },
    { name: "EUR", weightPct: 8.5 },
    { name: "JPY", weightPct: 5.5 },
    { name: "GBP", weightPct: 3.5 },
    { name: "CAD", weightPct: 2.7 },
    { name: "CHF", weightPct: 2.2 },
    { name: "AUD", weightPct: 1.8 },
    { name: "HKD", weightPct: 2.8 },
    { name: "Overige", weightPct: 10.5 },
  ],
};

const EUROPE_PROFILE: EtfIndexProfile = {
  constituentCount: 420,
  regions: [{ name: "Europa", weightPct: 100 }],
  currencies: [
    { name: "EUR", weightPct: 52.0 },
    { name: "GBP", weightPct: 22.0 },
    { name: "CHF", weightPct: 15.0 },
    { name: "Overige", weightPct: 11.0 },
  ],
};

const EURO_STOXX_50_PROFILE: EtfIndexProfile = {
  constituentCount: 50,
  regions: [{ name: "Europa", weightPct: 100 }],
  currencies: [{ name: "EUR", weightPct: 100 }],
};

const PROFILE_BY_ISIN: Record<string, EtfIndexProfile> = {
  // MSCI World
  IE00B4L5Y983: MSCI_WORLD_PROFILE, // IWDA / SWDA
  IE00BJ0KDQ92: MSCI_WORLD_PROFILE, // XDWD
  LU1781541179: MSCI_WORLD_PROFILE, // LCUW
  IE000BI8OT95: MSCI_WORLD_PROFILE, // SWRD
  // S&P 500
  IE00B5BMR087: SP500_PROFILE, // CSPX / SXR8 / CSSPX
  IE00BFMXXD54: SP500_PROFILE, // VUAA
  IE00B3XXRP09: SP500_PROFILE, // VUSA
  // Nasdaq 100
  IE00B53SZB19: NASDAQ100_PROFILE, // CNDX
  IE00BMFKG444: NASDAQ100_PROFILE, // EQQQ
  // Semiconductor
  IE00BMC38736: SEMICONDUCTOR_PROFILE, // SMH
  // MSCI EM
  IE00BKM4GZ66: MSCI_EM_PROFILE, // EMIM / EIMI
  IE00B4L5YC18: MSCI_EM_PROFILE, // IEMA
  // FTSE All-World / MSCI ACWI
  IE00BK5BQT80: FTSE_ALL_WORLD_PROFILE, // VWCE
  IE00B3RBWM25: FTSE_ALL_WORLD_PROFILE, // VWRL
  IE00B6R52259: FTSE_ALL_WORLD_PROFILE, // IUSQ / SSAC
  IE00B3YLTY66: FTSE_ALL_WORLD_PROFILE, // SPYI / IMIE
  // Europe
  IE00B4K48X80: EUROPE_PROFILE, // IMAE
  IE0008471009: EURO_STOXX_50_PROFILE, // SX5E
};

/**
 * Resolves a look-through index profile (regions, currencies, estimated company
 * count) for well-known UCITS ETFs when Yahoo Finance does not provide them.
 */
export function resolveEtfIndexProfile(
  isin: string,
  name: string
): EtfIndexProfile | null {
  const byIsin = PROFILE_BY_ISIN[isin.toUpperCase()];
  if (byIsin) return byIsin;

  const upper = name.toUpperCase();
  if (upper.includes("ALL-WORLD") || upper.includes("ACWI") || upper.includes("ALL WORLD")) {
    return FTSE_ALL_WORLD_PROFILE;
  }
  if (upper.includes("MSCI WORLD")) {
    return MSCI_WORLD_PROFILE;
  }
  if (upper.includes("S&P 500") || upper.includes("S&P500")) {
    return SP500_PROFILE;
  }
  if (upper.includes("NASDAQ 100") || upper.includes("NASDAQ-100")) {
    return NASDAQ100_PROFILE;
  }
  if (upper.includes("SEMICONDUCTOR")) {
    return SEMICONDUCTOR_PROFILE;
  }
  if (upper.includes("EMERGING") || upper.includes("MSCI EM")) {
    return MSCI_EM_PROFILE;
  }
  if (upper.includes("EURO STOXX 50")) {
    return EURO_STOXX_50_PROFILE;
  }
  if (upper.includes("MSCI EUROPE") || upper.includes("STOXX EUROPE")) {
    return EUROPE_PROFILE;
  }
  return null;
}

const SECTOR_NL_MAP: Record<string, string> = {
  technology: "Technologie",
  "financial services": "Financiële diensten",
  financials: "Financiële diensten",
  healthcare: "Gezondheidszorg",
  "health care": "Gezondheidszorg",
  industrials: "Industrie",
  "consumer cyclical": "Consumentengoederen (cyclisch)",
  "consumer discretionary": "Consumentengoederen (cyclisch)",
  "communication services": "Communicatiediensten",
  "consumer defensive": "Basisconsumentengoederen",
  "consumer staples": "Basisconsumentengoederen",
  energy: "Energie",
  "basic materials": "Grondstoffen",
  materials: "Grondstoffen",
  utilities: "Nutsbedrijven",
  realestate: "Vastgoed",
  "real estate": "Vastgoed",
};

export function normalizeSectorName(raw: string): string {
  const key = raw.trim().toLowerCase().replace(/_/g, " ");
  return SECTOR_NL_MAP[key] ?? raw;
}
