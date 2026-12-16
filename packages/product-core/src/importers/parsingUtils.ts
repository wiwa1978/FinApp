import Papa from "papaparse";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { TOB_DEFAULTS, type AssetType, type TransactionType } from "@product/contracts";
import type { InstrumentPreviewDefault, ParsedTransaction } from "./types";

export function normalizeHeader(header: string): string {
  return header
    .replace(/^\uFEFF/, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function findColumnIndex(
  normalizedHeaders: string[],
  aliases: string[]
): number {
  const normalizedAliases = aliases.map(normalizeHeader);
  for (const alias of normalizedAliases) {
    const exactIdx = normalizedHeaders.findIndex((h) => h === alias);
    if (exactIdx !== -1) return exactIdx;
  }
  return -1;
}

export function parseLocaleNumber(raw: string | number | null | undefined): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }
  if (raw == null) return null;
  const cleaned = String(raw)
    .replace(/[\u00A0\s]/g, "")
    .replace(/[€$£¥]/g, "")
    .replace(/^(EUR|USD|GBP|CHF|CAD|JPY|SEK|DKK|NOK)/i, "")
    .replace(/(EUR|USD|GBP|CHF|CAD|JPY|SEK|DKK|NOK)$/i, "")
    .trim();

  if (!cleaned || cleaned === "-" || cleaned === "N/A") return null;

  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");

  let normalized = cleaned;
  if (hasComma && hasDot) {
    // Whichever appears last is the decimal separator
    if (cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")) {
      normalized = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = cleaned.replace(/,/g, "");
    }
  } else if (hasComma) {
    // Check if comma is a thousands separator (e.g. 1,234,567) or decimal (e.g. 12,50)
    const parts = cleaned.split(",");
    if (parts.length > 2) {
      normalized = cleaned.replace(/,/g, "");
    } else {
      normalized = cleaned.replace(",", ".");
    }
  }

  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  mrt: 3,
  apr: 4,
  avr: 4,
  may: 5,
  mei: 5,
  mai: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  aou: 8,
  sep: 9,
  oct: 10,
  okt: 10,
  nov: 11,
  dec: 12,
};

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function isValidYmd(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

export function parseFlexibleDate(raw: string | Date | null | undefined): string | null {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return `${raw.getUTCFullYear()}-${pad2(raw.getUTCMonth() + 1)}-${pad2(raw.getUTCDate())}`;
  }
  if (raw == null) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;

  // Strip time portion if present
  const datePart = (trimmed.split(/[T ]/)[0] ?? "").trim();

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = datePart.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (isValidYmd(year, month, day)) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  // DD-MM-YYYY or DD/MM/YYYY or DD.MM.YYYY
  const euMatch = datePart.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (euMatch) {
    const day = Number(euMatch[1]);
    const month = Number(euMatch[2]);
    const year = Number(euMatch[3]);
    if (isValidYmd(year, month, day)) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  // DD-MMM-YYYY (e.g. 15-Jan-2026)
  const textMonthMatch = datePart.match(/^(\d{1,2})[-/ ]([A-Za-zÀ-ÿ]{3,})[-/ ](\d{4})$/);
  if (textMonthMatch && textMonthMatch[2]) {
    const day = Number(textMonthMatch[1]);
    const monthKey = textMonthMatch[2]
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .slice(0, 3);
    const month = MONTH_MAP[monthKey];
    const year = Number(textMonthMatch[3]);
    if (month && isValidYmd(year, month, day)) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  return null;
}

export function parseTransactionType(raw: string | null | undefined): TransactionType | null {
  if (!raw) return null;
  const norm = normalizeHeader(raw);
  if (
    norm === "buy" ||
    norm === "bought" ||
    norm === "koop" ||
    norm === "gekocht" ||
    norm === "aankoop" ||
    norm === "achat" ||
    norm === "b" ||
    norm === "k" ||
    norm === "a" ||
    norm.startsWith("buy ") ||
    norm.startsWith("aankoop ") ||
    norm.startsWith("achat ")
  ) {
    return "BUY";
  }
  if (
    norm === "sell" ||
    norm === "sold" ||
    norm === "verkoop" ||
    norm === "verkocht" ||
    norm === "vente" ||
    norm === "s" ||
    norm === "v" ||
    norm.startsWith("sell ") ||
    norm.startsWith("verkoop ") ||
    norm.startsWith("vente ")
  ) {
    return "SELL";
  }
  if (norm === "split" || norm === "stock split") {
    return "SPLIT";
  }
  if (norm === "transfer in" || norm === "transfer_in" || norm === "inboeking") {
    return "TRANSFER_IN";
  }
  if (norm === "transfer out" || norm === "transfer_out" || norm === "uitboeking") {
    return "TRANSFER_OUT";
  }
  return null;
}

export function inferAssetType(name: string, typeHint?: string): AssetType {
  const combined = `${name} ${typeHint ?? ""}`.toLowerCase();

  if (
    /\b(bitcoin|ethereum|crypto|btc|eth|solana|xrp)\b/.test(combined)
  ) {
    return "CRYPTO";
  }

  if (
    /\b(bond|obligatie|obligation|treasury|bund|staatsobligatie|etn)\b/.test(combined)
  ) {
    return "BOND";
  }

  const isEtf =
    /\b(etf|ucits|tracker|ishares|vanguard|spdr|amundi|xtrackers|invesco|lyxor|wisdomtree|vaneck)\b/.test(
      combined
    );
  if (isEtf) {
    if (/\b(dist|dis|distributing|uitkerend)\b/.test(combined)) {
      return "ETF_DIST";
    }
    if (/\b(be|belgian)\b/.test(combined) && /\b(acc|accumulating|kapitalisatie)\b/.test(combined)) {
      return "ETF_ACC_BE";
    }
    return "ETF_ACC_NON_BE";
  }

  if (/\b(fund|fonds|sicav|bevek)\b/.test(combined)) {
    return "FUND";
  }

  return "STOCK";
}

export function buildInstrumentDefaults(
  transactions: ParsedTransaction[]
): InstrumentPreviewDefault[] {
  const byIsin = new Map<string, InstrumentPreviewDefault>();
  for (const tx of transactions) {
    if (!byIsin.has(tx.isin)) {
      const tob = TOB_DEFAULTS[tx.assetType] ?? TOB_DEFAULTS.STOCK;
      byIsin.set(tx.isin, {
        isin: tx.isin,
        ticker: tx.ticker ?? null,
        name: tx.instrumentName || tx.isin,
        assetType: tx.assetType,
        currency: tx.originalCurrency || "EUR",
        tobRate: tob.rate,
        tobCapEur: tob.capEur,
      });
    }
  }
  return Array.from(byIsin.values());
}

export function roundMoney(value: number, decimals = 6): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function parseCsvMatrix(content: string): string[][] {
  const cleaned = content.replace(/^\uFEFF/, "");
  const parsed = Papa.parse<string[]>(cleaned, {
    header: false,
    skipEmptyLines: "greedy",
  });
  return parsed.data.map((row) => row.map((cell) => String(cell ?? "").trim()));
}

function stringifyExcelCell(value: ExcelJS.CellValue): string {
  if (value == null) return "";
  if (value instanceof Date) {
    return parseFlexibleDate(value) ?? value.toISOString().slice(0, 10);
  }
  if (typeof value === "object") {
    if ("result" in value && value.result !== undefined) {
      return stringifyExcelCell(value.result as ExcelJS.CellValue);
    }
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text).join("").trim();
    }
    if ("text" in value && typeof value.text === "string") {
      return value.text.trim();
    }
    return String(value).trim();
  }
  return String(value).trim();
}

