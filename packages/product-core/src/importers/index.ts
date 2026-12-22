import type { ParseBrokerFileInput, ParseResult } from "./types";
import {
  buildInstrumentDefaults,
  buildSampleRows,
  parseCsvMatrix,
  parseXlsxSheets,
} from "./parsingUtils";
import { isDegiroHeaders, parseDegiroRows } from "./degiro";
import {
  isSaxoHeaders,
  isSaxoWorkbook,
  parseSaxoRows,
  parseSaxoWorkbook,
} from "./saxo";
import { isBoleroHeaders, parseBoleroRows } from "./bolero";
import {
  findFidelityHeaderRow,
  isFidelityHeaders,
  parseFidelityRows,
} from "./fidelity";
import { parseGenericRows } from "./generic";
import { parseBrokerDividends } from "./dividendParser";

function matrixToRecordRows(
  headers: string[],
  dataRows: string[][]
): Array<Record<string, string>> {
  return dataRows.map((row) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      if (h) obj[h] = row[i] ?? "";
    });
    return obj;
  });
}

export * from "./types";

function countNonEmptyRows(rows: string[][]): number {
  return rows.filter((row) => row.some((cell) => cell.trim() !== "")).length;
}

export async function parseBrokerFile(
  input: ParseBrokerFileInput
): Promise<ParseResult> {
  const lowerName = input.fileName.toLowerCase();
  let matrix: string[][];

  if (lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls")) {
    if (typeof input.content === "string") {
      throw new Error("XLSX files must be provided as ArrayBuffer or Uint8Array");
    }
    const sheets = await parseXlsxSheets(input.content);
    if (isSaxoWorkbook(sheets)) {
      const { headers, dataRows, transactions, warnings, cashBalanceEur } =
        parseSaxoWorkbook(sheets);
      return {
        detectedBroker: "SAXO",
        headers,
        sampleRows: buildSampleRows(headers, dataRows),
        transactions,
        instruments: buildInstrumentDefaults(transactions),
        warnings,
        needsManualMapping: false,
        skippedRowsCount: Math.max(
          0,
          countNonEmptyRows(dataRows) - transactions.length
        ),
        cashBalanceEur,
      };
    }
    matrix = sheets[0]?.matrix ?? [];
  } else {
    const text =
      typeof input.content === "string"
        ? input.content
        : new TextDecoder("utf-8").decode(
            input.content instanceof Uint8Array
              ? input.content
              : new Uint8Array(input.content)
          );
    const sanitizedText = text.replace(/<span\b[^>]*>([\s\S]*?)<\/span>/gi, "$1");
    matrix = parseCsvMatrix(sanitizedText);
  }

  const headers = matrix[0];
  if (!headers) {
    return {
      detectedBroker: "GENERIC",
      headers: [],
      sampleRows: [],
      transactions: [],
      instruments: [],
      warnings: [{ rowNumber: 1, message: "File is empty" }],
      needsManualMapping: false,
      skippedRowsCount: 0,
    };
  }
  const dataRows = matrix.slice(1);
  const nonEmptyDataRows = countNonEmptyRows(dataRows);
  const sampleRows = buildSampleRows(headers, dataRows);

  if (isDegiroHeaders(headers)) {
    const { transactions, warnings } = parseDegiroRows(headers, dataRows);
    const { dividends, tobAdjustmentsEur } = parseBrokerDividends(
      matrixToRecordRows(headers, dataRows),
      "DEGIRO"
    );
    for (const tx of transactions) {
      const key = `${tx.date}|${tx.isin}`;
      const tob = tobAdjustmentsEur.get(key);
      if (tob && tx.tobEur === 0) {
        tx.tobEur = tob;
        tobAdjustmentsEur.delete(key);
      }
    }
    return {
      detectedBroker: "DEGIRO",
      headers,
      sampleRows,
      transactions,
      dividends,
      instruments: buildInstrumentDefaults(transactions),
      warnings,
      needsManualMapping: false,
      skippedRowsCount: Math.max(0, nonEmptyDataRows - transactions.length),
    };
  }

  const fidelityHeaderIdx = findFidelityHeaderRow(matrix);
  if (fidelityHeaderIdx !== -1 && (fidelityHeaderIdx > 0 || isFidelityHeaders(headers))) {
    const fHeaders = matrix[fidelityHeaderIdx] ?? headers;
    const fDataRows = matrix.slice(fidelityHeaderIdx + 1);
    const fNonEmpty = countNonEmptyRows(fDataRows);
    const fSampleRows = buildSampleRows(fHeaders, fDataRows);
    const { transactions, warnings } = parseFidelityRows(
      fHeaders,
      fDataRows,
      fidelityHeaderIdx
    );
    return {
      detectedBroker: "FIDELITY",
      headers: fHeaders,
      sampleRows: fSampleRows,
      transactions,
      instruments: buildInstrumentDefaults(transactions),
      warnings,
      needsManualMapping: false,
      skippedRowsCount: Math.max(0, fNonEmpty - transactions.length),
    };
  }

  if (isBoleroHeaders(headers)) {
    const { transactions, warnings } = parseBoleroRows(headers, dataRows);
    return {
      detectedBroker: "BOLERO",
      headers,
      sampleRows,
      transactions,
      instruments: buildInstrumentDefaults(transactions),
      warnings,
      needsManualMapping: false,
      skippedRowsCount: Math.max(0, nonEmptyDataRows - transactions.length),
    };
  }

  if (isSaxoHeaders(headers)) {
    const { transactions, warnings } = parseSaxoRows(headers, dataRows);
    const { dividends, tobAdjustmentsEur } = parseBrokerDividends(
      matrixToRecordRows(headers, dataRows),
      "SAXO"
    );
    for (const tx of transactions) {
      const key = `${tx.date}|${tx.isin}`;
      const tob = tobAdjustmentsEur.get(key);
      if (tob && tx.tobEur === 0) {
        tx.tobEur = tob;
        tobAdjustmentsEur.delete(key);
      }
    }
    return {
      detectedBroker: "SAXO",
      headers,
      sampleRows,
      transactions,
      dividends,
      instruments: buildInstrumentDefaults(transactions),
      warnings,
      needsManualMapping: false,
      skippedRowsCount: Math.max(0, nonEmptyDataRows - transactions.length),
    };
  }

  if (input.manualMapping) {
    const { transactions, warnings } = parseGenericRows(
      headers,
      dataRows,
      input.manualMapping
    );
    return {
      detectedBroker: "GENERIC",
      headers,
      sampleRows,
      transactions,
      instruments: buildInstrumentDefaults(transactions),
      warnings,
      needsManualMapping: false,
      skippedRowsCount: Math.max(0, nonEmptyDataRows - transactions.length),
    };
  }

  return {
    detectedBroker: "GENERIC",
    headers,
    sampleRows,
    transactions: [],
    instruments: [],
    warnings: [],
    needsManualMapping: true,
    skippedRowsCount: 0,
  };
}