export interface ParsedXlsxSheet {
  name: string;
  matrix: string[][];
}

const SPREADSHEETML_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const EXTENDED_PROPS_NS =
  "http://schemas.openxmlformats.org/officeDocument/2006/extended-properties";

async function normalizeXlsxBufferForExcelJs(buffer: Buffer): Promise<Buffer> {
  const zip = await JSZip.loadAsync(buffer);
  let modified = false;

  for (const [name, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;

    if (name.endsWith(".xml") && name.startsWith("xl/")) {
      const xml = await entry.async("string");
      if (xml.includes(`xmlns:x="${SPREADSHEETML_NS}"`) || xml.includes("<x:")) {
        const normalized = xml
          .replace(`xmlns:x="${SPREADSHEETML_NS}"`, `xmlns="${SPREADSHEETML_NS}"`)
          .replace(/<(\/?)x:/g, "<$1");
        zip.file(name, normalized);
        modified = true;
      }
    } else if (name === "docProps/app.xml") {
      const xml = await entry.async("string");
      if (xml.includes(`xmlns:ap="${EXTENDED_PROPS_NS}"`) || xml.includes("<ap:")) {
        const normalized = xml
          .replace(`xmlns:ap="${EXTENDED_PROPS_NS}"`, `xmlns="${EXTENDED_PROPS_NS}"`)
          .replace(/<(\/?)ap:/g, "<$1");
        zip.file(name, normalized);
        modified = true;
      }
    } else if (name.endsWith(".rels")) {
      const rels = await entry.async("string");
      if (rels.includes('Target="/')) {
        let normalized = rels;
        if (name === "_rels/.rels") {
          normalized = normalized.replace(/Target="\//g, 'Target="');
        } else if (name.startsWith("xl/_rels/")) {
          normalized = normalized
            .replace(/Target="\/xl\//g, 'Target="')
            .replace(/Target="\//g, 'Target="../');
        } else if (name.startsWith("xl/worksheets/_rels/")) {
          normalized = normalized
            .replace(/Target="\/xl\//g, 'Target="../')
            .replace(/Target="\//g, 'Target="../../');
        } else {
          normalized = normalized.replace(/Target="\//g, 'Target="');
        }
        zip.file(name, normalized);
        modified = true;
      }
    }
  }

  if (!modified) return buffer;
  return zip.generateAsync({ type: "nodebuffer" });
}

export async function parseXlsxSheets(
  content: ArrayBuffer | Uint8Array
): Promise<ParsedXlsxSheet[]> {
  const workbook = new ExcelJS.Workbook();
  const rawBuffer =
    content instanceof Uint8Array
      ? Buffer.from(content.buffer, content.byteOffset, content.byteLength)
      : Buffer.from(content);

  const buffer = await normalizeXlsxBufferForExcelJs(rawBuffer);
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);

  return workbook.worksheets.map((worksheet) => {
    const matrix: string[][] = [];
    worksheet.eachRow({ includeEmpty: false }, (row) => {
      const values: string[] = [];
      const colCount = row.cellCount;
      for (let col = 1; col <= colCount; col++) {
        values.push(stringifyExcelCell(row.getCell(col).value));
      }
      if (values.some((v) => v !== "")) {
        matrix.push(values);
      }
    });
    return { name: worksheet.name, matrix };
  });
}

export async function parseXlsxMatrix(
  content: ArrayBuffer | Uint8Array
): Promise<string[][]> {
  const sheets = await parseXlsxSheets(content);
  return sheets[0]?.matrix ?? [];
}

export function buildSampleRows(
  headers: string[],
  dataRows: string[][],
  limit = 5
): Record<string, string>[] {
  return dataRows.slice(0, limit).map((row) => {
    const record: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) {
        record[h] = row[idx] ?? "";
      }
    });
    return record;
  });
}
